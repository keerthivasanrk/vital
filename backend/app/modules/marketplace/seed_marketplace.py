"""Idempotent demo coach & 5-offer catalog seeding for zero-empty marketplace discovery."""

from __future__ import annotations

import secrets
from typing import Any, Final

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import VitalAppError
from app.core.security import hash_password
from app.modules.identity.models import User, UserProfile
from app.modules.marketplace.models import CoachCredential, CoachProfile, Offer, OfferPrice

_DEMO_COACHES: Final[tuple[dict[str, Any], ...]] = (
    {
        "slug": "vital",
        "email": "vital-coach@demo.vital.local",
        "display_name": "VITAL Coach Collective (@vital)",
        "legal_name": "VITAL Wellness Collective Pvt Ltd",
        "headline": "Calm strength, calisthenics, and habit sustainability",
        "bio": "Official VITAL sample coaching storefront illustrating transparent E-Commerce Rules 2020 seller disclosures.",
        "specialties": ["calisthenics", "strength", "mobility"],
        "languages": ["en", "hi"],
        "city": "Bengaluru",
        "credential": ("cpt", "ACE Certified Personal Trainer", "ACE"),
        "offers": [
            ("VITAL Coach Pass — Strength & Rhythm", "coach_pass", "strength", "hybrid", "revenuecat_iap", 199900, "monthly", 4),
            ("India Calisthenics Crew", "crew", "calisthenics", "calisthenics", "revenuecat_iap", 79900, "monthly", 4),
            ("4-Week Home Bodyweight Blueprint", "blueprint", "calisthenics", "home", "revenuecat_iap", 99900, "one_time", 4),
            ("21-Day Consistency Sprint", "sprint", "mobility", "hybrid", "revenuecat_iap", 59900, "program", 3),
            ("1:1 Form & Plan Check-In Session", "session", "strength", "gym", "razorpay_route", 69900, "one_time", 1),
        ],
    },
    {
        "slug": "ananya-dietitian-demo",
        "email": "ananya-rd@demo.vital.local",
        "display_name": "Ananya Rao, RD (Demo)",
        "legal_name": "Ananya Nutrition Practice",
        "headline": "Evidence-led Indian thali planning & clinical nutrition education",
        "bio": "Sample registered dietitian storefront with verified dietitian credential for medical nutrition therapy education.",
        "specialties": ["medical_nutrition_therapy", "indian_meals", "sustainable_fat_loss"],
        "languages": ["en", "hi", "ta"],
        "city": "Chennai",
        "credential": ("dietitian", "Registered Dietitian (IDA)", "Indian Dietetic Association"),
        "offers": [
            ("Balanced Indian Fuel Pass", "coach_pass", "medical_nutrition_therapy", "nutrition", "revenuecat_iap", 249900, "monthly", 4),
        ],
    },
)


