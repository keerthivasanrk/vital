"""Fitness service facade re-exporting workout, planner, and exercise catalog operations."""

from app.modules.fitness.catalog import build_split_plan_days, seed_exercise_library
from app.modules.fitness.planner_service import (
    complete_schedule_item,
    dynamic_reschedule,
    get_or_generate_daily_schedule,
    skip_schedule_item,
    sync_today_schedule_item,
)
from app.modules.fitness.workout_service import (
    generate_workout_plan,
    get_today_workout_session,
    log_activity,
    update_workout_session,
)

__all__ = [
    "build_split_plan_days",
    "complete_schedule_item",
    "dynamic_reschedule",
    "generate_workout_plan",
    "get_or_generate_daily_schedule",
    "get_today_workout_session",
    "log_activity",
    "seed_exercise_library",
    "skip_schedule_item",
    "sync_today_schedule_item",
    "update_workout_session",
]
