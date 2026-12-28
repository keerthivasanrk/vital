"""Canonical XP rules, evidence activity compatibility, daily caps, and verification tiers."""

from enum import StrEnum
from typing import Final


class LeaderboardCategory(StrEnum):
    """Supported category-fair leaderboard metrics."""

    CONSISTENCY = "consistency"
    WALKING = "walking"
    CALISTHENICS = "calisthenics"
    NUTRITION = "nutrition"


class VerificationTier(StrEnum):
    """Evidence trust tier determining XP amount and Battle/Leaderboard eligibility."""

    T0_SELF_REPORT = "T0_self_report"
    T1_SENSOR = "T1_sensor"
    T2_CAMERA_DEMO = "T2_camera_demo"
    T2_CAMERA_ATTESTED = "T2_camera_attested"


XP_ACTIVITY_VALUES: Final[dict[str, int]] = {
    "complete_workout": 50,
    "movement_goal": 25,
    "hydration_target": 15,
    "meal_logging": 20,
    "weekly_challenge": 100,
    "weekly_consistency": 150,
    "personal_milestone": 75,
    "onboarding_first_win": 15,
    "daily_drop": 20,
}

T0_SELF_REPORT_XP_VALUES: Final[dict[str, int]] = {
    "complete_workout": 15,
    "movement_goal": 10,
    "hydration_target": 5,
    "meal_logging": 5,
    "onboarding_first_win": 15,
}

DAILY_XP_CAPS_BY_CODE: Final[dict[str, int]] = {
    "complete_workout": 100,
    "movement_goal": 50,
    "hydration_target": 45,
    "meal_logging": 80,
    "weekly_challenge": 100,
    "weekly_consistency": 150,
    "personal_milestone": 150,
    "onboarding_first_win": 15,
    "daily_drop": 20,
}

T0_DAILY_XP_CAPS_BY_CODE: Final[dict[str, int]] = {
    "complete_workout": 15,
    "movement_goal": 10,
    "hydration_target": 5,
    "meal_logging": 5,
    "onboarding_first_win": 15,
}

EVIDENCE_ALLOWED_ACTIVITY_CODES: Final[dict[str, set[str]]] = {
    "gym": {"complete_workout"},
    "home_workout": {"complete_workout"},
    "calisthenics": {"complete_workout"},
    "yoga": {"complete_workout", "movement_goal"},
    "running": {"movement_goal", "complete_workout"},
    "cycling": {"movement_goal", "complete_workout"},
    "walking": {"movement_goal"},
    "drinking_water": {"hydration_target"},
    "eating_breakfast": {"meal_logging"},
    "eating_lunch": {"meal_logging"},
    "eating_snack": {"meal_logging"},
    "eating_dinner": {"meal_logging"},
    "eating_other": {"meal_logging"},
}

ACTIVITY_TO_XP_CODE: Final[dict[str, str]] = {
    "gym": "complete_workout",
    "home_workout": "complete_workout",
    "calisthenics": "complete_workout",
    "yoga": "complete_workout",
    "running": "movement_goal",
    "cycling": "movement_goal",
    "walking": "movement_goal",
    "drinking_water": "hydration_target",
    "eating_breakfast": "meal_logging",
    "eating_lunch": "meal_logging",
    "eating_snack": "meal_logging",
    "eating_dinner": "meal_logging",
    "eating_other": "meal_logging",
}

PLANNER_ACTIVITY_TO_XP_CODE: Final[dict[str, str]] = {
    "workout": "complete_workout",
    "movement": "movement_goal",
    "recovery": "movement_goal",
    "hydration": "hydration_target",
    "meal": "meal_logging",
}

LEVEL_TITLES: Final[tuple[tuple[int, str], ...]] = (
    (40, "Legend"),
    (30, "Elite"),
    (20, "Athlete"),
    (10, "Builder"),
    (5, "Mover"),
    (1, "Beginner"),
)


def compute_level_and_title(total_xp: int) -> tuple[int, str]:
    """Compute level and rank title deterministically from total XP."""
    level = max(1, (total_xp // 150) + 1)
    title = "Beginner"
    for min_lvl, label in LEVEL_TITLES:
        if level >= min_lvl:
            title = label
            break
    return level, title
