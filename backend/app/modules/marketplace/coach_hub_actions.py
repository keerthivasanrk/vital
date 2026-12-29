"""Coach Hub program push, inbox linkage, and AI-attribution metadata actions."""

from __future__ import annotations

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.modules.coach.safety_output import audit_assistant_output, strip_prompt_injection
from app.modules.fitness.models import WorkoutPlan
from app.modules.marketplace.models import CoachMessageMeta, CoachProfile, Enrollment
from app.modules.marketplace.schemas import CoachMessageMetaRequest
from app.modules.social.models import InboxConversation, InboxMessage, InboxParticipant

VITA_ASSIST_ATTRIBUTION: Final[str] = (
    "Drafted with VITA Coach Assist · Coach review required before sending"
)


def ensure_coach_hub_enabled(db: Session) -> None:
    """Enforce coach_hub runtime feature flag."""
    if not is_enabled(db, "coach_hub", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="coach_hub_disabled",
            title="Coach Hub Disabled",
            detail="Coach Hub is currently disabled.",
        )


def _find_or_create_inbox_conversation(
    db: Session, *, coach_user_id: str, client_user_id: str
) -> InboxConversation:
    coach_convs = db.scalars(
        select(InboxParticipant.conversation_id).where(InboxParticipant.user_id == coach_user_id)
    ).all()
    for cid in coach_convs:
        conv = db.get(InboxConversation, cid)
        if conv and not conv.is_group:
            parts = db.scalars(
                select(InboxParticipant).where(InboxParticipant.conversation_id == cid)
            ).all()
            if {p.user_id for p in parts} == {coach_user_id, client_user_id}:
                return conv
    conv = InboxConversation(title=None, is_group=False, created_by_user_id=coach_user_id)
    db.add(conv)
    db.flush()
    db.add(InboxParticipant(conversation_id=conv.id, user_id=coach_user_id, status="accepted"))
    db.add(InboxParticipant(conversation_id=conv.id, user_id=client_user_id, status="accepted"))
    db.flush()
    return conv


