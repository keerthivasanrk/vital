"""API routes for deterministic health calculations, measurements, history, and goals."""

from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.health import engine, service
from app.modules.health.models import UserGoal
from app.modules.health.schemas import (
    AuraPlanResponse,
    BMICalcRequest,
    BMRCalcRequest,
    GoalCreateRequest,
    GoalUpdateRequest,
    HealthOverviewResponse,
    HealthScreeningRequest,
    HealthScreeningResponse,
    MeasurementCreateRequest,
    TDEECalcRequest,
)
from app.modules.identity.models import User

health_router = APIRouter(prefix="/health", tags=["health"])
goals_router = APIRouter(prefix="/goals", tags=["goals"])


@health_router.post("/calculate/bmi")
def calc_bmi(payload: BMICalcRequest):
    return asdict(engine.calculate_bmi(**payload.model_dump()))


@health_router.post("/calculate/bmr")
def calc_bmr(payload: BMRCalcRequest):
    return asdict(engine.calculate_bmr(**payload.model_dump()))


@health_router.post("/calculate/tdee")
def calc_tdee(payload: TDEECalcRequest):
    return asdict(engine.calculate_tdee(**payload.model_dump()))


@health_router.post("/measurements", status_code=status.HTTP_201_CREATED)
def add_measurement(
    payload: MeasurementCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.record_measurement_and_recalculate(db, user, payload)


@health_router.get("/overview", response_model=HealthOverviewResponse)
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.get_health_overview(db, user)


@health_router.get("/history")
def history(
    window_days: int = Query(default=30, ge=7, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_progress_history(db, user, window_days=window_days)


class CustomTargetsRequest(BaseModel):
    calorie_target_kcal: int | None = Field(default=None, ge=1000, le=6000)
    protein_g: int | None = Field(default=None, ge=30, le=400)
    carbs_g: int | None = Field(default=None, ge=20, le=900)
    fat_g: int | None = Field(default=None, ge=20, le=250)
    hydration_ml: int | None = Field(default=None, ge=800, le=6000)
    daily_steps_target: int | None = Field(default=None, ge=1000, le=50000)


@health_router.put("/targets/custom")
def customize_targets(
    payload: CustomTargetsRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.customize_health_targets(db, user, **payload.model_dump())


@health_router.post("/targets/reset")
def reset_targets(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.reset_health_targets(db, user)


@health_router.get("/scientific-references")
def scientific_references(db: Session = Depends(get_db)):
    return {"references": service.list_source_registry(db)}


@health_router.get("/sample-day")
def sample_day():
    return service.build_sample_day_payload()


@health_router.get("/screening", response_model=HealthScreeningResponse)
def read_screening(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service.get_user_screening(db, user)


@health_router.post("/screening", response_model=HealthScreeningResponse)
def submit_screening(
    payload: HealthScreeningRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.upsert_health_screening(db, user, payload)


@health_router.get("/aura-plan", response_model=AuraPlanResponse)
def aura_plan(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.get_aura_plan(db, user)


@goals_router.post("", status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = service.create_or_replace_goal(db, user, payload)
    return {
        "id": goal.id,
        "primary_objective": goal.primary_objective,
        "secondary_objectives": goal.secondary_objectives,
        "goal_weight_kg": goal.goal_weight_kg,
        "experience_level": goal.experience_level,
        "conflict_resolution_notes": goal.conflict_resolution_notes,
        "is_active": goal.is_active,
    }


@goals_router.get("")
def list_goals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(UserGoal).where(UserGoal.user_id == user.id)).all()
    return [
        {
            "id": g.id,
            "primary_objective": g.primary_objective,
            "secondary_objectives": g.secondary_objectives,
            "goal_weight_kg": g.goal_weight_kg,
            "experience_level": g.experience_level,
            "conflict_resolution_notes": g.conflict_resolution_notes,
            "is_active": g.is_active,
        }
        for g in rows
    ]


@goals_router.put("/{goal_id}")
def edit_goal(
    goal_id: str,
    payload: GoalUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = service.update_goal(db, user, goal_id, payload)
    return {
        "id": goal.id,
        "primary_objective": goal.primary_objective,
        "secondary_objectives": goal.secondary_objectives,
        "conflict_resolution_notes": goal.conflict_resolution_notes,
    }


@goals_router.post("/recalculate")
def recalculate(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    result = service.recalculate_for_user(db, user)
    return result or {"status": "no_measurements_yet"}

