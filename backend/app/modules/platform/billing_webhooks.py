"""Replay-safe Razorpay & RevenueCat webhook handlers with canonical PaymentEvent persistence."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.platform.billing_plans import (
    PLANS_CATALOG,
    get_plan_record,
    revoke_entitlements_for_source,
    sync_subscription_entitlements,
)
from app.modules.platform.billing_provider import RazorpayBillingProvider, RevenueCatBillingProvider
from app.modules.platform.billing_service import activate_subscription
from app.modules.platform.models import PaymentTransaction, Subscription, WebhookEvent
from app.modules.platform.models_billing import PaymentEvent


class RazorpayEventKind(StrEnum):
    """Supported Razorpay billing webhook event types."""

    PAYMENT_CAPTURED, SUBSCRIPTION_CHARGED, SUBSCRIPTION_ACTIVATED = "payment.captured", "subscription.charged", "subscription.activated"
    PAYMENT_FAILED, SUBSCRIPTION_CANCELLED, REFUND_PROCESSED, OTHER = "payment.failed", "subscription.cancelled", "refund.processed", "other"


class RevenueCatEventKind(StrEnum):
    """Supported RevenueCat subscription lifecycle webhook events."""

    INITIAL_PURCHASE, RENEWAL, UNCANCELLATION = "INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION"
    BILLING_ISSUE, CANCELLATION, EXPIRATION, OTHER = "BILLING_ISSUE", "CANCELLATION", "EXPIRATION", "other"


@dataclass(frozen=True, slots=True)
class ParsedRazorpayEvent:
    """Normalized fields extracted from flat or nested Razorpay webhook payloads."""

    event_id: str
    raw_event_type: str
    kind: RazorpayEventKind
    user_id: str | None
    plan_code: str
    payment_id: str
    order_id: str | None
    sub_id: str | None
    customer_id: str | None
    amount_paise: int
    currency: str


def _as_dict(val: Any) -> dict[str, Any]:
    return val if isinstance(val, dict) else {}


def _is_duplicate_event(db: Session, event_id: str) -> bool:
    return bool(
        db.scalar(select(WebhookEvent.id).where(WebhookEvent.external_event_id == event_id))
        or db.scalar(select(PaymentEvent.id).where(PaymentEvent.external_event_id == event_id))
    )


def _record_event_rows(
    db: Session, *, provider: str, event_id: str, event_type: str, user_id: str | None,
    sub_id: str | None, amount_paise: int, currency: str, payload: dict[str, Any],
) -> None:
    valid_uid = user_id if (user_id and db.get(User, user_id) is not None) else None
    db.add(WebhookEvent(provider=provider, external_event_id=event_id, event_type=event_type, payload=payload))
    db.add(PaymentEvent(user_id=valid_uid, provider=provider, external_event_id=event_id, event_type=event_type, reference_type="subscription" if sub_id else None, reference_id=sub_id, amount_paise=max(0, amount_paise), currency=currency, status="processed", payload_json=payload))


def _apply_grace(db: Session, sub: Subscription | None, user_id: str, provider: str, grace_end: datetime) -> None:
    if sub is not None and sub.plan_code != "free":
        sub.status, sub.grace_period_end = "grace_period", grace_end
        sync_subscription_entitlements(db, user_id, sub.plan_code, "grace_period", provider, grace_end, commit=False)


def _apply_free_downgrade(db: Session, sub: Subscription | None, user_id: str, status: str) -> None:
    revoke_entitlements_for_source(db, user_id, None, commit=False)
    if sub is not None:
        sub.status, sub.plan_code, sub.price_inr, sub.billing_period = status, "free", 0, "forever"
        sub.cancel_at_period_end, sub.grace_period_end, sub.entitlements = False, None, dict(PLANS_CATALOG["free"]["entitlements"])


def _parse_razorpay_event(db: Session, payload: dict[str, Any], raw_body: bytes) -> ParsedRazorpayEvent:
    event_id = str(payload.get("event_id") or payload.get("id") or hashlib.sha256(raw_body).hexdigest()[:32])
    raw_type = str(payload.get("event") or "payment.captured").strip().lower()
    try:
        kind = RazorpayEventKind(raw_type)
    except ValueError:
        kind = RazorpayEventKind.OTHER
    nested = _as_dict(payload.get("payload"))
    pay_ent, sub_ent, ref_ent = _as_dict(_as_dict(nested.get("payment")).get("entity")), _as_dict(_as_dict(nested.get("subscription")).get("entity")), _as_dict(_as_dict(nested.get("refund")).get("entity"))
    notes = {**_as_dict(sub_ent.get("notes")), **_as_dict(pay_ent.get("notes")), **_as_dict(ref_ent.get("notes"))}
    payment_id = str(ref_ent.get("payment_id") or pay_ent.get("id") or payload.get("payment_id") or event_id)
    sub_id_str = str(sub_ent.get("id") or pay_ent.get("subscription_id") or payload.get("subscription_id") or "") or None
    pt_row = db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == payment_id))
    sub_row = db.scalar(select(Subscription).where(Subscription.provider_subscription_id == sub_id_str)) if sub_id_str else None
    raw_uid = notes.get("user_id") or payload.get("user_id")
    uid = str(raw_uid) if isinstance(raw_uid, str) and raw_uid else (pt_row.user_id if pt_row else (sub_row.user_id if sub_row else None))
    uid = None if uid == "deleted_user" else uid
    plan_code = str(notes.get("plan_code") or payload.get("plan_code") or (pt_row.plan_code if pt_row else "") or (sub_row.plan_code if sub_row else "") or "plus")
    plan_code = plan_code if plan_code in PLANS_CATALOG else "plus"
    raw_amt = ref_ent.get("amount") or pay_ent.get("amount") or payload.get("amount_paise") or int(PLANS_CATALOG[plan_code]["price_paise"])
    return ParsedRazorpayEvent(
        event_id=event_id, raw_event_type=raw_type, kind=kind, user_id=uid, plan_code=plan_code, payment_id=payment_id,
        order_id=str(pay_ent.get("order_id") or payload.get("order_id") or "") or None, sub_id=sub_id_str,
        customer_id=str(sub_ent.get("customer_id") or pay_ent.get("customer_id") or "") or None,
        amount_paise=int(raw_amt), currency=str(pay_ent.get("currency") or ref_ent.get("currency") or payload.get("currency") or "INR"),
    )


def _apply_razorpay_transition(db: Session, parsed: ParsedRazorpayEvent) -> Subscription | None:
    if not parsed.user_id:
        return None
    sub = db.scalar(select(Subscription).where(Subscription.user_id == parsed.user_id))
    match parsed.kind:
        case RazorpayEventKind.PAYMENT_CAPTURED | RazorpayEventKind.SUBSCRIPTION_CHARGED | RazorpayEventKind.SUBSCRIPTION_ACTIVATED:
            sub = activate_subscription(db, user_id=parsed.user_id, plan_code=parsed.plan_code, provider="razorpay", payment_id=parsed.payment_id, order_id=parsed.order_id, amount_paise=parsed.amount_paise, currency=parsed.currency, provider_subscription_id=parsed.sub_id, provider_customer_id=parsed.customer_id, commit=False)
            record_audit(db, actor_user_id=parsed.user_id, action="SUBSCRIPTION_ACTIVATED", target_type="subscription", target_id=sub.id, details={"provider": "razorpay", "plan_code": parsed.plan_code, "event_id": parsed.event_id})
        case RazorpayEventKind.PAYMENT_FAILED:
            if not db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == parsed.payment_id)):
                db.add(PaymentTransaction(user_id=parsed.user_id, provider="razorpay", provider_payment_id=parsed.payment_id, order_id=parsed.order_id, plan_code=parsed.plan_code, amount_inr=parsed.amount_paise // 100, currency=parsed.currency, gross_amount_paise=parsed.amount_paise, net_amount_paise=parsed.amount_paise, reference_type="subscription", reference_id=sub.id if sub else None, status="failed"))
            grace_end = utcnow() + timedelta(days=5)
            _apply_grace(db, sub, parsed.user_id, "razorpay", grace_end)
            if sub is not None and sub.plan_code != "free":
                record_audit(db, actor_user_id=parsed.user_id, action="SUBSCRIPTION_PAYMENT_FAILED_GRACE", target_type="subscription", target_id=sub.id, details={"grace_period_end": format_utc_iso(grace_end), "event_id": parsed.event_id})
        case RazorpayEventKind.SUBSCRIPTION_CANCELLED:
            if sub is not None:
                sub.cancel_at_period_end = True
                record_audit(db, actor_user_id=parsed.user_id, action="SUBSCRIPTION_CANCEL_REQUESTED", target_type="subscription", target_id=sub.id, details={"provider": "razorpay", "event_id": parsed.event_id})
        case RazorpayEventKind.REFUND_PROCESSED:
            pt = db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == parsed.payment_id))
            if pt is not None:
                pt.status = "refunded"
            _apply_free_downgrade(db, sub, parsed.user_id, "refunded")
            record_audit(db, actor_user_id=parsed.user_id, action="SUBSCRIPTION_REFUNDED", target_type="subscription", target_id=sub.id if sub else parsed.user_id, details={"payment_id": parsed.payment_id, "event_id": parsed.event_id})
        case RazorpayEventKind.OTHER:
            pass
        case unreachable:
            assert_never(unreachable)
    return sub


def process_razorpay_webhook(db: Session, *, raw_body: bytes, signature: str, payload: dict[str, Any]) -> dict[str, str]:
    """Verify Razorpay signature and process payment/subscription/refund events idempotently."""
    cfg = get_settings()
    if not RazorpayBillingProvider(key_id=cfg.razorpay_key_id, key_secret=cfg.razorpay_key_secret, webhook_secret=cfg.razorpay_webhook_secret).verify_razorpay_signature(raw_body=raw_body, signature=signature):
        raise VitalAppError(status_code=401, error_code="invalid_webhook_signature", title="Invalid Webhook Signature", detail="Invalid Razorpay webhook signature.")
    parsed = _parse_razorpay_event(db, payload, raw_body)
    if _is_duplicate_event(db, parsed.event_id):
        return {"status": "already_processed", "event_id": parsed.event_id}
    sub = _apply_razorpay_transition(db, parsed)
    _record_event_rows(db, provider="razorpay", event_id=parsed.event_id, event_type=parsed.raw_event_type, user_id=parsed.user_id, sub_id=sub.id if sub else None, amount_paise=parsed.amount_paise, currency=parsed.currency, payload=payload)
    db.commit()
    return {"status": "processed", "event_id": parsed.event_id}


def _map_revenuecat_plan_code(raw_product_id: str) -> str:
    lowered = raw_product_id.strip().lower()
    if lowered in PLANS_CATALOG:
        return lowered
    if "annual" in lowered:
        return "plus_annual"
    return "pro" if "pro" in lowered else ("plus" if "plus" in lowered else "free")


def process_revenuecat_webhook(db: Session, *, authorization: str, payload: dict[str, Any]) -> dict[str, str]:
    """Verify RevenueCat Bearer auth and apply subscription lifecycle events idempotently."""
    cfg = get_settings()
    if not RevenueCatBillingProvider(api_key=cfg.revenuecat_api_key, webhook_auth=cfg.revenuecat_webhook_auth).verify_webhook_auth(authorization=authorization):
        raise VitalAppError(status_code=401, error_code="invalid_webhook_auth", title="Invalid Webhook Authorization", detail="Invalid RevenueCat webhook Authorization header.")
    event = _as_dict(payload.get("event")) or payload
    raw_id = event.get("id") or payload.get("event_id")
    event_id = raw_id.strip() if isinstance(raw_id, str) and raw_id.strip() else hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")).hexdigest()[:32]
    if _is_duplicate_event(db, event_id):
        return {"status": "already_processed", "event_id": event_id}
    raw_type = str(event.get("type") or payload.get("event_type") or "INITIAL_PURCHASE").upper()
    try:
        kind = RevenueCatEventKind(raw_type)
    except ValueError:
        kind = RevenueCatEventKind.OTHER
    raw_uid = event.get("app_user_id") or event.get("user_id") or payload.get("user_id")
    uid = str(raw_uid) if isinstance(raw_uid, str) and raw_uid else None
    plan_code = _map_revenuecat_plan_code(str(event.get("product_id") or event.get("plan_code") or "plus"))
    exp_ms = event.get("expiration_at_ms")
    exp_dt = datetime.fromtimestamp(float(exp_ms) / 1000.0, tz=UTC) if isinstance(exp_ms, int | float) else None
    plan_paise = get_plan_record(db, plan_code).price_paise
    sub = db.scalar(select(Subscription).where(Subscription.user_id == uid)) if uid else None
    if uid:
        match kind:
            case RevenueCatEventKind.INITIAL_PURCHASE | RevenueCatEventKind.RENEWAL:
                sub = activate_subscription(db, user_id=uid, plan_code=plan_code, provider="revenuecat", payment_id=f"rc_{event_id}", amount_paise=plan_paise, period_end_override=exp_dt, commit=False)
            case RevenueCatEventKind.UNCANCELLATION:
                if sub is not None and sub.plan_code != "free":
                    sub.status, sub.cancel_at_period_end, sub.grace_period_end, sub.current_period_end = "active", False, None, (exp_dt or sub.current_period_end)
                    sync_subscription_entitlements(db, uid, sub.plan_code, "active", "revenuecat", sub.current_period_end, commit=False)
                else:
                    sub = activate_subscription(db, user_id=uid, plan_code=plan_code, provider="revenuecat", payment_id=f"rc_{event_id}", amount_paise=plan_paise, period_end_override=exp_dt, commit=False)
            case RevenueCatEventKind.BILLING_ISSUE:
                _apply_grace(db, sub, uid, "revenuecat", exp_dt or (utcnow() + timedelta(days=5)))
            case RevenueCatEventKind.CANCELLATION:
                if sub is not None:
                    sub.status, sub.cancel_at_period_end = "cancelled", True
                    sync_subscription_entitlements(db, uid, sub.plan_code, "cancelled", "revenuecat", exp_dt or sub.current_period_end, commit=False)
            case RevenueCatEventKind.EXPIRATION:
                _apply_free_downgrade(db, sub, uid, "expired")
            case RevenueCatEventKind.OTHER:
                pass
            case unreachable:
                assert_never(unreachable)
        record_audit(db, actor_user_id=uid, action="REVENUECAT_SUBSCRIPTION_UPDATED", target_type="subscription", target_id=sub.id if sub else uid, details={"event_type": raw_type, "event_id": event_id})
    _record_event_rows(db, provider="revenuecat", event_id=event_id, event_type=raw_type, user_id=uid, sub_id=sub.id if sub else None, amount_paise=plan_paise if kind in {RevenueCatEventKind.INITIAL_PURCHASE, RevenueCatEventKind.RENEWAL} else 0, currency=str(event.get("currency") or "INR"), payload=payload)
    db.commit()
    return {"status": "processed", "event_id": event_id}
