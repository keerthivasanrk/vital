"""Marketplace discovery queries for verified coaches, offers, seller disclosures, and reviews."""

from __future__ import annotations

from typing import Any

from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.identity.models import UserProfile
from app.modules.marketplace.models import CoachCredential, CoachProfile, Offer, Review
from app.modules.marketplace.seed_marketplace import seed_demo_marketplace
from app.modules.marketplace.serializers import (
    serialize_coach_summary,
    serialize_credential,
    serialize_offer,
)


def _ensure_marketplace_enabled(db: Session) -> None:
    if not is_enabled(db, "coach_marketplace", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="coach_marketplace_disabled",
            title="Marketplace Disabled",
            detail="Coach marketplace is currently disabled.",
        )


def _maybe_seed_non_prod(db: Session) -> None:
    if get_settings().environment.strip().lower() == "production":
        return
    has_verified = db.scalar(
        select(CoachProfile.id).where(CoachProfile.verification_status == "verified").limit(1)
    )
    if has_verified is None:
        seed_demo_marketplace(db)


def list_marketplace_offers(
    db: Session,
    *,
    query: str | None = None,
    category: str | None = None,
    offer_type: str | None = None,
    language: str | None = None,
    modality: str | None = None,
    max_price_inr: int | None = None,
    verified_only: bool = True,
    include_demo: bool = True,
) -> list[dict[str, Any]]:
    """List active coaching offers with multi-facet search and production demo filtering."""
    _ensure_marketplace_enabled(db)
    _maybe_seed_non_prod(db)
    is_prod = get_settings().environment.strip().lower() == "production"

    stmt = (
        select(Offer, CoachProfile)
        .join(CoachProfile, CoachProfile.id == Offer.coach_id)
        .where(Offer.is_active.is_(True), Offer.moderation_status == "approved")
        .order_by(desc(CoachProfile.avg_rating), desc(Offer.created_at))
    )
    if verified_only:
        stmt = stmt.where(CoachProfile.verification_status == "verified")

    results: list[dict[str, Any]] = []
    q_norm = query.strip().lower() if query and query.strip() else None
    cat_norm = category.strip().lower() if category and category.strip() else None
    ot_norm = offer_type.strip().lower() if offer_type and offer_type.strip() else None
    lang_norm = language.strip().lower() if language and language.strip() else None
    mod_norm = modality.strip().lower() if modality and modality.strip() else None

    for offer, coach in db.execute(stmt).all():
        item = serialize_offer(db, offer, coach)
        if (is_prod or not include_demo) and item["is_demo"]:
            continue
        if ot_norm and item["offer_type"].lower() != ot_norm:
            continue
        if cat_norm:
            cat_hay = {
                item["offer_type"].lower(),
                item["specialty"].lower(),
                *(str(t).lower() for t in item["tags"]),
                *(str(s).lower() for s in coach.specialties or []),
            }
            if cat_norm not in cat_hay:
                continue
        if lang_norm and lang_norm not in {str(lang).lower() for lang in coach.languages or []}:
            continue
        if mod_norm and mod_norm != item["modality"].lower() and mod_norm not in {
            str(s).lower() for s in coach.specialties or []
        }:
            continue
        if max_price_inr is not None and item["prices"] and (
            min(p["amount_paise"] for p in item["prices"]) > max_price_inr * 100
        ):
            continue
        if q_norm:
            searchable = " ".join(
                [offer.title, offer.summary, coach.display_name, item["specialty"], *item["tags"]]
            ).lower()
            if q_norm not in searchable:
                continue
        results.append(item)
    return results


def list_verified_coaches(
    db: Session,
    *,
    query: str | None = None,
    specialty: str | None = None,
    language: str | None = None,
    include_demo: bool = True,
) -> list[dict[str, Any]]:
    """List verified coaches for ethical marketplace discovery."""
    _ensure_marketplace_enabled(db)
    _maybe_seed_non_prod(db)
    is_prod = get_settings().environment.strip().lower() == "production"

    coaches = db.scalars(
        select(CoachProfile)
        .where(CoachProfile.verification_status == "verified")
        .order_by(desc(CoachProfile.avg_rating), desc(CoachProfile.review_count))
    ).all()
    q_norm = query.strip().lower() if query and query.strip() else None
    spec_norm = specialty.strip().lower() if specialty and specialty.strip() else None
    lang_norm = language.strip().lower() if language and language.strip() else None

    out: list[dict[str, Any]] = []
    for coach in coaches:
        summary = serialize_coach_summary(coach)
        if (is_prod or not include_demo) and summary["is_demo"]:
            continue
        if spec_norm and spec_norm not in {str(s).lower() for s in coach.specialties or []}:
            continue
        if lang_norm and lang_norm not in {str(lang).lower() for lang in coach.languages or []}:
            continue
        if q_norm and q_norm not in f"{coach.display_name} {coach.headline} {' '.join(coach.specialties or [])}".lower():
            continue
        active_offers = db.scalars(
            select(Offer.id).where(Offer.coach_id == coach.id, Offer.is_active.is_(True))
        ).all()
        summary["active_offers_count"] = len(active_offers)
        summary["demo_badge"] = "Demo Sample Coach" if summary["is_demo"] else None
        out.append(summary)
    return out


def get_coach_public_detail(db: Session, coach_id_or_slug: str) -> dict[str, Any]:
    """Return verified coach public storefront with seller disclosure, offers, and verified reviews."""
    _ensure_marketplace_enabled(db)
    coach = db.scalar(
        select(CoachProfile).where(
            or_(CoachProfile.id == coach_id_or_slug, CoachProfile.slug == coach_id_or_slug)
        )
    )
    if coach is None or coach.verification_status != "verified":
        raise VitalAppError(
            status_code=404,
            error_code="coach_not_found",
            title="Coach Not Found",
            detail="Verified coach profile not found.",
        )

    summary = serialize_coach_summary(coach)
    if get_settings().environment.strip().lower() == "production" and summary["is_demo"]:
        raise VitalAppError(
            status_code=404,
            error_code="coach_not_found",
            title="Coach Not Found",
            detail="Verified coach profile not found.",
        )

    creds = db.scalars(
        select(CoachCredential).where(
            CoachCredential.coach_id == coach.id, CoachCredential.verification_status == "verified"
        )
    ).all()
    offers = db.scalars(
        select(Offer)
        .where(Offer.coach_id == coach.id, Offer.is_active.is_(True), Offer.moderation_status == "approved")
        .order_by(Offer.created_at.asc())
    ).all()
    reviews = db.scalars(
        select(Review)
        .where(Review.coach_id == coach.id, Review.moderation_status == "published")
        .order_by(desc(Review.created_at))
        .limit(50)
    ).all()
    author_ids = {r.author_user_id for r in reviews}
    authors = (
        {p.user_id: p.display_name for p in db.scalars(select(UserProfile).where(UserProfile.user_id.in_(author_ids))).all()}
        if author_ids
        else {}
    )
    return {
        **summary,
        "bio": coach.bio,
        "demo_badge": "Demo Sample Coach" if summary["is_demo"] else None,
        "verified_credentials": [serialize_credential(c, include_private=False) for c in creds],
        "offers": [serialize_offer(db, o, coach) for o in offers],
        "reviews": [
            {
                "id": r.id,
                "rating": r.rating,
                "comment": r.comment,
                "author_display_name": authors.get(r.author_user_id, "Verified Client"),
                "is_verified_client": r.is_verified_client,
                "created_at": format_utc_iso(r.created_at),
            }
            for r in reviews
        ],
    }
