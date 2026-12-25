"""Workout session lifecycle state machine, detail prefill, weekly schedule, and PR tracking."""

from datetime import timedelta
from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.models import WorkoutPlan, WorkoutSession, WorkoutSet
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.fitness.progression_engine import evaluate_double_progression
from app.modules.fitness.schemas import WorkoutSessionUpdateRequest
from app.modules.fitness.session_helpers import (
    apply_home_adaptation,
    evaluate_and_record_set_prs,
    get_previous_sets_by_exercise,
    serialize_workout_session_summary,
    serialize_workout_set,
    validate_workout_evidence,
)
from app.modules.gamification.service import award_t0_self_report_xp
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile


class WorkoutStatus(StrEnum):
    """Lifecycle states of a WorkoutSession."""

    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    RESCHEDULED = "rescheduled"
    SKIPPED = "skipped"
    CANCELLED = "cancelled"


_ALLOWED_TRANSITIONS: dict[WorkoutStatus, set[WorkoutStatus]] = {
    WorkoutStatus.SCHEDULED: {WorkoutStatus.SCHEDULED, WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.RESCHEDULED, WorkoutStatus.SKIPPED, WorkoutStatus.CANCELLED},
    WorkoutStatus.RESCHEDULED: {WorkoutStatus.RESCHEDULED, WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.SKIPPED, WorkoutStatus.CANCELLED},
    WorkoutStatus.IN_PROGRESS: {WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.SKIPPED},
    WorkoutStatus.COMPLETED: {WorkoutStatus.COMPLETED},
    WorkoutStatus.SKIPPED: {WorkoutStatus.SKIPPED, WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.RESCHEDULED},
    WorkoutStatus.CANCELLED: {WorkoutStatus.CANCELLED},
}


def get_workout_session_detail(db: Session, user: User, session_id: str) -> dict[str, Any]:
    """Return one WorkoutSession with logged sets, prefill history, and 2-for-2 recommendations."""
    session = db.get(WorkoutSession, session_id)
    if not session or session.user_id != user.id:
        raise VitalAppError(status_code=404, error_code="workout_session_not_found", title="Workout Session Not Found", detail="Workout session not found.")
    logged_sets = list(db.scalars(select(WorkoutSet).where(WorkoutSet.session_id == session.id).order_by(WorkoutSet.set_number.asc(), WorkoutSet.id.asc())).all())
    planned = list(session.planned_exercises or [])
    return {
        **serialize_workout_session_summary(session),
        "evidence_id": session.evidence_id,
        "sets": [serialize_workout_set(s) for s in logged_sets],
        "previous_sets_by_exercise": get_previous_sets_by_exercise(db, user_id=user.id, exclude_session_id=session.id, planned_exercises=planned),
        "progression_recommendations": evaluate_double_progression(db, user.id, planned),
    }


