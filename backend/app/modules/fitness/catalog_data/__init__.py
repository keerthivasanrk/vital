"""Merged curated multi-modal exercise catalog (>= 305 distinct exercises)."""

from typing import Final

from app.modules.fitness.catalog_data.calisthenics import CALISTHENICS_EXERCISES
from app.modules.fitness.catalog_data.cycling_sports import CYCLING_SPORTS_EXERCISES
from app.modules.fitness.catalog_data.gym_lower_core import GYM_LOWER_CORE_EXERCISES
from app.modules.fitness.catalog_data.gym_upper import GYM_UPPER_EXERCISES
from app.modules.fitness.catalog_data.home_strength import HOME_STRENGTH_EXERCISES
from app.modules.fitness.catalog_data.running_walking import RUNNING_WALKING_EXERCISES
from app.modules.fitness.catalog_data.schema import (
    POSE_TEMPLATES,
    Difficulty,
    ExerciseCategory,
    ExerciseRow,
    ExerciseSeedDict,
    PoseKey,
)
from app.modules.fitness.catalog_data.yoga_mobility import YOGA_MOBILITY_EXERCISES

ALL_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = (
    *CALISTHENICS_EXERCISES,
    *GYM_UPPER_EXERCISES,
    *GYM_LOWER_CORE_EXERCISES,
    *HOME_STRENGTH_EXERCISES,
    *RUNNING_WALKING_EXERCISES,
    *CYCLING_SPORTS_EXERCISES,
    *YOGA_MOBILITY_EXERCISES,
)

EXERCISE_BY_NAME: Final[dict[str, ExerciseSeedDict]] = {
    ex["name"]: ex for ex in ALL_EXERCISES
}

BASELINE_21_NAMES: Final[tuple[str, ...]] = (
    "Incline Push-Up",
    "Standard Push-Up",
    "Diamond Push-Up",
    "Archer Push-Up",
    "Australian Body Row",
    "Negative Pull-Up",
    "Standard Pull-Up",
    "Muscle-Up",
    "Plank Hold",
    "Hollow Body Hold",
    "Wall Handstand Hold",
    "Barbell Bench Press",
    "Barbell Back Squat",
    "Lat Pulldown",
    "Dumbbell Romanian Deadlift",
    "Bodyweight Squat",
    "Lunges",
    "Resistance Band Row",
    "Brisk Walk",
    "Zone-2 Run",
    "Sun Salutation Flow",
)

__all__ = [
    "ALL_EXERCISES",
    "BASELINE_21_NAMES",
    "EXERCISE_BY_NAME",
    "POSE_TEMPLATES",
    "Difficulty",
    "ExerciseCategory",
    "ExerciseRow",
    "ExerciseSeedDict",
    "PoseKey",
]
