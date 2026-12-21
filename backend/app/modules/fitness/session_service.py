"""Workout session lifecycle state machine and personal record (PR) tracking."""

from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.catalog import seed_exercise_library
from app.modules.fitness.models import Exercise, PersonalRecord, WorkoutSession, WorkoutSet
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.fitness.schemas import WorkoutSessionUpdateRequest
from app.modules.gamification.service import award_t0_self_report_xp
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence


class WorkoutStatus(StrEnum):
    """Lifecycle states of a WorkoutSession."""

    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    RESCHEDULED = "rescheduled"
    SKIPPED = "skipped"
    CANCELLED = "cancelled"


_ALLOWED_TRANSITIONS: dict[WorkoutStatus, set[WorkoutStatus]] = {
    WorkoutStatus.SCHEDULED: {
        WorkoutStatus.SCHEDULED,
        WorkoutStatus.IN_PROGRESS,
        WorkoutStatus.COMPLETED,
        WorkoutStatus.RESCHEDULED,
        WorkoutStatus.SKIPPED,
        WorkoutStatus.CANCELLED,
    },
    WorkoutStatus.RESCHEDULED: {
        WorkoutStatus.RESCHEDULED,
        WorkoutStatus.IN_PROGRESS,
        WorkoutStatus.COMPLETED,
        WorkoutStatus.SKIPPED,
        WorkoutStatus.CANCELLED,
    },
    WorkoutStatus.IN_PROGRESS: {
        WorkoutStatus.IN_PROGRESS,
        WorkoutStatus.COMPLETED,
        WorkoutStatus.SKIPPED,
    },
    WorkoutStatus.COMPLETED: {WorkoutStatus.COMPLETED},
    WorkoutStatus.SKIPPED: {
        WorkoutStatus.SKIPPED,
        WorkoutStatus.IN_PROGRESS,
        WorkoutStatus.COMPLETED,
        WorkoutStatus.RESCHEDULED,
    },
    WorkoutStatus.CANCELLED: {WorkoutStatus.CANCELLED},
}

_WORKOUT_EVIDENCE_TYPES = {"gym", "home_workout", "calisthenics", "yoga", "running", "cycling"}


def _validate_workout_evidence(db: Session, *, user_id: str, evidence_id: str) -> ActivityEvidence:
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev:
        raise VitalAppError(
            status_code=404,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Referenced workout evidence was not found.",
        )
    if ev.user_id != user_id:
        raise VitalAppError(
            status_code=403,
            error_code="evidence_forbidden",
            title="Evidence Access Denied",
            detail="Workout evidence belongs to a different user.",
        )
    if ev.status != "evidence_accepted":
        raise VitalAppError(
            status_code=400,
            error_code="evidence_not_accepted",
            title="Evidence Not Accepted",
            detail="Workout evidence must be accepted before attaching.",
        )
    if ev.activity_type not in _WORKOUT_EVIDENCE_TYPES:
        raise VitalAppError(
            status_code=400,
            error_code="evidence_activity_mismatch",
            title="Activity Type Mismatch",
            detail=f"Evidence type '{ev.activity_type}' cannot verify a workout session.",
        )
    return ev