def list_weekly_sessions(db: Session, user: User) -> dict[str, Any]:
    """List current/upcoming week's WorkoutSessions ordered by scheduled_date."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    active_plan = db.scalar(select(WorkoutPlan).where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True)).order_by(desc(WorkoutPlan.created_at)))
    stmt = select(WorkoutSession).where(
        WorkoutSession.user_id == user.id,
        WorkoutSession.scheduled_date >= local_today,
        WorkoutSession.scheduled_date <= local_today + timedelta(days=14),
        WorkoutSession.status != WorkoutStatus.CANCELLED.value,
    )
    if active_plan is not None:
        stmt = stmt.where((WorkoutSession.plan_id == active_plan.id) | (WorkoutSession.plan_id.is_(None)))
    rows = list(db.scalars(stmt.order_by(WorkoutSession.scheduled_date.asc(), WorkoutSession.id.asc())).all())
    return {
        "week_start": str(local_today),
        "active_plan_id": active_plan.id if active_plan else None,
        "sessions": [serialize_workout_session_summary(s) for s in rows],
    }


def update_workout_session(
    db: Session, user: User, session_id: str, payload: WorkoutSessionUpdateRequest
) -> dict[str, Any]:
    """Update workout session exercises, sets, multi-type PRs, and state transitions safely."""
    require_health_consent(db, user.id)
    session = db.get(WorkoutSession, session_id)
    if not session or session.user_id != user.id:
        raise VitalAppError(status_code=404, error_code="workout_session_not_found", title="Workout Session Not Found", detail="Workout session not found.")

    prev_status = WorkoutStatus(session.status)
    if payload.status is not None:
        next_status = WorkoutStatus(payload.status)
        if next_status not in _ALLOWED_TRANSITIONS[prev_status]:
            raise VitalAppError(
                status_code=409, error_code="invalid_session_transition", title="Invalid Session Transition",
                detail=f"Cannot transition workout session from '{prev_status.value}' to '{next_status.value}'.",
            )

    if payload.evidence_id is not None:
        validate_workout_evidence(db, user_id=user.id, evidence_id=payload.evidence_id)
        session.evidence_id = payload.evidence_id
    if payload.switch_to_home:
        apply_home_adaptation(db, user, session)
    if payload.planned_exercises is not None:
        session.planned_exercises = payload.planned_exercises
    if payload.session_notes is not None:
        session.session_notes = payload.session_notes
    if payload.perceived_rpe is not None:
        session.perceived_rpe = payload.perceived_rpe

    new_prs: list[dict[str, Any]] = []
    new_weight_prs: list[dict[str, Any]] = []
    if payload.sets is not None:
        for s in payload.sets:
            wset = WorkoutSet(
                session_id=session.id, exercise_id=s.exercise_id, exercise_name=s.exercise_name,
                set_number=s.set_number, reps=s.reps, weight_kg=s.weight_kg,
                duration_seconds=s.duration_seconds, completed=s.completed, rpe=s.rpe, rir=s.rir,
            )
            db.add(wset)
            db.flush()
            prs_all, prs_weight = evaluate_and_record_set_prs(db, user_id=user.id, wset=wset)
            new_prs.extend(prs_all)
            new_weight_prs.extend(prs_weight)

    xp_award: dict[str, Any] | None = None
    if payload.status is not None:
        target_status = WorkoutStatus(payload.status)
        match target_status:
            case WorkoutStatus.IN_PROGRESS:
                session.status = target_status.value
                if not session.started_at:
                    session.started_at = utcnow()
                    emit_event(db, event_type="WORKOUT_STARTED", aggregate_type="workout_session", aggregate_id=session.id, payload={"user_id": user.id})
            case WorkoutStatus.COMPLETED:
                session.status = target_status.value
                if prev_status != WorkoutStatus.COMPLETED:
                    session.completed_at = utcnow()
                    emit_event(db, event_type="WORKOUT_COMPLETED", aggregate_type="workout_session", aggregate_id=session.id, payload={"user_id": user.id, "new_prs": new_prs})
                    sync_today_schedule_item(db, user, activity_type="workout", new_status="done", details_patch={"workout_session_id": session.id})
                    if session.evidence_id is None:
                        xp_award = award_t0_self_report_xp(db, user_id=user.id, activity_code="complete_workout", source_event_key=f"workout_t0:{session.id}", commit=False)
            case WorkoutStatus.SCHEDULED | WorkoutStatus.RESCHEDULED | WorkoutStatus.SKIPPED | WorkoutStatus.CANCELLED:
                session.status = target_status.value
            case unreachable:
                assert_never(unreachable)

    db.commit()
    db.refresh(session)
    saved_sets = list(db.scalars(select(WorkoutSet).where(WorkoutSet.session_id == session.id).order_by(WorkoutSet.set_number.asc(), WorkoutSet.id.asc())).all())
    return {
        **serialize_workout_session_summary(session),
        "sets": [serialize_workout_set(s) for s in saved_sets],
        "new_personal_records": new_weight_prs,
        "new_prs": new_prs,
        "xp_award": xp_award,
    }
