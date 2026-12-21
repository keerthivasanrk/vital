"""Workout service facade re-exporting plan generation, session lifecycle, and activity logging."""

from app.modules.fitness.activity_service import log_activity
from app.modules.fitness.plan_service import generate_workout_plan, get_today_workout_session
from app.modules.fitness.session_service import update_workout_session

__all__ = [
    "generate_workout_plan",
    "get_today_workout_session",
    "log_activity",
    "update_workout_session",
]
