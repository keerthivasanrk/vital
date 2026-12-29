"""Enrollment GST pricing, 18+ adult checks, serializers, and Stage B2-B financials hook."""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.identity.models import User, UserProfile
from app.modules.marketplace.consent_grant_service import is_grant_active
from app.modules.marketplace.models import (
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
    OfferPrice,
)

FinancialHook = Callable[
    [Session, Enrollment, CoachProfile, Offer, dict[str, Any]], dict[str, Any] | None
]
_FINANCIAL_HOOK_REGISTRY: dict[str, FinancialHook] = {}


def register_enrollment_financials_hook(hook: FinancialHook) -> None:
    """Attach Stage B2-B atomic ledger and invoice handler for settled enrollments."""
    _FINANCIAL_HOOK_REGISTRY["default"] = hook


def record_enrollment_financials(
    db: Session,
    enrollment: Enrollment,
    coach: CoachProfile,
    offer: Offer,
    pricing: dict[str, Any],
) -> dict[str, Any] | None:
    """Invoke attached Stage B2-B ledger/invoice hook if registered."""
    hook = _FINANCIAL_HOOK_REGISTRY.get("default")
    return hook(db, enrollment, coach, offer, pricing) if hook is not None else None


def compute_enrollment_pricing(price: OfferPrice) -> dict[str, Any]:
    """Compute deterministic integer-paise subtotal and 18% GST breakdown."""
    gst_bps = 1800
    if price.tax_inclusive:
        total_paise = int(price.amount_paise)
        subtotal_paise = round(total_paise * 10_000 / (10_000 + gst_bps))
        gst_paise = total_paise - subtotal_paise
    else:
        subtotal_paise = int(price.amount_paise)
        gst_paise = (subtotal_paise * gst_bps) // 10_000
        total_paise = subtotal_paise + gst_paise
    return {
        "currency": price.currency,
        "billing_period": price.billing_period,
        "tax_inclusive": bool(price.tax_inclusive),
        "gst_rate_bps": gst_bps,
        "subtotal_paise": subtotal_paise,
        "gst_paise": gst_paise,
        "total_paise": total_paise,
    }


def _age_years(dob: date, ref_date: date) -> int:
    return ref_date.year - dob.year - ((ref_date.month, ref_date.day) < (dob.month, dob.day))


def ensure_adult_eligible(db: Session, user: User) -> None:
    """Enforce verified 18+ adult status before marketplace enrollment."""
    min_age = get_settings().minimum_adult_age
    if not user.is_adult_verified:
        raise VitalAppError(
            status_code=403,
            error_code="adult_verification_required",
            title="Adult Verification Required",
            detail=f"Marketplace enrollment requires verified {min_age}+ adult status.",
        )
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if (
        profile
        and profile.date_of_birth is not None
        and _age_years(profile.date_of_birth, utcnow().date()) < min_age
    ):
        raise VitalAppError(
            status_code=403,
            error_code="adult_verification_required",
            title="Adult Verification Required",
            detail=f"Marketplace enrollment is restricted to adults aged {min_age}+.",
        )


def resolve_provider_mode(requested_provider: str | None, rail: str) -> str:
    """Resolve checkout billing provider and reject sandbox in production."""
    cfg = get_settings()
    if requested_provider:
        provider_mode = requested_provider.strip().lower()
    elif cfg.billing_provider == "dual":
        provider_mode = "razorpay" if "razorpay" in rail else "revenuecat"
    else:
        provider_mode = cfg.billing_provider

    if cfg.environment.strip().lower() == "production" and provider_mode == "sandbox":
        raise VitalAppError(
            status_code=503,
            error_code="sandbox_disabled_in_production",
            title="Sandbox Billing Disabled",
            detail="Sandbox marketplace checkout is disabled in production.",
        )
    return provider_mode


def serialize_enrollment(
    enrollment: Enrollment,
    *,
    offer: Offer | None = None,
    coach: CoachProfile | None = None,
    grant: ConsentGrant | None = None,
) -> dict[str, Any]:
    """Serialize Enrollment and associated unticked/active ConsentGrant status."""
    grant_active = is_grant_active(grant)
    return {
        "id": enrollment.id,
        "client_user_id": enrollment.client_user_id,
        "coach_id": enrollment.coach_id,
        "coach_display_name": coach.display_name if coach else None,
        "offer_id": enrollment.offer_id,
        "offer_title": offer.title if offer else None,
        "offer_price_id": enrollment.offer_price_id,
        "status": enrollment.status,
        "payment_provider": enrollment.payment_provider,
        "gross_amount_paise": enrollment.gross_amount_paise,
        "currency": enrollment.currency,
        "starts_at": format_utc_iso(enrollment.starts_at),
        "ends_at": format_utc_iso(enrollment.ends_at),
        "created_at": format_utc_iso(enrollment.created_at),
        "consent_grant": (
            {
                "id": grant.id,
                "granted": grant_active,
                "scopes": list(grant.allowed_scopes_json) if grant_active else [],
                "status": grant.status,
                "expires_at": format_utc_iso(grant.expires_at),
                "revoked_at": format_utc_iso(grant.revoked_at),
            }
            if grant is not None
            else None
        ),
    }
