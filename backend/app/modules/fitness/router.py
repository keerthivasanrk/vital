"""API routes for Workouts, Exercises, Calisthenics Progressions, Activities, PRs, and Daily Planner."""

from typing import Any

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.fitness import service
from app.modules.fitness.models import Exercise, PersonalRecord, WorkoutPlan
from app.modules.fitness.schemas import (
    ActivityLogRequest,
    RescheduleRequest,
    WorkoutGenerateRequest,
    WorkoutSessionUpdateRequest,
)
from app.modules.identity.models import User

workouts_router = APIRouter(prefix="/workouts", tags=["workouts"])
planner_router = APIRouter(prefix="/planner", tags=["daily-planner"])


@workouts_router.get("/exercises")
def list_exercises(
    category: str | None = Query(default=None),
    progression_chain: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    service.seed_exercise_library(db)
    stmt = select(Exercise)
    if category:
        stmt = stmt.where(Exercise.category == category)
    if progression_chain:
        stmt = stmt.where(Exercise.progression_chain == progression_chain).order_by(
            Exercise.progression_order.asc()
        )
    rows = db.scalars(stmt).all()
    return [
        {
            "id": e.id,
            "name": e.name,
            "category": e.category,
            "muscle_groups": e.muscle_groups,
            "difficulty": e.difficulty,
            "equipment": e.equipment,
            "suggested_sets": e.suggested_sets,
            "suggested_reps": e.suggested_reps,
            "rest_seconds": e.rest_seconds,
            "alternatives": e.alternatives,
            "progression_chain": e.progression_chain,
            "progression_order": e.progression_order,
        }
        for e in rows
    ]


@workouts_router.get("/plans")
def list_plans(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(WorkoutPlan)
        .where(WorkoutPlan.user_id == user.id)
        .order_by(desc(WorkoutPlan.created_at))
    ).all()
    return [
        {
            "id": p.id,
            "title": p.title,
            "training_style": p.training_style,
            "weekly_days": p.weekly_days,
            "session_minutes": p.session_minutes,
            "is_active": p.is_active,
            "plan_structure": p.plan_structure,
            "created_at": format_utc_iso(p.created_at),
        }
        for p in rows
    ]


@workouts_router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_plan(
    payload: WorkoutGenerateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.generate_workout_plan(db, user, payload)


@workouts_router.post("/plan/generate")
def generate_plan_proposal(
    payload: WorkoutGenerateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.generate_workout_plan(db, user, payload)


@workouts_router.post("/plan/confirm", status_code=status.HTTP_201_CREATED)
def confirm_plan(
    payload: WorkoutGenerateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.generate_workout_plan(db, user, payload, force_apply=True)


@workouts_router.get("/today")
def get_today_workout(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    session = service.get_today_workout_session(db, user)
    if not session:
        return {"session": None}
    return {
        "session": {
            "id": session.id,
            "plan_id": session.plan_id,
            "scheduled_date": str(session.scheduled_date),
            "title": session.title,
            "training_style": session.training_style,
            "status": session.status,
            "planned_exercises": session.planned_exercises,
            "started_at": format_utc_iso(session.started_at),
            "completed_at": format_utc_iso(session.completed_at),
        }
    }


@workouts_router.put("/sessions/{session_id}")
def update_session(
    session_id: str,
    payload: WorkoutSessionUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.update_workout_session(db, user, session_id, payload)


@workouts_router.post("/activities", status_code=status.HTTP_201_CREATED)
def log_activity(
    payload: ActivityLogRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    act = service.log_activity(db, user, payload)
    return {
        "id": act.id,
        "activity_type": act.activity_type,
        "duration_minutes": act.duration_minutes,
        "distance_km": act.distance_km,
        "steps": act.steps,
        "hydration_ml": act.hydration_ml,
        "sensor_supported": act.sensor_supported,
        "evidence_id": act.evidence_id,
        "recorded_at": format_utc_iso(act.recorded_at),
    }


@workouts_router.get("/personal-records")
def list_prs(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(PersonalRecord)
        .where(PersonalRecord.user_id == user.id)
        .order_by(desc(PersonalRecord.achieved_at))
    ).all()
    return [
        {
            "id": r.id,
            "exercise_name": r.exercise_name,
            "record_type": r.record_type,
            "value": r.value,
            "previous_value": r.previous_value,
            "achieved_at": format_utc_iso(r.achieved_at),
        }
        for r in rows
    ]


@planner_router.get("/today")
def daily_schedule(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.get_or_generate_daily_schedule(db, user)}


@planner_router.post("/reschedule")
def reschedule_item(
    payload: RescheduleRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.dynamic_reschedule(db, user, payload)


@planner_router.post("/today/{item_id}/complete")
def complete_mission(
    item_id: str,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope=f"planner:complete:{item_id}",
        idempotency_key=idempotency_key,
        payload={"item_id": item_id},
        fn=lambda: service.complete_schedule_item(db, user, item_id),
    )


@planner_router.post("/today/{item_id}/skip")
def skip_mission(
    item_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.skip_schedule_item(db, user, item_id)