def push_program_and_record_meta(
    db: Session,
    coach: CoachProfile,
    enrollment_id: str,
    *,
    title: str,
    plan_kind: str = "workout",
    plan_payload: dict[str, Any] | None = None,
    note: str = "",
    is_ai_assisted: bool = False,
) -> dict[str, Any]:
    """Push a coach-authored program proposal to an enrolled client and record CoachMessageMeta + event."""
    ensure_coach_hub_enabled(db)
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.coach_id != coach.id:
        raise VitalAppError(
            status_code=404, error_code="enrollment_not_found", title="Enrollment Not Found", detail="Enrollment not found for this coach."
        )
    if enrollment.status not in {"active", "completed"} or not enrollment.client_user_id:
        raise VitalAppError(
            status_code=403, error_code="enrollment_not_active", title="Enrollment Not Active", detail="Client enrollment is not active."
        )

    clean_title = strip_prompt_injection(title).strip() or "Coach Wellness Program"
    raw_note = strip_prompt_injection(note).strip()
    audit_res = audit_assistant_output(f"{clean_title}. {raw_note}".strip())
    attribution = VITA_ASSIST_ATTRIBUTION if is_ai_assisted else None
    payload_copy = dict(plan_payload or {})

    conv = _find_or_create_inbox_conversation(
        db, coach_user_id=coach.user_id, client_user_id=enrollment.client_user_id
    )
    msg_content = f"{clean_title}: {audit_res.reply_text}".strip(": ")
    if attribution:
        msg_content = f"{msg_content}\n[{attribution}]"
    inbox_msg = InboxMessage(
        conversation_id=conv.id,
        sender_user_id=coach.user_id,
        message_type="program_push",
        content=msg_content,
        attachment={"plan_kind": plan_kind, "title": clean_title, "plan_payload": payload_copy, "is_ai_assisted": is_ai_assisted},
    )
    conv.updated_at = utcnow()
    db.add(inbox_msg)
    db.flush()

    proposed_plan_id: str | None = None
    if plan_kind == "workout" and isinstance(payload_copy.get("days"), list) and payload_copy["days"]:
        wp = WorkoutPlan(
            user_id=enrollment.client_user_id,
            title=f"[Coach] {clean_title}"[:160],
            primary_objective=str(payload_copy.get("primary_objective", "general_fitness"))[:64],
            training_style=str(payload_copy.get("training_style", "hybrid"))[:48],
            weekly_days=min(7, max(1, len(payload_copy["days"]))),
            session_minutes=int(payload_copy.get("session_minutes", 45)),
            plan_structure=list(payload_copy["days"]),
            is_active=False,
        )
        db.add(wp)
        db.flush()
        proposed_plan_id = wp.id

    meta = CoachMessageMeta(
        enrollment_id=enrollment.id,
        sender_user_id=coach.user_id,
        recipient_user_id=enrollment.client_user_id,
        inbox_message_id=inbox_msg.id,
        message_kind="program_push",
        ai_drafted=is_ai_assisted,
        ai_attribution_label=attribution,
        coach_edited=True,
        safety_filtered=audit_res.rewritten,
        metadata_json={"title": clean_title, "plan_kind": plan_kind, "plan_payload": payload_copy, "proposed_workout_plan_id": proposed_plan_id, "is_ai_assisted": is_ai_assisted},
    )
    db.add(meta)
    db.flush()
    emit_event(
        db,
        event_type="COACH_PROGRAM_PUSHED",
        aggregate_type="enrollment",
        aggregate_id=enrollment.id,
        payload={"coach_id": coach.id, "client_user_id": enrollment.client_user_id, "title": clean_title, "plan_kind": plan_kind, "meta_id": meta.id, "is_ai_assisted": is_ai_assisted},
    )
    record_audit(
        db,
        actor_user_id=coach.user_id,
        action="COACH_PROGRAM_PUSHED",
        target_type="coach_message_meta",
        target_id=meta.id,
        details={"enrollment_id": enrollment.id, "plan_kind": plan_kind, "is_ai_assisted": is_ai_assisted},
    )
    db.commit()
    db.refresh(meta)
    return {
        "meta_id": meta.id,
        "meta_kind": meta.message_kind,
        "enrollment_id": enrollment.id,
        "inbox_message_id": inbox_msg.id,
        "proposed_workout_plan_id": proposed_plan_id,
        "title": clean_title,
        "plan_kind": plan_kind,
        "plan_payload": payload_copy,
        "client_summary": audit_res.reply_text,
        "is_ai_assisted": is_ai_assisted,
        "ai_drafted": is_ai_assisted,
        "ai_attribution_label": attribution,
        "safety_filtered": audit_res.rewritten,
        "outbox_event_type": "COACH_PROGRAM_PUSHED",
        "created_at": format_utc_iso(meta.created_at),
    }


def record_coach_message_meta(
    db: Session, coach: CoachProfile, enrollment_id: str, payload: CoachMessageMetaRequest
) -> dict[str, Any]:
    """Record explicit AI attribution and safety-filter metadata for a Coach Hub message."""
    ensure_coach_hub_enabled(db)
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.coach_id != coach.id or not enrollment.client_user_id:
        raise VitalAppError(
            status_code=404, error_code="enrollment_not_found", title="Enrollment Not Found", detail="Enrollment not found for this coach."
        )
    audit_res = audit_assistant_output(strip_prompt_injection(payload.content))
    attribution = VITA_ASSIST_ATTRIBUTION if payload.is_ai_assisted else None
    meta = CoachMessageMeta(
        enrollment_id=enrollment.id,
        sender_user_id=coach.user_id,
        recipient_user_id=enrollment.client_user_id,
        inbox_message_id=payload.inbox_message_id,
        message_kind=payload.message_kind,
        ai_drafted=payload.is_ai_assisted,
        ai_attribution_label=attribution,
        coach_edited=payload.coach_edited,
        safety_filtered=audit_res.rewritten,
        metadata_json={**payload.metadata, "filtered_preview": audit_res.reply_text[:200]},
    )
    db.add(meta)
    db.commit()
    db.refresh(meta)
    return {
        "id": meta.id,
        "enrollment_id": meta.enrollment_id,
        "message_kind": meta.message_kind,
        "is_ai_assisted": meta.ai_drafted,
        "ai_drafted": meta.ai_drafted,
        "ai_attribution_label": meta.ai_attribution_label,
        "coach_edited": meta.coach_edited,
        "safety_filtered": meta.safety_filtered,
        "created_at": format_utc_iso(meta.created_at),
    }
