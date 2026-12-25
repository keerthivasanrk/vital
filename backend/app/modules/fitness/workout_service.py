"""Workout service facade re-exporting plan, session, analytics, and activity operations."""

from app.modules.fitness.activity_service import (
    get_activity_history,
    log_activity,
    serialize_activity,
)
from app.modules.fitness.plan_service import generate_workout_plan, get_today_workout_session
from app.modules.fitness.progression_engine import (
    apply_deload_to_days,
    compute_training_analytics,
    evaluate_double_progression,
)
from app.modules.fitness.session_service import (
    get_workout_session_detail,
    list_weekly_sessions,
    update_workout_session,
)

__all__ = [
    "apply_deload_to_days",
    "compute_training_analytics",
    "evaluate_double_progression",
    "generate_workout_plan",
    "get_activity_history",
    "get_today_workout_session",
    "get_workout_session_detail",
    "list_weekly_sessions",
    "log_activity",
    "serialize_activity",
    "update_workout_session",
]
