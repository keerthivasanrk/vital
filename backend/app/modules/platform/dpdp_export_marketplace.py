"""Phase 8 Coach Marketplace, ConsentGrant, Review, and Billing sections for DPDP export."""

from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.marketplace.models import (
    CoachCredential,
    CoachMessageMeta,
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Review,
)
from app.modules.platform.dpdp_export_billing import build_billing_and_ledger_export_sections


def build_marketplace_and_billing_export_sections(
    db: Session, user_id: str
) -> dict[str, Any]:
    """Serialize Phase 8 marketplace, consent grant, message metadata, review, and billing rows."""
    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user_id))
    coach_id = coach.id if coach else None
    credentials = db.scalars(
        select(CoachCredential).where(CoachCredential.user_id == user_id)
    ).all()
    enroll_filter = (
        or_(Enrollment.client_user_id == user_id, Enrollment.coach_id == coach_id)
        if coach_id
        else (Enrollment.client_user_id == user_id)
    )
    enrollments = db.scalars(select(Enrollment).where(enroll_filter)).all()
    grant_filter = (
        or_(ConsentGrant.client_user_id == user_id, ConsentGrant.coach_id == coach_id)
        if coach_id
        else (ConsentGrant.client_user_id == user_id)
    )
    consent_grants = db.scalars(select(ConsentGrant).where(grant_filter)).all()
    messages_meta = db.scalars(
        select(CoachMessageMeta).where(
            or_(
                CoachMessageMeta.sender_user_id == user_id,
                CoachMessageMeta.recipient_user_id == user_id,
            )
        )
    ).all()
    reviews = db.scalars(select(Review).where(Review.author_user_id == user_id)).all()

    return {
        "coach_profile": (
            {
                "id": coach.id, "slug": coach.slug, "display_name": coach.display_name,
                "legal_name": coach.legal_name, "verification_status": coach.verification_status,
                "country": coach.country, "pan_verified": coach.pan_verified,
                "avg_rating": coach.avg_rating, "review_count": coach.review_count,
            }
            if coach
            else None
        ),
        "coach_credentials": [
            {
                "id": c.id, "credential_type": c.credential_type, "title": c.title,
                "issuer": c.issuer, "verification_status": c.verification_status,
                "created_at": format_utc_iso(c.created_at),
            }
            for c in credentials
        ],
        "enrollments": [
            {
                "id": en.id, "coach_id": en.coach_id, "offer_id": en.offer_id,
                "status": en.status, "gross_amount_paise": en.gross_amount_paise,
                "currency": en.currency,
                "intake_answers_json": en.intake_answers_json if en.client_user_id == user_id else {},
                "created_at": format_utc_iso(en.created_at),
            }
            for en in enrollments
        ],
        "consent_grants": [
            {
                "id": cg.id, "coach_id": cg.coach_id, "enrollment_id": cg.enrollment_id,
                "allowed_scopes_json": cg.allowed_scopes_json,
                "include_body_metrics": cg.include_body_metrics, "status": cg.status,
                "granted_at": format_utc_iso(cg.granted_at),
                "expires_at": format_utc_iso(cg.expires_at),
                "revoked_at": format_utc_iso(cg.revoked_at),
            }
            for cg in consent_grants
        ],
        "coach_messages_meta": [
            {
                "id": mm.id, "enrollment_id": mm.enrollment_id, "message_kind": mm.message_kind,
                "ai_drafted": mm.ai_drafted, "ai_attribution_label": mm.ai_attribution_label,
                "coach_edited": mm.coach_edited, "created_at": format_utc_iso(mm.created_at),
            }
            for mm in messages_meta
        ],
        "reviews": [
            {
                "id": rv.id, "coach_id": rv.coach_id, "enrollment_id": rv.enrollment_id,
                "rating": rv.rating, "comment": rv.comment,
                "is_verified_client": rv.is_verified_client,
                "created_at": format_utc_iso(rv.created_at),
            }
            for rv in reviews
        ],
        **build_billing_and_ledger_export_sections(db, user_id, coach_id),
    }
