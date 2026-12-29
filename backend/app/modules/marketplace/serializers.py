"""Shared marketplace serializers, E-Commerce Rules 2020 disclosures, and rail configuration."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso
from app.core.storage import storage
from app.modules.marketplace.models import CoachCredential, CoachProfile, Offer, OfferPrice
from app.modules.marketplace.schemas import BILLING_RAILS, OFFER_TYPES


def resolve_default_rail(offer_type: str, requested_rail: str | None = None) -> tuple[str, list[str]]:
    """Resolve primary billing rail and supported alternate rails for an offer type."""
    if requested_rail and requested_rail in BILLING_RAILS:
        primary = requested_rail
    elif offer_type == "session":
        primary = "razorpay_route"
    else:
        primary = "revenuecat_iap"

    alternates = (
        ["razorpay_route", "google_play_ucb"]
        if offer_type == "session"
        else ["revenuecat_iap", "razorpay_subscriptions", "google_play_ucb"]
    )
    if primary not in alternates:
        alternates = [primary, *alternates]
    return primary, alternates


def extract_seller_disclosure(coach: CoachProfile) -> dict[str, Any]:
    """Return E-Commerce Rules 2020 seller disclosure without internal offer config blobs."""
    raw = dict(coach.disclosure_json or {})
    raw.pop("offer_configs", None)
    settings = get_settings()
    return {
        "seller_handle": raw.get("seller_handle") or f"@{coach.slug}",
        "legal_name": raw.get("legal_name") or coach.legal_name or coach.display_name,
        "display_name": coach.display_name,
        "country": raw.get("country") or coach.country,
        "city": raw.get("city") or coach.city,
        "grievance_contact": raw.get("grievance_contact") or settings.grievance_officer_email,
        "grievance_officer": raw.get("grievance_officer") or settings.grievance_officer_name,
        "grievance_address": raw.get("grievance_address") or settings.grievance_officer_address,
        "scope_acknowledgement": raw.get("scope_acknowledgement")
        or "Non-diagnostic coaching and wellness education only; does not replace licensed medical care.",
        "zero_supplements_pledge": bool(raw.get("zero_supplements_pledge", True)),
        "ecommerce_rules_2020_compliant": bool(raw.get("ecommerce_rules_2020_compliant", True)),
        "is_demo": bool(raw.get("is_demo", False)),
    }


def serialize_credential(cred: CoachCredential, *, include_private: bool = False) -> dict[str, Any]:
    """Serialize CoachCredential safely for public discovery or private coach KYC review."""
    base: dict[str, Any] = {
        "id": cred.id,
        "credential_type": cred.credential_type,
        "title": cred.title,
        "issuer": cred.issuer,
        "issued_year": cred.issued_year,
        "verification_status": cred.verification_status,
        "expires_at": format_utc_iso(cred.expires_at),
        "created_at": format_utc_iso(cred.created_at),
    }
    if include_private:
        base["credential_number"] = cred.credential_number
        base["document_storage_key"] = cred.document_storage_key
        base["review_note"] = cred.review_note
        base["signed_document_url"] = (
            storage.create_signed_url(bucket=storage.evidence_bucket, key=cred.document_storage_key)
            if cred.document_storage_key
            else None
        )
    return base


def serialize_coach_summary(coach: CoachProfile) -> dict[str, Any]:
    """Serialize public coach summary with seller disclosure and demo indicator."""
    disclosure = extract_seller_disclosure(coach)
    return {
        "id": coach.id,
        "slug": coach.slug,
        "display_name": coach.display_name,
        "headline": coach.headline,
        "specialties": list(coach.specialties or []),
        "languages": list(coach.languages or []),
        "country": coach.country,
        "city": coach.city,
        "verification_status": coach.verification_status,
        "is_accepting_clients": coach.is_accepting_clients,
        "avg_rating": coach.avg_rating,
        "review_count": coach.review_count,
        "is_demo": bool(disclosure.get("is_demo", False)),
        "seller_disclosure": disclosure,
    }


def serialize_coach_private(db: Session, coach: CoachProfile) -> dict[str, Any]:
    """Serialize full KYC/profile view for the applying coach (never raw PAN)."""
    creds = db.scalars(
        select(CoachCredential)
        .where(CoachCredential.coach_id == coach.id)
        .order_by(CoachCredential.created_at.desc())
    ).all()
    return {
        **serialize_coach_summary(coach),
        "user_id": coach.user_id,
        "legal_name": coach.legal_name,
        "bio": coach.bio,
        "pan_verified": coach.pan_verified,
        "pan_last4": coach.pan_last4,
        "pan_masked": f"XXXXXX{coach.pan_last4}" if coach.pan_last4 else None,
        "gstin": coach.gstin,
        "credentials": [serialize_credential(c, include_private=True) for c in creds],
        "created_at": format_utc_iso(coach.created_at),
        "updated_at": format_utc_iso(coach.updated_at),
    }


def get_offer_config(coach: CoachProfile, offer: Offer) -> dict[str, Any]:
    """Read stored offer-level rail, specialty, modality, tags, and demo config."""
    configs = (coach.disclosure_json or {}).get("offer_configs") or {}
    raw = configs.get(offer.id) if isinstance(configs, dict) else None
    cfg = dict(raw) if isinstance(raw, dict) else {}
    offer_type = str(
        cfg.get("offer_type") or (offer.category if offer.category in OFFER_TYPES else "coach_pass")
    )
    default_rail, default_rails = resolve_default_rail(offer_type, cfg.get("billing_rail"))
    return {
        "offer_type": offer_type,
        "specialty": str(cfg.get("specialty") or offer.category or "general_fitness"),
        "modality": str(cfg.get("modality") or "hybrid"),
        "tags": list(cfg.get("tags") or []),
        "billing_rail": default_rail,
        "available_rails": list(cfg.get("available_rails") or default_rails),
        "is_demo": bool(cfg.get("is_demo") or (coach.disclosure_json or {}).get("is_demo", False)),
    }


def serialize_offer(db: Session, offer: Offer, coach: CoachProfile) -> dict[str, Any]:
    """Serialize Offer with active OfferPrices, rail config, seller disclosure, and demo flag."""
    prices = db.scalars(
        select(OfferPrice)
        .where(OfferPrice.offer_id == offer.id, OfferPrice.is_active.is_(True))
        .order_by(OfferPrice.amount_paise.asc())
    ).all()
    cfg = get_offer_config(coach, offer)
    disclosure = extract_seller_disclosure(coach)
    return {
        "id": offer.id,
        "coach_id": coach.id,
        "title": offer.title,
        "offer_type": cfg["offer_type"],
        "category": offer.category,
        "specialty": cfg["specialty"],
        "modality": cfg["modality"],
        "tags": cfg["tags"],
        "summary": offer.summary,
        "deliverables": list(offer.deliverables_json or []),
        "refund_policy_summary": offer.refund_policy_summary,
        "duration_weeks": offer.duration_weeks,
        "max_active_clients": offer.max_active_clients,
        "billing_rail": cfg["billing_rail"],
        "available_rails": cfg["available_rails"],
        "is_active": offer.is_active,
        "is_demo": cfg["is_demo"],
        "demo_badge": "Demo Sample Coach" if cfg["is_demo"] else None,
        "prices": [
            {
                "id": p.id,
                "billing_period": p.billing_period,
                "currency": p.currency,
                "amount_paise": p.amount_paise,
                "amount_inr": p.amount_paise // 100,
                "tax_inclusive": p.tax_inclusive,
            }
            for p in prices
        ],
        "coach": serialize_coach_summary(coach),
        "seller_disclosure": disclosure,
        "created_at": format_utc_iso(offer.created_at),
    }
