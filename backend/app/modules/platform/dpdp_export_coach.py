"""Coach, VITA v2, and user preference sections for DPDP portable data export."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
    VitaActionPreview,
    VitaSafetyEscalation,
)
from app.modules.identity.models import UserPreference


def build_coach_and_preferences_export_sections(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize UserPreference, Coach, and VITA v2 records for DPDP export."""
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    sessions = db.scalars(select(CoachSession).where(CoachSession.user_id == user_id)).all()
    messages = db.scalars(select(CoachMessage).where(CoachMessage.user_id == user_id)).all()
    memories = db.scalars(select(CoachMemory).where(CoachMemory.user_id == user_id)).all()
    recs = db.scalars(select(Recommendation).where(Recommendation.user_id == user_id)).all()
    outcomes = db.scalars(
        select(RecommendationOutcome).where(RecommendationOutcome.user_id == user_id)
    ).all()
    previews = db.scalars(
        select(VitaActionPreview).where(VitaActionPreview.user_id == user_id)
    ).all()
    escalations = db.scalars(
        select(VitaSafetyEscalation).where(VitaSafetyEscalation.user_id == user_id)
    ).all()

    return {
        "user_preferences": (
            {
                "dietary_pattern": prefs.dietary_pattern,
                "dietary_restrictions": prefs.dietary_restrictions,
                "modalities": prefs.modalities,
                "notification_tone": prefs.notification_tone,
                "daily_reminder_cap": prefs.daily_reminder_cap,
                "quiet_hours_start": prefs.quiet_hours_start,
                "quiet_hours_end": prefs.quiet_hours_end,
                "vita_tone": prefs.vita_tone,
                "vita_language": prefs.vita_language,
                "muted_insight_categories": prefs.muted_insight_categories,
                "updated_at": format_utc_iso(prefs.updated_at),
            }
            if prefs
            else None
        ),
        "coach_sessions": [
            {
                "id": s.id,
                "title": s.title,
                "locale": s.locale,
                "tone": s.tone,
                "created_at": format_utc_iso(s.created_at),
                "updated_at": format_utc_iso(s.updated_at),
            }
            for s in sessions
        ],
        "coach_memories": [
            {
                "id": cm.id,
                "memory_key": cm.memory_key,
                "memory_value": cm.memory_value,
                "source": cm.source,
                "created_at": format_utc_iso(cm.created_at),
            }
            for cm in memories
        ],
        "coach_messages": [
            {
                "id": msg.id,
                "session_id": msg.session_id,
                "role": msg.role,
                "content": msg.content,
                "grounded_context": msg.grounded_context,
                "rich_cards": msg.rich_cards,
                "citations": msg.citations,
                "tool_traces": msg.tool_traces,
                "safety_flags": msg.safety_flags,
                "created_at": format_utc_iso(msg.created_at),
            }
            for msg in messages
        ],
        "recommendations": [
            {
                "id": r.id,
                "category": r.category,
                "title": r.title,
                "message": r.message,
                "suggested_action": r.suggested_action,
                "status": r.status,
                "created_at": format_utc_iso(r.created_at),
            }
            for r in recs
        ],
        "recommendation_outcomes": [
            {
                "id": ro.id,
                "recommendation_id": ro.recommendation_id,
                "outcome": ro.outcome,
                "feedback_note": ro.feedback_note,
                "recorded_at": format_utc_iso(ro.recorded_at),
            }
            for ro in outcomes
        ],
        "vita_action_previews": [
            {
                "id": ap.id,
                "session_id": ap.session_id,
                "action_type": ap.action_type,
                "title": ap.title,
                "summary": ap.summary,
                "payload_json": ap.payload_json,
                "rollback_payload_json": ap.rollback_payload_json,
                "status": ap.status,
                "idempotency_key": ap.idempotency_key,
                "created_at": format_utc_iso(ap.created_at),
                "committed_at": format_utc_iso(ap.committed_at),
                "undone_at": format_utc_iso(ap.undone_at),
            }
            for ap in previews
        ],
        "vita_safety_escalations": [
            {
                "id": se.id,
                "category": se.category,
                "severity": se.severity,
                "trigger_code": se.trigger_code,
                "redacted_excerpt": se.redacted_excerpt,
                "conservative_activated": se.conservative_activated,
                "helpline_shown": se.helpline_shown,
                "created_at": format_utc_iso(se.created_at),
            }
            for se in escalations
        ],
    }