def update_workout_session(
    db: Session, user: User, session_id: str, payload: WorkoutSessionUpdateRequest
) -> dict[str, Any]:
    """Update workout session exercises, sets, PRs, and state machine transitions safely."""
    require_health_consent(db, user.id)
    session = db.get(WorkoutSession, session_id)
    if not session or session.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="workout_session_not_found",
            title="Workout Session Not Found",
            detail="Workout session not found.",
        )

    prev_status = WorkoutStatus(session.status)
    if payload.status is not None:
        next_status = WorkoutStatus(payload.status)
        if next_status not in _ALLOWED_TRANSITIONS[prev_status]:
            raise VitalAppError(
                status_code=409,
                error_code="invalid_session_transition",
                title="Invalid Session Transition",
                detail=(
                    f"Cannot transition workout session from '{prev_status.value}' "
                    f"to '{next_status.value}'."
                ),
            )

    if payload.evidence_id is not None:
        _validate_workout_evidence(db, user_id=user.id, evidence_id=payload.evidence_id)
        session.evidence_id = payload.evidence_id

    if payload.switch_to_home:
        seed_exercise_library(db)
        home_rows = db.scalars(select(Exercise).where(Exercise.category == "home").limit(4)).all()
        session.training_style = "home"
        if "(Home Adaptation)" not in session.title:
            session.title = f"{session.title} (Home Adaptation)"
        session.planned_exercises = [
            {
                "exercise_id": ex.id,
                "name": ex.name,
                "sets": ex.suggested_sets,
                "reps": ex.suggested_reps,
                "rest_seconds": ex.rest_seconds,
                "alternatives": ex.alternatives,
            }
            for ex in home_rows
        ]
        sync_today_schedule_item(
            db,
            user,
            activity_type="workout",
            new_status="adapted",
            title=f"Workout: {session.title}",
            details_patch={"workout_session_id": session.id, "home_adapted": True},
        )

    if payload.planned_exercises is not None:
        session.planned_exercises = payload.planned_exercises

    new_prs: list[dict[str, Any]] = []
    if payload.sets is not None:
        for s in payload.sets:
            db.add(
                WorkoutSet(
                    session_id=session.id,
                    exercise_id=s.exercise_id,
                    exercise_name=s.exercise_name,
                    set_number=s.set_number,
                    reps=s.reps,
                    weight_kg=s.weight_kg,
                    duration_seconds=s.duration_seconds,
                    completed=s.completed,
                )
            )
            if s.completed and s.weight_kg > 0:
                best = db.scalar(
                    select(PersonalRecord)
                    .where(
                        PersonalRecord.user_id == user.id,
                        PersonalRecord.exercise_name == s.exercise_name,
                        PersonalRecord.record_type == "weight_kg",
                    )
                    .order_by(desc(PersonalRecord.value))
                )
                if not best or s.weight_kg > best.value:
                    prev_val = best.value if best else None
                    db.add(
                        PersonalRecord(
                            user_id=user.id,
                            exercise_name=s.exercise_name,
                            record_type="weight_kg",
                            value=s.weight_kg,
                            previous_value=prev_val,
                        )
                    )
                    new_prs.append(
                        {
                            "exercise_name": s.exercise_name,
                            "value": s.weight_kg,
                            "previous_value": prev_val,
                        }
                    )

    xp_award: dict[str, Any] | None = None
    if payload.status is not None:
        target_status = WorkoutStatus(payload.status)
        match target_status:
            case WorkoutStatus.IN_PROGRESS:
                session.status = target_status.value
                if not session.started_at:
                    session.started_at = utcnow()
                    emit_event(
                        db,
                        event_type="WORKOUT_STARTED",
                        aggregate_type="workout_session",
                        aggregate_id=session.id,
                        payload={"user_id": user.id},
                    )
            case WorkoutStatus.COMPLETED:
                session.status = target_status.value
                if prev_status != WorkoutStatus.COMPLETED:
                    session.completed_at = utcnow()
                    emit_event(
                        db,
                        event_type="WORKOUT_COMPLETED",
                        aggregate_type="workout_session",
                        aggregate_id=session.id,
                        payload={"user_id": user.id, "new_prs": new_prs},
                    )
                    sync_today_schedule_item(
                        db,
                        user,
                        activity_type="workout",
                        new_status="done",
                        details_patch={"workout_session_id": session.id},
                    )
                    if session.evidence_id is None:
                        xp_award = award_t0_self_report_xp(
                            db,
                            user_id=user.id,
                            activity_code="complete_workout",
                            source_event_key=f"workout_t0:{session.id}",
                            commit=False,
                        )
            case (
                WorkoutStatus.SCHEDULED
                | WorkoutStatus.RESCHEDULED
                | WorkoutStatus.SKIPPED
                | WorkoutStatus.CANCELLED
            ):
                session.status = target_status.value
            case unreachable:
                assert_never(unreachable)

    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "plan_id": session.plan_id,
        "title": session.title,
        "training_style": session.training_style,
        "status": session.status,
        "planned_exercises": session.planned_exercises,
        "new_personal_records": new_prs,
        "started_at": format_utc_iso(session.started_at),
        "completed_at": format_utc_iso(session.completed_at),
        "xp_award": xp_award,
    }
