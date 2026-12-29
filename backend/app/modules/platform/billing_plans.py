"""DB-backed membership plan catalog, server-side entitlements, and MRR normalization."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Final

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, get_db, utcnow
from app.core.errors import VitalAppError
from app.core.permissions import AuthenticatedUser, get_current_user
from app.modules.platform.models_billing import Entitlement, Plan


def _spec(
    name: str, desc: str, period: str, paise: int, pid: str, scans: int, msgs: int, voice: int,
    *, plus: bool, unlimited: bool,
) -> dict[str, Any]:
    return {
        "name": name, "description": desc, "price_inr": paise // 100, "price_paise": paise,
        "billing_period": period, "provider_product_id": pid,
        "entitlements": {
            "core_health_tracking": True, "ai_food_scans_per_day": scans, "coach_messages_per_day": msgs,
            "vita_voice_minutes_per_day": voice, "advanced_meal_customization": plus,
            "advanced_health_analytics": plus, "weekly_pdf_reports": plus,
            "cosmetic_flex_presets": plus, "ai_coach_unlimited": unlimited,
        },
    }


PLANS_CATALOG: Final[dict[str, dict[str, Any]]] = {
    "free": _spec("Free", "Core health tracking, safety guardrails, and DPDP privacy always free.", "forever", 0, "vital_free", 3, 5, 5, plus=False, unlimited=False),
    "plus": _spec("Plus Monthly", "Higher AI food scan quotas, analytics, and weekly PDF summaries.", "monthly", 9900, "vital_plus_monthly", 25, 30, 20, plus=True, unlimited=False),
    "pro": _spec("Pro Monthly", "Maximum scan capacity, extended VITA voice/coach caps, and flex presets.", "monthly", 19900, "vital_pro_monthly", 100, 100, 60, plus=True, unlimited=True),
    "plus_annual": _spec("Plus Annual", "Annual Plus convenience membership with predictable monthly savings.", "annual", 79900, "vital_plus_annual", 30, 40, 25, plus=True, unlimited=False),
}
_ACTIVE_STATUSES: Final[frozenset[str]] = frozenset({"active", "trialing", "grace_period"})


@dataclass(frozen=True, slots=True)
class DiscountMetadata:
    """Configurable student and regional pricing metadata without dark-pattern timers."""

    student_discount_bps: int
    regional_currency: str
    ppp_regions: tuple[str, ...]


def get_discount_metadata() -> DiscountMetadata:
    """Return configured student/regional discount metadata bounded to [0, 5000] bps."""
    raw = os.environ.get("VITAL_STUDENT_DISCOUNT_BPS", "2000").strip()
    bps = max(0, min(5000, int(raw) if raw.isdigit() else 2000))
    return DiscountMetadata(student_discount_bps=bps, regional_currency="INR", ppp_regions=("IN", "SEA"))


def normalize_monthly_mrr_inr(*, plan_code: str, billing_period: str, price_inr: int) -> int:
    """Normalize recurring subscription revenue into monthly INR (annual plans divided by 12)."""
    if plan_code == "free" or price_inr <= 0:
        return 0
    return price_inr // 12 if (billing_period == "annual" or plan_code == "plus_annual") else price_inr


def seed_default_plans(db: Session) -> list[Plan]:
    """Idempotently seed canonical Free/Plus/Pro/Plus Annual rows into the plans table."""
    existing = {row.code for row in db.scalars(select(Plan)).all()}
    added = False
    for sort_order, (code, spec) in enumerate(PLANS_CATALOG.items()):
        if code in existing:
            continue
        db.add(Plan(
            code=code, name=str(spec["name"]), description=str(spec["description"]),
            billing_period=str(spec["billing_period"]), price_paise=int(spec["price_paise"]),
            currency="INR", provider_product_id=str(spec["provider_product_id"]),
            entitlements_json=dict(spec["entitlements"]), is_active=True, sort_order=sort_order,
        ))
        added = True
    if added:
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return list(db.scalars(select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order)).all())


def get_plan_record(db: Session, plan_code: str) -> Plan:
    """Return active Plan row from DB or raise typed 400 error if unknown."""
    seed_default_plans(db)
    row = db.scalar(select(Plan).where(Plan.code == plan_code, Plan.is_active.is_(True)))
    if row is None:
        raise VitalAppError(status_code=400, error_code="unsupported_plan_code", title="Unsupported Plan", detail=f"Unsupported plan_code: {plan_code}")
    return row


def serialize_plan(plan: Plan) -> dict[str, Any]:
    """Serialize a DB Plan row with integer paise, monthly MRR equivalent, and discounts."""
    discount_meta = get_discount_metadata()
    price_inr = plan.price_paise // 100
    student_paise = plan.price_paise * (10_000 - discount_meta.student_discount_bps) // 10_000 if plan.price_paise > 0 else 0
    return {
        "id": plan.id, "code": plan.code, "name": plan.name, "description": plan.description,
        "billing_period": plan.billing_period, "price_paise": plan.price_paise, "price_inr": price_inr,
        "monthly_equivalent_inr": normalize_monthly_mrr_inr(plan_code=plan.code, billing_period=plan.billing_period, price_inr=price_inr),
        "currency": plan.currency, "provider_product_id": plan.provider_product_id, "entitlements": dict(plan.entitlements_json),
        "discounts": {"student_discount_bps": discount_meta.student_discount_bps if plan.price_paise > 0 else 0, "student_price_paise": student_paise, "ppp_regions": list(discount_meta.ppp_regions)},
        "is_active": plan.is_active, "sort_order": plan.sort_order,
    }


def _encode_value(val: bool | int | str) -> dict[str, Any]:
    return {"enabled": val} if isinstance(val, bool) else ({"limit": val} if isinstance(val, int) else {"value": val})


def _decode_value(value_json: dict[str, Any]) -> Any:
    for key in ("limit", "enabled", "value"):
        if key in value_json:
            return value_json[key]
    return value_json


def grant_entitlement(
    db: Session, user_id: str, feature_key: str, value: bool | int | str, *,
    source: str = "manual", plan_code: str | None = None, expires_at: datetime | None = None, commit: bool = True,
) -> Entitlement:
    """Create or update a single user entitlement row atomically."""
    row = db.scalar(select(Entitlement).where(Entitlement.user_id == user_id, Entitlement.feature_key == feature_key))
    encoded, norm_expiry = _encode_value(value), ensure_utc(expires_at)
    if row is None:
        row = Entitlement(user_id=user_id, feature_key=feature_key, value_json=encoded, source=source, plan_code=plan_code, is_active=True, expires_at=norm_expiry)
        db.add(row)
    else:
        row.value_json, row.source, row.plan_code, row.is_active, row.expires_at = encoded, source, plan_code, True, norm_expiry
    db.flush()
    if commit:
        db.commit()
    return row


def revoke_entitlements_for_source(db: Session, user_id: str, source_id: str | None = None, *, commit: bool = True) -> int:
    """Deactivate active entitlements for a user (optionally scoped to a billing source)."""
    stmt = select(Entitlement).where(Entitlement.user_id == user_id, Entitlement.is_active.is_(True))
    if source_id:
        stmt = stmt.where(Entitlement.source == source_id)
    rows, now = db.scalars(stmt).all(), utcnow()
    for row in rows:
        row.is_active, row.expires_at = False, now
    db.flush()
    if commit:
        db.commit()
    return len(rows)


def sync_subscription_entitlements(
    db: Session, user_id: str, plan_code: str, status: str = "active",
    source_id: str = "subscription", expires_at: datetime | None = None, *, commit: bool = True,
) -> list[Entitlement]:
    """Synchronize DB Entitlement rows from canonical Plan definitions and subscription status."""
    now, norm_expiry = utcnow(), ensure_utc(expires_at)
    unexpired = norm_expiry is None or norm_expiry > now
    keeps_access = (status in _ACTIVE_STATUSES and unexpired) or (status == "cancelled" and norm_expiry is not None and norm_expiry > now)
    if not keeps_access:
        revoke_entitlements_for_source(db, user_id, None, commit=commit)
        return []
    plan = get_plan_record(db, plan_code)
    features = {**PLANS_CATALOG["free"]["entitlements"], **dict(plan.entitlements_json)}
    for stale in db.scalars(select(Entitlement).where(Entitlement.user_id == user_id, Entitlement.source == source_id, Entitlement.is_active.is_(True))).all():
        if stale.feature_key not in features:
            stale.is_active = False
    synced = [grant_entitlement(db, user_id, k, v, source=source_id, plan_code=plan.code, expires_at=norm_expiry, commit=False) for k, v in features.items()]
    if commit:
        db.commit()
    return synced


def _active_entitlements(db: Session, user_id: str) -> list[Entitlement]:
    now = utcnow()
    rows = db.scalars(select(Entitlement).where(Entitlement.user_id == user_id, Entitlement.is_active.is_(True))).all()
    return [r for r in rows if (ensure_utc(r.expires_at) is None or ensure_utc(r.expires_at) > now)]


def get_user_effective_entitlements(db: Session, user_id: str) -> dict[str, Any]:
    """Resolve user's effective entitlements from DB Entitlements overlaid on Free baseline."""
    seed_default_plans(db)
    free_plan = db.scalar(select(Plan).where(Plan.code == "free"))
    effective = dict(free_plan.entitlements_json) if free_plan else dict(PLANS_CATALOG["free"]["entitlements"])
    for row in _active_entitlements(db, user_id):
        effective[row.feature_key] = _decode_value(dict(row.value_json))
    effective["core_health_tracking"] = True
    return effective


def serialize_entitlement_rows(db: Session, user_id: str) -> list[dict[str, Any]]:
    """Return user's active unexpired Entitlement rows serialized for API responses."""
    return [{"id": r.id, "feature_key": r.feature_key, "value": _decode_value(dict(r.value_json)), "value_json": dict(r.value_json), "source": r.source, "plan_code": r.plan_code, "is_active": r.is_active, "expires_at": format_utc_iso(r.expires_at)} for r in _active_entitlements(db, user_id)]


def require_entitlement(feature_key: str):
    """FastAPI dependency enforcing an active convenience entitlement (never core health tracking)."""

    def _dependency(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)) -> Any:
        val = get_user_effective_entitlements(db, user.id).get(feature_key)
        if not val:
            raise VitalAppError(status_code=403, error_code="entitlement_required", title="Membership Feature Required", detail=f"Feature '{feature_key}' requires an active membership tier.")
        return val
    return _dependency
