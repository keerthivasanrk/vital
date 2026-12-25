"""Exercise library search, filter, and detail sub-router mounted under /workouts."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.fitness.catalog_queries import (
    ExerciseDetailResponse,
    ExerciseListItem,
    ExerciseQueryFilter,
    get_exercise_detail,
    list_exercises_filtered,
)

exercise_catalog_router = APIRouter()


@exercise_catalog_router.get("/exercises")
def list_exercises(
    category: str | None = Query(default=None),
    progression_chain: str | None = Query(default=None),
    q: str | None = Query(default=None),
    equipment: str | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[ExerciseListItem]:
    """List and filter exercises across modalities with biomechanical setup cues and pose keys."""
    return list_exercises_filtered(
        db,
        ExerciseQueryFilter(
            category=category,
            progression_chain=progression_chain,
            q=q,
            equipment=equipment,
            difficulty=difficulty,
            limit=limit,
        ),
    )


@exercise_catalog_router.get("/exercises/{exercise_id}")
def get_exercise_detail_endpoint(
    exercise_id: str,
    db: Session = Depends(get_db),
) -> ExerciseDetailResponse:
    """Return full detail, ordered progression siblings, and matched alternatives for one exercise."""
    return get_exercise_detail(db, exercise_id)
