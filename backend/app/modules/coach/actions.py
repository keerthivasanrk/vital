"""VITA Coach controlled action execution, recommendation feedback, and daily summary."""

from datetime import timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.core.errors import VitalAppError
from app.modules.coach.memories import list_memories, save_memory
from app.modules.coach.models import Recommendation, RecommendationOutcome
from app.modules.fitness.models import WorkoutPlan, WorkoutSession
from app.modules.fitness.schemas import WorkoutGenerateRequest, WorkoutSessionUpdateRequest
from app.modules.fitness.service import (
    generate_workout_plan,
    get_today_workout_session,
    update_workout_session,
)
from app.modules.gamification.service import create_challenge, get_gamification_profile
from app.modules.health.schemas import GoalCreateRequest
from app.modules.health.service import create_or_replace_goal, get_health_overview
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.service import get_daily_nutrition_summary, log_hydration_entry


def execute_coach_action(
    db: Session, user: User, *, action_type: str, payload: dict[str, Any]
) -> dict[str, Any]:
    """Execute a user-confirmed VITA Coach action via deterministic module boundaries."""
    require_health_consent(db, user.id)

    match action_type:
        case "switch_workout_home":
            sess_id = payload.get("session_id")
            if not isinstance(sess_id, str) or not sess_id:
                raise VitalAppError(
                    status_code=400,
                    error_code="session_id_required",
                    title="Session ID Required",
                    detail="session_id is required to switch workout to home.",
                )
            res = update_workout_session(
                db, user, sess_id, WorkoutSessionUpdateRequest(switch_to_home=True)
            )
            return {"executed": True, "action_type": action_type, "result": res}
        case "generate_workout":
            res = generate_workout_plan(
                db,
                user,
                WorkoutGenerateRequest(
                    training_style=payload.get("training_style", "home"),
                    weekly_days=int(payload.get("weekly_days", 4)),
                ),
            )
            return {"executed": True, "action_type": action_type, "result": res}
        case "create_challenge":
            ch = create_challenge(
                db,
                user,
                title=str(payload.get("title", "7-Day VITAL Momentum Battle")),
                category=str(payload.get("category", "consistency")),
            )
            return {
                "executed": True,
                "action_type": action_type,
                "result": {"challenge_id": ch.id, "title": ch.title},
            }
        case "update_goal":
            goal = create_or_replace_goal(
                db,
                user,
                GoalCreateRequest(
                    primary_objective=str(payload.get("primary_objective", "muscle_building")),
                    secondary_objectives=list(payload.get("secondary_objectives", [])),
                ),
            )
            return {
                "executed": True,
                "action_type": action_type,
                "result": {"goal_id": goal.id, "primary_objective": goal.primary_objective},
            }
        case "log_hydration":
            res = log_hydration_entry(db, user, amount_ml=int(payload.get("amount_ml", 250)))
            return {"executed": True, "action_type": action_type, "result": res}
        case "save_diet_preference":
            restriction = str(payload.get("restriction", "")).strip()
            memory_key = str(payload.get("memory_key", "")).strip()
            memory_value = str(payload.get("memory_value", "")).strip()
            if not restriction and not (memory_key and memory_value):
                raise VitalAppError(
                    status_code=400,
                    error_code="invalid_diet_preference_payload",
                    title="Invalid Preference Payload",
                    detail="restriction or memory_key/memory_value required.",
                )

            prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
            if not prefs:
                prefs = UserPreference(user_id=user.id)
                db.add(prefs)
                db.flush()
            if restriction:
                existing_restrictions = list(prefs.dietary_restrictions or [])
                if restriction not in existing_restrictions:
                    prefs.dietary_restrictions = [*existing_restrictions, restriction]

            saved_memory: dict[str, Any] | None = None
            if memory_key and memory_value:
                saved_memory = save_memory(
                    db, user, memory_key=memory_key, memory_value=memory_value
                )
            else:
                db.commit()
                db.refresh(prefs)

            return {
                "executed": True,
                "action_type": action_type,
                "result": {
                    "dietary_restrictions": list(prefs.dietary_restrictions or []),
                    "memory": saved_memory,
                },
            }
        case _:
            raise VitalAppError(
                status_code=400,
                error_code="unsupported_coach_action",
                title="Unsupported Coach Action",
                detail=f"Unsupported coach action: {action_type}",
            )


def record_recommendation_feedback(
    db: Session,
    user: User,
    *,
    recommendation_id: str,
    outcome: str,
    feedback_note: str | None = None,
) -> dict[str, Any]:
    """Record user acceptance/modification/skip feedback for a recommendation."""
    require_health_consent(db, user.id)
    rec = db.get(Recommendation, recommendation_id)
    if not rec or rec.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="recommendation_not_found",
            title="Recommendation Not Found",
            detail="Recommendation not found.",
        )
    rec.status = outcome
    row = RecommendationOutcome(
        recommendation_id=rec.id,
        user_id=user.id,
        outcome=outcome,
        feedback_note=feedback_note,
    )
    db.add(row)
    db.commit()
    return {"recommendation_id": rec.id, "outcome": outcome}


def get_coach_daily_summary(db: Session, user: User) -> dict[str, Any]:
    """Compile daily nutrition, active workout plan/session, gamification, health, and memories."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    overview = get_health_overview(db, user)
    nutr = get_daily_nutrition_summary(db, user)
    gamif = get_gamification_profile(db, user)

    active_plan = db.scalar(
        select(WorkoutPlan)
        .where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))
        .order_by(desc(WorkoutPlan.created_at))
    )
    today_workout = get_today_workout_session(db, user)

    week_ago = local_today - timedelta(days=7)
    completed_stmt = select(WorkoutSession).where(
        WorkoutSession.user_id == user.id,
        WorkoutSession.status == "completed",
        WorkoutSession.scheduled_date >= week_ago,
    )
    if active_plan is not None:
        completed_stmt = completed_stmt.where(WorkoutSession.plan_id == active_plan.id)
    completed_sessions = db.scalars(completed_stmt).all()

    return {
        "date": str(local_today),
        "weekly_workouts_completed": len(completed_sessions),
        "active_workout_plan": (
            {
                "id": active_plan.id,
                "title": active_plan.title,
                "training_style": active_plan.training_style,
                "weekly_days": active_plan.weekly_days,
                "session_minutes": active_plan.session_minutes,
            }
            if active_plan
            else None
        ),
        "today_workout": (
            {
                "id": today_workout.id,
                "plan_id": today_workout.plan_id,
                "title": today_workout.title,
                "training_style": today_workout.training_style,
                "status": today_workout.status,
                "scheduled_date": str(today_workout.scheduled_date),
                "planned_exercises": today_workout.planned_exercises,
            }
            if today_workout
            else None
        ),
        "nutrition_today": nutr,
        "gamification": gamif,
        "health_overview": overview,
        "memories": list_memories(db, user),
    }
