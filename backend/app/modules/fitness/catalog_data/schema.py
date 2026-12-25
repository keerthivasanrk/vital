"""Typed exercise catalog schema and compact row-to-dict expander."""

from collections.abc import Sequence
from typing import Literal, NamedTuple, TypedDict

from app.modules.fitness.catalog_data.pose_templates import POSE_TEMPLATES, PoseKey

ExerciseCategory = Literal[
    "calisthenics",
    "gym",
    "home",
    "running",
    "cycling",
    "yoga",
    "walking",
    "mobility",
    "sports",
    "cardio",
]

Difficulty = Literal["beginner", "intermediate", "advanced"]


class ExerciseSeedDict(TypedDict):
    """Standardized exercise seed record matching the Exercise ORM schema."""

    name: str
    category: ExerciseCategory
    muscle_groups: list[str]
    difficulty: Difficulty
    equipment: list[str]
    instructions: str
    suggested_sets: int
    suggested_reps: str
    rest_seconds: int
    alternatives: list[str]
    restrictions: str | None
    progression_chain: str | None
    progression_order: int
    setup_cues: list[str]
    common_mistakes: list[str]
    contraindications: list[str]
    pose_key: PoseKey


class ExerciseRow(NamedTuple):
    """Compact immutable exercise specification converted into ExerciseSeedDict."""

    name: str
    category: ExerciseCategory
    muscle_groups: tuple[str, ...]
    difficulty: Difficulty
    equipment: tuple[str, ...]
    suggested_sets: int
    suggested_reps: str
    rest_seconds: int
    alternatives: tuple[str, ...] = ()
    progression_chain: str | None = None
    progression_order: int = 0
    pose_key: PoseKey = "core_brace"
    setup_cues: tuple[str, ...] = ()
    common_mistakes: tuple[str, ...] = ()
    contraindications: tuple[str, ...] = ()
    instructions: str = ""
    restrictions: str | None = None


def build_exercise(row: ExerciseRow) -> ExerciseSeedDict:
    """Build a complete standardized ExerciseSeedDict from a compact ExerciseRow."""
    template = POSE_TEMPLATES[row.pose_key]
    muscles_text = ", ".join(row.muscle_groups)
    instructions = row.instructions or (
        f"Perform {row.name} for {row.suggested_reps} with controlled tempo, "
        f"focusing on {muscles_text}."
    )
    return {
        "name": row.name,
        "category": row.category,
        "muscle_groups": list(row.muscle_groups),
        "difficulty": row.difficulty,
        "equipment": list(row.equipment),
        "instructions": instructions,
        "suggested_sets": row.suggested_sets,
        "suggested_reps": row.suggested_reps,
        "rest_seconds": row.rest_seconds,
        "alternatives": list(row.alternatives),
        "restrictions": row.restrictions,
        "progression_chain": row.progression_chain,
        "progression_order": row.progression_order,
        "setup_cues": list(row.setup_cues or template.setup_cues),
        "common_mistakes": list(row.common_mistakes or template.common_mistakes),
        "contraindications": list(row.contraindications or template.contraindications),
        "pose_key": row.pose_key,
    }


def expand_exercise_rows(rows: Sequence[ExerciseRow]) -> tuple[ExerciseSeedDict, ...]:
    """Expand a sequence of ExerciseRow entries into immutable catalog dicts."""
    return tuple(build_exercise(row) for row in rows)
