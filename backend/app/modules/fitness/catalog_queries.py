"""Query filters, search, and detail serializers for VITAL's multi-modal exercise catalog."""

from dataclasses import dataclass
from typing import TypedDict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.fitness.catalog import seed_exercise_library
from app.modules.fitness.models import Exercise


@dataclass(frozen=True, slots=True)
class ExerciseQueryFilter:
    """Typed filter criteria for searching the seeded exercise catalog."""

    category: str | None = None
    progression_chain: str | None = None
    q: str | None = None
    equipment: str | None = None
    difficulty: str | None = None
    limit: int = 100


class ExerciseListItem(TypedDict):
    """Serialized summary record returned by GET /workouts/exercises."""

    id: str
    name: str
    category: str
    muscle_groups: list[str]
    difficulty: str
    equipment: list[str]
    suggested_sets: int
    suggested_reps: str
    rest_seconds: int
    alternatives: list[str]
    progression_chain: str | None
    progression_order: int
    setup_cues: list[str]
    common_mistakes: list[str]
    contraindications: list[str]
    pose_key: str | None


class ProgressionSiblingItem(TypedDict):
    """Ordered step inside an exercise's progression ladder."""

    id: str
    name: str
    difficulty: str
    progression_order: int


class AlternativeExerciseItem(TypedDict):
    """Resolved cross-reference for an exercise alternative."""

    id: str
    name: str
    category: str
    difficulty: str
    equipment: list[str]
    pose_key: str | None


class ExerciseDetailResponse(ExerciseListItem):
    """Full exercise detail payload returned by GET /workouts/exercises/{exercise_id}."""

    instructions: str
    demonstration_url: str | None
    restrictions: str | None
    progression_siblings: list[ProgressionSiblingItem]
    alternative_exercises: list[AlternativeExerciseItem]


def _serialize_list_item(ex: Exercise) -> ExerciseListItem:
    return {
        "id": ex.id,
        "name": ex.name,
        "category": ex.category,
        "muscle_groups": list(ex.muscle_groups),
        "difficulty": ex.difficulty,
        "equipment": list(ex.equipment),
        "suggested_sets": ex.suggested_sets,
        "suggested_reps": ex.suggested_reps,
        "rest_seconds": ex.rest_seconds,
        "alternatives": list(ex.alternatives),
        "progression_chain": ex.progression_chain,
        "progression_order": ex.progression_order,
        "setup_cues": list(ex.setup_cues),
        "common_mistakes": list(ex.common_mistakes),
        "contraindications": list(ex.contraindications),
        "pose_key": ex.pose_key,
    }


def _matches_equipment(items: list[str], equipment_query: str) -> bool:
    eq_norm = equipment_query.strip().lower()
    if not eq_norm:
        return True
    eq_stem = eq_norm.rstrip("s")
    for raw_item in items:
        item_norm = raw_item.strip().lower()
        if item_norm == eq_norm or item_norm.rstrip("s") == eq_stem:
            return True
        if len(eq_norm) >= 4 and eq_norm in item_norm:
            return True
    return False


def _matches_search(ex: Exercise, query_text: str) -> bool:
    q_norm = query_text.strip().lower()
    if not q_norm:
        return True
    searchable = (
        ex.name,
        ex.category,
        ex.progression_chain or "",
        *ex.muscle_groups,
        *ex.equipment,
    )
    return any(q_norm in field.lower() for field in searchable)


def list_exercises_filtered(
    db: Session, filters: ExerciseQueryFilter
) -> list[ExerciseListItem]:
    """Ensure catalog is seeded and return exercises matching all active filters."""
    seed_exercise_library(db)
    stmt = select(Exercise)
    if filters.category:
        stmt = stmt.where(Exercise.category == filters.category.strip().lower())
    if filters.difficulty:
        stmt = stmt.where(Exercise.difficulty == filters.difficulty.strip().lower())
    if filters.progression_chain:
        stmt = stmt.where(
            Exercise.progression_chain == filters.progression_chain.strip().lower()
        ).order_by(Exercise.progression_order.asc(), Exercise.name.asc())
    else:
        stmt = stmt.order_by(
            Exercise.category.asc(),
            Exercise.progression_order.asc(),
            Exercise.name.asc(),
        )

    rows = db.scalars(stmt).all()
    filtered: list[ExerciseListItem] = []
    for ex in rows:
        if filters.equipment and not _matches_equipment(list(ex.equipment), filters.equipment):
            continue
        if filters.q and not _matches_search(ex, filters.q):
            continue
        filtered.append(_serialize_list_item(ex))
        if len(filtered) >= filters.limit:
            break
    return filtered


def get_exercise_detail(db: Session, exercise_id: str) -> ExerciseDetailResponse:
    """Return full exercise coaching detail, ordered progression siblings, and alternatives."""
    seed_exercise_library(db)
    ex = db.get(Exercise, exercise_id)
    if ex is None:
        raise VitalAppError(
            status_code=404,
            error_code="exercise_not_found",
            title="Exercise Not Found",
            detail="Exercise not found.",
        )

    siblings: list[ProgressionSiblingItem] = []
    if ex.progression_chain:
        sib_rows = db.scalars(
            select(Exercise)
            .where(Exercise.progression_chain == ex.progression_chain)
            .order_by(Exercise.progression_order.asc(), Exercise.name.asc())
        ).all()
        siblings = [
            {
                "id": sib.id,
                "name": sib.name,
                "difficulty": sib.difficulty,
                "progression_order": sib.progression_order,
            }
            for sib in sib_rows
        ]

    alternatives: list[AlternativeExerciseItem] = []
    if ex.alternatives:
        alt_rows = db.scalars(
            select(Exercise).where(Exercise.name.in_(ex.alternatives))
        ).all()
        by_name = {row.name: row for row in alt_rows}
        for alt_name in ex.alternatives:
            alt = by_name.get(alt_name)
            if alt is not None:
                alternatives.append(
                    {
                        "id": alt.id,
                        "name": alt.name,
                        "category": alt.category,
                        "difficulty": alt.difficulty,
                        "equipment": list(alt.equipment),
                        "pose_key": alt.pose_key,
                    }
                )

    base = _serialize_list_item(ex)
    return {
        **base,
        "instructions": ex.instructions,
        "demonstration_url": ex.demonstration_url,
        "restrictions": ex.restrictions,
        "progression_siblings": siblings,
        "alternative_exercises": alternatives,
    }
