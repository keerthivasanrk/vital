"""Marketplace offer creation enforcing 0-supplement and verified dietitian MNT rules."""

from __future__ import annotations

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.modules.marketplace.discovery_service import (
    get_coach_public_detail,
    list_marketplace_offers,
    list_verified_coaches,
)
from app.modules.marketplace.models import CoachCredential, CoachProfile, Offer, OfferPrice
from app.modules.marketplace.schemas import (
    MNT_KEYWORDS,
    OFFER_TYPES,
    OfferCreateRequest,
    has_banned_supplement_terms,
)
from app.modules.marketplace.serializers import resolve_default_rail, serialize_offer

__all__ = [
    "create_offer",
    "get_coach_public_detail",
    "list_marketplace_offers",
    "list_verified_coaches",
]

DIETITIAN_CREDENTIAL_TYPES: Final[frozenset[str]] = frozenset(
    {"dietitian", "registered_dietitian", "clinical_dietitian"}
)


def _requires_mnt_credential(payload: OfferCreateRequest) -> bool:
    tokens = {
        payload.specialty.strip().lower(),
        (payload.category or "").strip().lower(),
        *(t.strip().lower() for t in payload.tags),
    }
    return bool(tokens & MNT_KEYWORDS)


def _has_verified_dietitian_credential(db: Session, coach_id: str) -> bool:
    now = utcnow()
    creds = db.scalars(
        select(CoachCredential).where(
            CoachCredential.coach_id == coach_id,
            CoachCredential.verification_status == "verified",
        )
    ).all()
    for cred in creds:
        exp = ensure_utc(cred.expires_at)
        if cred.credential_type.strip().lower() in DIETITIAN_CREDENTIAL_TYPES and (
            exp is None or exp > now
        ):
            return True
    return False


def create_offer(db: Session, coach: CoachProfile, payload: OfferCreateRequest) -> dict[str, Any]:
    """Create a structured coaching offer enforcing 0-supplements and verified dietitian MNT gate."""
    if not is_enabled(db, "coach_marketplace", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="coach_marketplace_disabled",
            title="Marketplace Disabled",
            detail="Coach marketplace is currently disabled.",
        )
    if coach.verification_status != "verified":
        raise VitalAppError(
            status_code=403,
            error_code="verified_coach_required",
            title="Verified Coach Required",
            detail="Only verified coaches can publish marketplace offers.",
        )
    if has_banned_supplement_terms(
        payload.title, payload.summary, payload.specialty, *payload.tags, *payload.deliverables
    ):
        raise VitalAppError(
            status_code=422,
            error_code="banned_supplement_offer",
            title="Prohibited Offer Content",
            detail="Supplements, steroids, fat burners, and SARMs are strictly prohibited.",
        )
    if _requires_mnt_credential(payload) and not _has_verified_dietitian_credential(db, coach.id):
        raise VitalAppError(
            status_code=403,
            error_code="verified_dietitian_credential_required",
            title="Verified Dietitian Credential Required",
            detail="Medical nutrition therapy and therapeutic nutrition offers require an approved dietitian credential.",
        )

    offer_type = payload.category if (payload.category in OFFER_TYPES) else payload.offer_type
    specialty = (
        payload.specialty
        if (payload.category in OFFER_TYPES or not payload.category)
        else payload.category
    )
    rail, available_rails = resolve_default_rail(offer_type, payload.billing_rail)

    offer = Offer(
        coach_id=coach.id,
        title=payload.title.strip(),
        category=offer_type,
        summary=payload.summary.strip(),
        deliverables_json=[d.strip() for d in payload.deliverables if d.strip()],
        refund_policy_summary=payload.refund_policy_summary.strip(),
        duration_weeks=payload.duration_weeks,
        max_active_clients=payload.max_active_clients,
        is_active=True,
        moderation_status="approved",
    )
    db.add(offer)
    db.flush()

    for price in payload.prices:
        db.add(
            OfferPrice(
                offer_id=offer.id,
                billing_period=price.billing_period,
                currency=price.currency.upper(),
                amount_paise=price.amount_paise,
                tax_inclusive=price.tax_inclusive,
                is_active=True,
            )
        )

    disc = dict(coach.disclosure_json or {})
    offer_configs = dict(disc.get("offer_configs") or {})
    offer_configs[offer.id] = {
        "offer_type": offer_type,
        "specialty": specialty.strip().lower(),
        "modality": payload.modality.strip().lower(),
        "tags": [t.strip().lower() for t in payload.tags if t.strip()],
        "billing_rail": rail,
        "available_rails": available_rails,
        "is_demo": False,
    }
    disc["offer_configs"] = offer_configs
    coach.disclosure_json = disc

    record_audit(
        db,
        actor_user_id=coach.user_id,
        action="COACH_OFFER_CREATED",
        target_type="offer",
        target_id=offer.id,
        details={"coach_id": coach.id, "offer_type": offer_type, "billing_rail": rail},
    )
    emit_event(
        db,
        event_type="COACH_OFFER_CREATED",
        aggregate_type="offer",
        aggregate_id=offer.id,
        payload={"coach_id": coach.id, "offer_type": offer_type},
    )
    db.commit()
    db.refresh(offer)
    return serialize_offer(db, offer, coach)
