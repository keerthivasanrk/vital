"""Marketplace offer enrollment workflow and unticked default ConsentGrant creation."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.modules.identity.models import User
from app.modules.marketplace.enrollment_helpers import (
    compute_enrollment_pricing,
    ensure_adult_eligible,
    record_enrollment_financials,
    register_enrollment_financials_hook,
    resolve_provider_mode,
    serialize_enrollment,
)
from app.modules.marketplace.models import (
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
    OfferPrice,
)
from app.modules.marketplace.schemas import EnrollmentCheckoutRequest
from app.modules.marketplace.serializers import get_offer_config

__all__ = [
    "enroll_in_offer",
    "list_my_enrollments",
    "record_enrollment_financials",
    "register_enrollment_financials_hook",
]


def _load_valid_offer_and_price(
    db: Session, user: User, payload: EnrollmentCheckoutRequest
) -> tuple[Offer, CoachProfile, OfferPrice]:
    offer = db.get(Offer, payload.offer_id)
    if offer is None or not offer.is_active or offer.moderation_status != "approved":
        raise VitalAppError(
            status_code=404, error_code="offer_not_found", title="Offer Not Found", detail="Coaching offer is unavailable."
        )
    coach = db.get(CoachProfile, offer.coach_id)
    if coach is None or coach.verification_status != "verified":
        raise VitalAppError(
            status_code=403, error_code="verified_coach_required", title="Coach Not Verified", detail="Coach is not verified."
        )
    if not coach.is_accepting_clients:
        raise VitalAppError(
            status_code=409,
            error_code="coach_not_accepting_clients",
            title="Coach Unavailable",
            detail="Coach is not accepting new clients right now.",
        )
    if coach.user_id == user.id:
        raise VitalAppError(
            status_code=400, error_code="self_enrollment_not_allowed", title="Invalid Enrollment", detail="Coaches cannot enroll in their own offers."
        )

    price = (
        db.scalar(
            select(OfferPrice).where(
                OfferPrice.id == payload.offer_price_id, OfferPrice.offer_id == offer.id, OfferPrice.is_active.is_(True)
            )
        )
        if payload.offer_price_id
        else db.scalar(
            select(OfferPrice)
            .where(OfferPrice.offer_id == offer.id, OfferPrice.is_active.is_(True))
            .order_by(OfferPrice.amount_paise.asc())
        )
    )
    if price is None:
        raise VitalAppError(
            status_code=404, error_code="offer_price_not_found", title="Offer Price Not Found", detail="No active pricing option found."
        )

    active_count = (
        db.scalar(
            select(func.count(Enrollment.id)).where(
                Enrollment.offer_id == offer.id, Enrollment.status.in_(("active", "pending_payment"))
            )
        )
        or 0
    )
    if active_count >= offer.max_active_clients:
        raise VitalAppError(
            status_code=409,
            error_code="offer_capacity_reached",
            title="Offer Capacity Reached",
            detail="This coaching offer has reached its maximum client capacity.",
        )
    return offer, coach, price


def enroll_in_offer(
    db: Session, user: User, payload: EnrollmentCheckoutRequest, *, idempotency_key: str
) -> dict[str, Any]:
    """Enroll an 18+ adult user in an active offer with unticked default ConsentGrant."""
    if not is_enabled(db, "coach_marketplace", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="coach_marketplace_disabled",
            title="Marketplace Disabled",
            detail="Coach marketplace is currently disabled.",
        )
    ensure_adult_eligible(db, user)
    offer, coach, price = _load_valid_offer_and_price(db, user, payload)

    offer_cfg = get_offer_config(coach, offer)
    rail = payload.billing_rail or str(offer_cfg["billing_rail"])
    provider_mode = resolve_provider_mode(payload.provider, rail)
    req_complete = payload.complete_sandbox_now if payload.complete_sandbox_now is not None else payload.complete_now
    should_complete = (provider_mode == "sandbox") if req_complete is None else req_complete
    if should_complete and provider_mode != "sandbox":
        raise VitalAppError(
            status_code=400,
            error_code="sandbox_settlement_requires_sandbox",
            title="Sandbox Required",
            detail="Immediate settlement is only supported in sandbox billing mode.",
        )

    pricing = compute_enrollment_pricing(price)
    now = utcnow()
    enrollment = Enrollment(
        client_user_id=user.id,
        coach_id=coach.id,
        offer_id=offer.id,
        offer_price_id=price.id,
        status="active" if should_complete else "pending_payment",
        payment_provider=provider_mode,
        gross_amount_paise=pricing["total_paise"],
        currency=price.currency,
        intake_answers_json=dict(payload.intake_answers),
        idempotency_key=idempotency_key,
        starts_at=now if should_complete else None,
        ends_at=(now + timedelta(weeks=offer.duration_weeks)) if should_complete else None,
    )
    db.add(enrollment)
    db.flush()

    grant: ConsentGrant | None = None
    financials: dict[str, Any] | None = None
    if should_complete:
        grant = ConsentGrant(
            client_user_id=user.id,
            coach_id=coach.id,
            enrollment_id=enrollment.id,
            allowed_scopes_json=[],
            include_body_metrics=False,
            status="inactive",
            revoked_at=None,
            expires_at=None,
        )
        db.add(grant)
        db.flush()
        financials = record_enrollment_financials(db, enrollment, coach, offer, pricing)

    order_digest = hashlib.sha256(f"{user.id}:{offer.id}:{idempotency_key}".encode()).hexdigest()[:16]
    record_audit(
        db,
        actor_user_id=user.id,
        action="MARKETPLACE_ENROLLMENT_CREATED",
        target_type="enrollment",
        target_id=enrollment.id,
        details={"offer_id": offer.id, "coach_id": coach.id, "status": enrollment.status, "rail": rail},
    )
    emit_event(
        db,
        event_type="MARKETPLACE_ENROLLMENT_CREATED",
        aggregate_type="enrollment",
        aggregate_id=enrollment.id,
        payload={"client_user_id": user.id, "coach_id": coach.id, "offer_id": offer.id, "status": enrollment.status},
    )
    db.commit()
    db.refresh(enrollment)
    if grant is not None:
        db.refresh(grant)
    return {
        **serialize_enrollment(enrollment, offer=offer, coach=coach, grant=grant),
        "billing_rail": rail,
        "is_sandbox": provider_mode == "sandbox",
        "pricing_breakdown": pricing,
        "checkout_descriptor": {
            "order_id": f"enr_ord_{order_digest}",
            "provider": provider_mode,
            "billing_rail": rail,
            "amount_paise": pricing["total_paise"],
            "currency": pricing["currency"],
            "is_sandbox": provider_mode == "sandbox",
        },
        "financials": financials,
    }


def list_my_enrollments(db: Session, user: User) -> list[dict[str, Any]]:
    """List authenticated user's coaching enrollments and current Coach Pass consent grants."""
    rows = db.scalars(
        select(Enrollment).where(Enrollment.client_user_id == user.id).order_by(desc(Enrollment.created_at))
    ).all()
    items: list[dict[str, Any]] = []
    for enr in rows:
        offer = db.get(Offer, enr.offer_id) if enr.offer_id else None
        coach = db.get(CoachProfile, enr.coach_id) if enr.coach_id else None
        grant = db.scalar(select(ConsentGrant).where(ConsentGrant.enrollment_id == enr.id))
        items.append(serialize_enrollment(enr, offer=offer, coach=coach, grant=grant))
    return items
