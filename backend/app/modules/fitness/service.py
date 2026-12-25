"""Fitness service facade re-exporting workout, planner, progression, and catalog operations."""

from app.modules.fitness.catalog import build_split_plan_days, seed_exercise_library
from app.modules.fitness.catalog_queries import (
    ExerciseQueryFilter,
    get_exercise_detail,
    list_exercises_filtered,
)
from app.modules.fitness.planner_service import (
    complete_schedule_item,
    dynamic_reschedule,
    get_or_generate_daily_schedule,
    skip_schedule_item,
    sync_today_schedule_item,
)
from app.modules.fitness.workout_service import (
    apply_deload_to_days,
    compute_training_analytics,
    evaluate_double_progression,
    generate_workout_plan,
    get_activity_history,
    get_today_workout_session,
    get_workout_session_detail,
    list_weekly_sessions,
    log_activity,
    serialize_activity,
    update_workout_session,
)

__all__ = [
    "ExerciseQueryFilter",
    "apply_deload_to_days",
    "build_split_plan_days",
    "complete_schedule_item",
    "compute_training_analytics",
    "dynamic_reschedule",
    "evaluate_double_progression",
    "generate_workout_plan",
    "get_activity_history",
    "get_exercise_detail",
    "get_or_generate_daily_schedule",
    "get_today_workout_session",
    "get_workout_session_detail",
    "list_exercises_filtered",
    "list_weekly_sessions",
    "log_activity",
    "seed_exercise_library",
    "serialize_activity",
    "skip_schedule_item",
    "sync_today_schedule_item",
    "update_workout_session",
]
