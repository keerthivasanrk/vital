"""Meal recognition, CRUD lifecycle, copy-yesterday, daily summary, and history routes."""

from typing import Any

from fastapi import APIRouter, Body, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.schemas import (
    CopyYesterdayRequest,
    FoodRecognitionRequest,
    MealCreateRequest,
    MealUpdateRequest,
    SaveMealAsRecipeRequest,
)

meals_router = APIRouter()


@meals_router.post("/food-recognition")
def food_recognition(
    payload: FoodRecognitionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.recognize_food_candidates(db, user, payload)


@meals_router.post("/meals/copy-yesterday")
def copy_yesterday(
    payload: CopyYesterdayRequest | None = Body(default=None),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    req = payload or CopyYesterdayRequest()
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="nutrition:copy_yesterday",
        idempotency_key=idempotency_key,
        payload=req,
        fn=lambda: service.copy_yesterday_meals(db, user, meal_type=req.meal_type),
    )


@meals_router.post("/meals", status_code=status.HTTP_201_CREATED)
def create_meal(
    payload: MealCreateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    def _create() -> dict[str, Any]:
        meal = service.log_meal(db, user, payload)
        return service.serialize_meal(meal, include_items=True)

    return execute_idempotent(
        db,
        user_id=user.id,
        scope="nutrition:log_meal",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=_create,
    )


@meals_router.get("/meals/{meal_id}")
def read_meal(
    meal_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_meal_detail(db, user.id, meal_id)


@meals_router.put("/meals/{meal_id}")
def edit_meal(
    meal_id: str,
    payload: MealUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    meal = service.update_meal(db, user, meal_id, payload)
    return service.serialize_meal(meal, include_items=True)


@meals_router.delete("/meals/{meal_id}")
def remove_meal(
    meal_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.delete_meal(db, user.id, meal_id)


@meals_router.post("/meals/{meal_id}/save-as-recipe", status_code=status.HTTP_201_CREATED)
def save_meal_as_recipe(
    meal_id: str,
    payload: SaveMealAsRecipeRequest | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    recipe = service.save_meal_as_recipe(db, user.id, meal_id, payload)
    return service.serialize_recipe(recipe)


@meals_router.get("/daily-summary")
def daily_summary(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_daily_nutrition_summary(db, user)


@meals_router.get("/targets")
def nutrition_targets(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_daily_nutrition_summary(db, user)["targets"]


@meals_router.get("/recommendations")
def meal_recommendations(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.recommend_meals(db, user)


@meals_router.get("/history")
def nutrition_history(
    days: int = Query(default=7, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_nutrition_history(db, user, days=days)
