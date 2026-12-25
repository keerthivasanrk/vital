"""Workout session serialization, validation, prefill lookup, and multi-type PR upserts."""

from typing import Any, Final

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.fitness.catalog import seed_exercise_library
from app.modules.fitness.models import Exercise, PersonalRecord, WorkoutSession, WorkoutSet
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence

WORKOUT_EVIDENCE_TYPES: Final[frozenset[str]] = frozenset(
    {"gym", "home_workout", "calisthenics", "yoga", "running", "cycling"}
)


def validate_workout_evidence(db: Session, *, user_id: str, evidence_id: str) -> ActivityEvidence:
    """Validate ownership, acceptance, and activity type compatibility for workout evidence."""
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev:
        raise VitalAppError(status_code=404, error_code="evidence_not_found", title="Evidence Not Found", detail="Referenced workout evidence was not found.")
    if ev.user_id != user_id:
        raise VitalAppError(status_code=403, error_code="evidence_forbidden", title="Evidence Access Denied", detail="Workout evidence belongs to a different user.")
    if ev.status != "evidence_accepted":
        raise VitalAppError(status_code=400, error_code="evidence_not_accepted", title="Evidence Not Accepted", detail="Workout evidence must be accepted before attaching.")
    if ev.activity_type not in WORKOUT_EVIDENCE_TYPES:
        raise VitalAppError(
            status_code=400,
            error_code="evidence_activity_mismatch",
            title="Activity Type Mismatch",
            detail=f"Evidence type '{ev.activity_type}' cannot verify a workout session.",
        )
    return ev


def apply_home_adaptation(db: Session, user: User, session: WorkoutSession) -> None:
    """Convert a WorkoutSession to bodyweight/home exercises and sync Today's planner."""
    seed_exercise_library(db)
    home_rows = db.scalars(select(Exercise).where(Exercise.category == "home").limit(4)).all()
    session.training_style = "home"
    if "(Home Adaptation)" not in session.title:
        session.title = f"{session.title} (Home Adaptation)"
    session.planned_exercises = [
        {"exercise_id": ex.id, "name": ex.name, "sets": ex.suggested_sets, "reps": ex.suggested_reps, "rest_seconds": ex.rest_seconds, "alternatives": ex.alternatives}
        for ex in home_rows
    ]
    sync_today_schedule_item(
        db, user, activity_type="workout", new_status="adapted",
        title=f"Workout: {session.title}", details_patch={"workout_session_id": session.id, "home_adapted": True},
    )


def serialize_workout_set(wset: WorkoutSet) -> dict[str, Any]:
    """Serialize a WorkoutSet ORM row."""
    return {
        "id": wset.id, "exercise_id": wset.exercise_id, "exercise_name": wset.exercise_name,
        "set_number": wset.set_number, "reps": wset.reps, "weight_kg": wset.weight_kg,
        "duration_seconds": wset.duration_seconds, "completed": wset.completed,
        "rpe": wset.rpe, "rir": wset.rir, "is_pr": wset.is_pr,
    }


def serialize_workout_session_summary(session: WorkoutSession) -> dict[str, Any]:
    """Serialize core WorkoutSession fields for weekly/today list responses."""
    return {
        "id": session.id, "plan_id": session.plan_id, "scheduled_date": str(session.scheduled_date),
        "title": session.title, "training_style": session.training_style, "status": session.status,
        "is_deload": session.is_deload, "readiness_adjusted": session.readiness_adjusted,
        "session_notes": session.session_notes, "perceived_rpe": session.perceived_rpe,
        "planned_exercises": session.planned_exercises,
        "started_at": format_utc_iso(session.started_at), "completed_at": format_utc_iso(session.completed_at),
    }


