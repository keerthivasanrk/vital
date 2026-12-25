"""Planner, 7-day meal plan, Clean Plate 30, and supplement/fasting API routes for Nutrition."""

from typing import Any, Literal

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.schemas_planner import (
    CleanPlateLogRequest,
    MealPlanGenerateRequest,
    MealPlanSwapRequest,
    SupplementFastingLogRequest,
)

router_planner = APIRouter()


@router_planner.get("/next-meal")
def next_meal_suggestions(
    slot: Literal["breakfast", "lunch", "snack", "dinner"] | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_next_meal_suggestions(db, user, slot=slot)


@router_planner.get("/meal-plan")
def read_meal_plan(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_or_generate_meal_plan(db, user, force_regenerate=False)


@router_planner.post("/meal-plan")
def generate_meal_plan(
    payload: MealPlanGenerateRequest | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    req = payload or MealPlanGenerateRequest()
    return service.get_or_generate_meal_plan(
        db,
        user,
        force_regenerate=req.force_regenerate,
        dietary_pattern=req.dietary_pattern,
        budget_inr_per_day=req.budget_inr_per_day,
        max_prep_minutes=req.max_prep_minutes,
    )


@router_planner.put("/meal-plan/swap")
def swap_meal_plan(
    payload: MealPlanSwapRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.swap_meal_plan_item(
        db,
        user,
        item_id=payload.item_id,
        replacement_food_id=payload.replacement_food_id,
        replacement_recipe_id=payload.replacement_recipe_id,
    )


@router_planner.get("/clean-plate")
def read_clean_plate(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_clean_plate_status(db, user)


@router_planner.post("/clean-plate", status_code=status.HTTP_201_CREATED)
def post_clean_plate(
    payload: CleanPlateLogRequest | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.log_clean_plate_day(db, user, payload or CleanPlateLogRequest())


@router_planner.get("/supplement-fasting")
def get_supplement_fasting(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.list_supplement_fasting_logs(db, user)


@router_planner.post("/supplement-fasting", status_code=status.HTTP_201_CREATED)
def post_supplement_fasting(
    payload: SupplementFastingLogRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.log_supplement_fasting(db, user, payload)
