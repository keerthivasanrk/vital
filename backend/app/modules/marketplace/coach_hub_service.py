"""Consent-gated Coach Hub service: client roster, adherence summaries, and VITA Coach Assist."""

from __future__ import annotations

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.marketplace.coach_hub_actions import (
    VITA_ASSIST_ATTRIBUTION,
    ensure_coach_hub_enabled,
    push_program_and_record_meta,
    record_coach_message_meta,
)
from app.modules.marketplace.coach_hub_readers import (
    build_consented_sections,
    synthesize_vita_assist_draft,
)
from app.modules.marketplace.consent_grant_service import (
    ALLOWED_CONSENT_SCOPES,
    get_active_consent_grant,
    is_grant_active,
)
from app.modules.marketplace.models import (
    CoachMessageMeta,
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
)

__all__ = [
    "VITA_ASSIST_ATTRIBUTION",
    "generate_vita_coach_assist_draft",
    "get_client_adherence_summary",
    "list_coach_clients",
    "push_program_and_record_meta",
    "record_coach_message_meta",
]


def list_coach_clients(db: Session, coach: CoachProfile) -> dict[str, Any]:
    """List enrolled clients with active ConsentGrant scopes (never exposes ungranted health data)."""
    ensure_coach_hub_enabled(db)
    enrollments = db.scalars(
        select(Enrollment)
        .where(Enrollment.coach_id == coach.id, Enrollment.status.in_(("active", "completed")))
        .order_by(desc(Enrollment.created_at))
    ).all()
    items: list[dict[str, Any]] = []
    for enr in enrollments:
        if not enr.client_user_id:
            continue
        profile = db.scalar(select(UserProfile).where(UserProfile.user_id == enr.client_user_id))
        offer = db.get(Offer, enr.offer_id) if enr.offer_id else None
        grant = db.scalar(select(ConsentGrant).where(ConsentGrant.enrollment_id == enr.id))
        active = is_grant_active(grant)
        scopes = (
            [s for s in (grant.allowed_scopes_json or []) if s in ALLOWED_CONSENT_SCOPES]
            if active and grant is not None
            else []
        )
        items.append(
            {
                "enrollment_id": enr.id,
                "client_user_id": enr.client_user_id,
                "client_display_name": profile.display_name if profile else "VITAL Member",
                "offer_id": enr.offer_id,
                "offer_title": offer.title if offer else None,
                "enrollment_status": enr.status,
                "consent_granted": active,
                "granted_scopes": scopes,
                "consent_status": grant.status if grant else "none",
                "consent_expires_at": format_utc_iso(grant.expires_at) if grant else None,
                "starts_at": format_utc_iso(enr.starts_at),
                "ends_at": format_utc_iso(enr.ends_at),
            }
        )
    return {"coach_id": coach.id, "clients": items}


def get_client_adherence_summary(
    db: Session, coach: CoachProfile, enrollment_id: str
) -> dict[str, Any]:
    """Return ONLY sections covered by client's active ConsentGrant, else raise 403."""
    ensure_coach_hub_enabled(db)
    enrollment, grant = get_active_consent_grant(db, coach_id=coach.id, enrollment_id=enrollment_id)
    client_user = db.get(User, enrollment.client_user_id) if enrollment.client_user_id else None
    if client_user is None:
        raise VitalAppError(
            status_code=404, error_code="client_not_found", title="Client Not Found", detail="Client account unavailable."
        )

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == client_user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == client_user.id))
    granted_scopes = [s for s in (grant.allowed_scopes_json or []) if s in ALLOWED_CONSENT_SCOPES]
    sections = build_consented_sections(
        db,
        client_user.id,
        granted_scopes=granted_scopes,
        include_body_metrics=bool(grant.include_body_metrics),
        profile=profile,
        settings=settings,
    )
    return {
        "enrollment_id": enrollment.id,
        "client_user_id": client_user.id,
        "client_display_name": profile.display_name if profile else "VITAL Member",
        "granted_scopes": granted_scopes,
        "include_body_metrics": bool(grant.include_body_metrics),
        "no_numbers_mode": bool(settings and settings.no_numbers_mode),
        "sections": sections,
        **sections,
        "non_diagnostic_notice": "Wellness coaching overview only; not medical diagnosis or treatment.",
    }


def generate_vita_coach_assist_draft(
    db: Session,
    coach: CoachProfile,
    enrollment_id: str,
    *,
    focus_area: str = "overall",
    coach_prompt: str | None = None,
) -> dict[str, Any]:
    """Generate deterministic VITA Coach Assist check-in draft strictly over consented scopes."""
    ensure_coach_hub_enabled(db)
    summary = get_client_adherence_summary(db, coach, enrollment_id)
    draft_text, adjustments = synthesize_vita_assist_draft(
        client_name=str(summary["client_display_name"]),
        granted_scopes=list(summary["granted_scopes"]),
        sections=dict(summary["sections"]),
        no_numbers_mode=bool(summary["no_numbers_mode"]),
        focus_area=focus_area,
        coach_prompt=coach_prompt,
    )
    meta = CoachMessageMeta(
        enrollment_id=enrollment_id,
        sender_user_id=coach.user_id,
        recipient_user_id=str(summary["client_user_id"]),
        message_kind="vita_assist_draft",
        ai_drafted=True,
        ai_attribution_label=VITA_ASSIST_ATTRIBUTION,
        coach_edited=False,
        safety_filtered=False,
        metadata_json={
            "focus_area": focus_area,
            "granted_scopes": summary["granted_scopes"],
            "draft_summary": draft_text,
            "suggested_adjustments": adjustments,
        },
    )
    db.add(meta)
    db.commit()
    db.refresh(meta)
    return {
        "draft_id": meta.id,
        "enrollment_id": enrollment_id,
        "granted_scopes": summary["granted_scopes"],
        "draft_summary": draft_text,
        "suggested_adjustments": adjustments,
        "is_ai_assisted": True,
        "ai_drafted": True,
        "disclosure": VITA_ASSIST_ATTRIBUTION,
        "ai_attribution_label": VITA_ASSIST_ATTRIBUTION,
        "requires_coach_review": True,
    }