def _get_or_create_demo_coach(db: Session, spec: dict[str, Any]) -> tuple[CoachProfile, bool]:
    existing = db.scalar(select(CoachProfile).where(CoachProfile.slug == spec["slug"]))
    if existing is not None:
        return existing, False

    user = db.scalar(select(User).where(User.email == spec["email"]))
    if user is None:
        user = User(
            email=spec["email"],
            password_hash=hash_password(secrets.token_urlsafe(24)),
            role="verified_coach",
            is_active=True,
            is_adult_verified=True,
            onboarding_stage=13,
            onboarding_completed=True,
        )
        db.add(user)
        db.flush()
        db.add(
            UserProfile(
                user_id=user.id,
                display_name=str(spec["display_name"]),
                username=f"demo_{spec['slug'][:20]}",
                country="IN",
                location_city=str(spec["city"]),
            )
        )

    settings = get_settings()
    disclosure: dict[str, Any] = {
        "seller_handle": f"@{spec['slug']}",
        "legal_name": spec["legal_name"],
        "display_name": spec["display_name"],
        "country": "IN",
        "city": spec["city"],
        "grievance_contact": settings.grievance_officer_email,
        "grievance_officer": settings.grievance_officer_name,
        "grievance_address": settings.grievance_officer_address,
        "pan_last4": "0000",
        "pan_masked": "XXXXXX0000",
        "scope_acknowledgement": "Non-diagnostic coaching and wellness education only; does not replace licensed medical care.",
        "zero_supplements_pledge": True,
        "ecommerce_rules_2020_compliant": True,
        "is_demo": True,
        "offer_configs": {},
    }
    coach = CoachProfile(
        user_id=user.id,
        slug=str(spec["slug"]),
        display_name=str(spec["display_name"]),
        legal_name=str(spec["legal_name"]),
        headline=str(spec["headline"]),
        bio=str(spec["bio"]),
        specialties=list(spec["specialties"]),
        languages=list(spec["languages"]),
        country="IN",
        city=str(spec["city"]),
        verification_status="verified",
        is_accepting_clients=True,
        disclosure_json=disclosure,
        pan_verified=True,
        pan_last4="0000",
        avg_rating=4.9,
        review_count=0,
    )
    db.add(coach)
    db.flush()

    ctype, ctitle, cissuer = spec["credential"]
    db.add(
        CoachCredential(
            coach_id=coach.id,
            user_id=user.id,
            credential_type=ctype,
            title=ctitle,
            issuer=cissuer,
            verification_status="verified",
        )
    )
    return coach, True


def seed_demo_marketplace(db: Session) -> dict[str, Any]:
    """Idempotently seed sample verified demo coaches and 5 offer types (disabled in production)."""
    if get_settings().environment.strip().lower() == "production":
        raise VitalAppError(
            status_code=403,
            error_code="demo_seeding_disabled_in_production",
            title="Demo Seeding Disabled",
            detail="Demo coach marketplace seeding is strictly disabled in production.",
        )

    created_coaches = 0
    created_offers = 0
    for spec in _DEMO_COACHES:
        coach, was_created = _get_or_create_demo_coach(db, spec)
        if was_created:
            created_coaches += 1

        existing_titles = set(
            db.scalars(select(Offer.title).where(Offer.coach_id == coach.id)).all()
        )
        disc = dict(coach.disclosure_json or {})
        offer_configs = dict(disc.get("offer_configs") or {})
        for title, otype, specialty, modality, rail, paise, period, weeks in spec["offers"]:
            if title in existing_titles:
                continue
            offer = Offer(
                coach_id=coach.id,
                title=title,
                category=otype,
                summary=f"Demo sample {otype.replace('_', ' ')} focused on {specialty.replace('_', ' ')}.",
                deliverables_json=["Structured weekly check-in", "Consent-first plan guidance", "0-supplement pledge"],
                refund_policy_summary="7-day transparent cancellation before first check-in",
                duration_weeks=weeks,
                max_active_clients=25,
                is_active=True,
                moderation_status="approved",
            )
            db.add(offer)
            db.flush()
            db.add(
                OfferPrice(
                    offer_id=offer.id,
                    billing_period=period,
                    currency="INR",
                    amount_paise=paise,
                    tax_inclusive=True,
                    is_active=True,
                )
            )
            offer_configs[offer.id] = {
                "offer_type": otype,
                "specialty": specialty,
                "modality": modality,
                "tags": [specialty, modality, "demo"],
                "billing_rail": rail,
                "available_rails": [rail, "google_play_ucb"],
                "is_demo": True,
            }
            created_offers += 1
        disc["offer_configs"] = offer_configs
        coach.disclosure_json = disc

    db.commit()
    total_coaches = int(
        db.scalar(select(func.count(CoachProfile.id)).where(CoachProfile.verification_status == "verified")) or 0
    )
    total_offers = int(db.scalar(select(func.count(Offer.id)).where(Offer.is_active.is_(True))) or 0)
    return {
        "seeded": True,
        "is_demo": True,
        "created_coaches": created_coaches,
        "created_offers": created_offers,
        "verified_coaches_count": total_coaches,
        "active_offers_count": total_offers,
    }