def upsert_personal_record(
    db: Session, *, user_id: str, exercise_name: str, record_type: str, value: float, lower_is_better: bool = False
) -> dict[str, Any] | None:
    """Upsert a PersonalRecord row if `value` beats the user's current best for `record_type`."""
    order_col = PersonalRecord.value.asc() if lower_is_better else desc(PersonalRecord.value)
    best = db.scalar(
        select(PersonalRecord)
        .where(PersonalRecord.user_id == user_id, PersonalRecord.exercise_name == exercise_name, PersonalRecord.record_type == record_type)
        .order_by(order_col)
    )
    if not ((best is None) or (value < best.value if lower_is_better else value > best.value)):
        return None

    prev_val = best.value if best is not None else None
    if best is not None:
        best.previous_value, best.value, best.achieved_at = prev_val, value, utcnow()
    else:
        db.add(PersonalRecord(user_id=user_id, exercise_name=exercise_name, record_type=record_type, value=value, previous_value=None))
    db.flush()
    return {"exercise_name": exercise_name, "record_type": record_type, "value": value, "previous_value": prev_val}


def evaluate_and_record_set_prs(
    db: Session, *, user_id: str, wset: WorkoutSet
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Evaluate weight_kg, Epley estimated_1rm_kg, max_reps, and hold_seconds PRs for one set."""
    if not wset.completed:
        return [], []
    candidates: list[tuple[str, float]] = []
    if wset.weight_kg > 0:
        candidates.append(("weight_kg", round(float(wset.weight_kg), 2)))
        if 1 <= wset.reps <= 20:
            candidates.append(("estimated_1rm_kg", round(wset.weight_kg * (1 + wset.reps / 30.0), 1)))
    elif wset.reps > 0:
        candidates.append(("max_reps", float(wset.reps)))
    elif wset.duration_seconds > 0:
        candidates.append(("hold_seconds", float(wset.duration_seconds)))

    all_prs: list[dict[str, Any]] = []
    weight_prs: list[dict[str, Any]] = []
    for rtype, val in candidates:
        pr = upsert_personal_record(db, user_id=user_id, exercise_name=wset.exercise_name, record_type=rtype, value=val)
        if pr is not None:
            wset.is_pr = True
            all_prs.append(pr)
            if rtype == "weight_kg":
                weight_prs.append({"exercise_name": pr["exercise_name"], "value": pr["value"], "previous_value": pr["previous_value"]})
    return all_prs, weight_prs


def get_previous_sets_by_exercise(
    db: Session, *, user_id: str, exclude_session_id: str, planned_exercises: list[dict[str, Any]]
) -> dict[str, list[dict[str, Any]]]:
    """Fetch most recent prior completed sets per planned exercise for 1-tap Player prefill."""
    if not planned_exercises:
        return {}
    rows = list(
        db.execute(
            select(WorkoutSet, WorkoutSession)
            .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
            .where(WorkoutSession.user_id == user_id, WorkoutSession.id != exclude_session_id, WorkoutSession.status == "completed", WorkoutSet.completed.is_(True))
            .order_by(WorkoutSession.completed_at.desc(), WorkoutSession.scheduled_date.desc(), WorkoutSession.id.desc(), WorkoutSet.set_number.asc())
        ).all()
    )
    prefill: dict[str, list[dict[str, Any]]] = {}
    for entry in planned_exercises:
        ex_name = str(entry.get("name", "")).strip()
        if not ex_name or ex_name in prefill:
            continue
        ex_id, ex_norm = entry.get("exercise_id"), ex_name.lower()
        target_sid: str | None = None
        matched: list[dict[str, Any]] = []
        for wset, sess in rows:
            if not (bool(isinstance(ex_id, str) and wset.exercise_id == ex_id) or wset.exercise_name.strip().lower() == ex_norm):
                continue
            if target_sid is None:
                target_sid = sess.id
            elif sess.id != target_sid:
                break
            matched.append({"set_number": wset.set_number, "reps": wset.reps, "weight_kg": wset.weight_kg, "duration_seconds": wset.duration_seconds, "rpe": wset.rpe, "rir": wset.rir, "scheduled_date": str(sess.scheduled_date)})
        if matched:
            prefill[ex_name] = matched
    return prefill
