"""API routes for Nutrition Intelligence, Food Search, Bowl Estimation, Recipes, and Meal Logs."""

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.models import Recipe
from app.modules.nutrition.schemas import (
    BowlEstimateRequest,
    FoodRecognitionRequest,
    MealCreateRequest,
    RecipeCreateRequest,
    RecipeUpdateRequest,
)

nutrition_router = APIRouter(prefix="/nutrition", tags=["nutrition"])


@nutrition_router.get("/foods/search")
def search_foods(q: str = Query(default="", max_length=100), db: Session = Depends(get_db)):
    return {"items": service.search_foods(db, q)}


@nutrition_router.post("/bowl-estimate")
def bowl_estimate(payload: BowlEstimateRequest, db: Session = Depends(get_db)):
    return service.estimate_bowl_for_food(db, payload)


@nutrition_router.post("/food-recognition")
def food_recognition(
    payload: FoodRecognitionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.recognize_food_candidates(db, user, payload)


@nutrition_router.post("/meals", status_code=status.HTTP_201_CREATED)
def create_meal(
    payload: MealCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meal = service.log_meal(db, user, payload)
    return {
        "id": meal.id,
        "meal_type": meal.meal_type,
        "total_calories": meal.total_calories,
        "total_protein_g": meal.total_protein_g,
        "total_carbs_g": meal.total_carbs_g,
        "total_fat_g": meal.total_fat_g,
        "total_fibre_g": meal.total_fibre_g,
        "micronutrients": meal.micronutrients,
        "logged_at": meal.logged_at,
    }


@nutrition_router.get("/daily-summary")
def daily_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.get_daily_nutrition_summary(db, user)


@nutrition_router.get("/targets")
def nutrition_targets(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.get_daily_nutrition_summary(db, user)["targets"]


@nutrition_router.get("/recommendations")
def meal_recommendations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.recommend_meals(db, user)


@nutrition_router.post("/recipes", status_code=status.HTTP_201_CREATED)
def create_recipe(
    payload: RecipeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = service.create_recipe(db, user, payload)
    return {
        "id": r.id,
        "name": r.name,
        "servings": r.servings,
        "cooking_method": r.cooking_method,
        "nutrition_summary": r.nutrition_summary,
    }


@nutrition_router.put("/recipes/{recipe_id}")
def update_recipe(
    recipe_id: str,
    payload: RecipeUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = service.update_recipe(db, user, recipe_id, payload)
    return {
        "id": r.id,
        "name": r.name,
        "servings": r.servings,
        "nutrition_summary": r.nutrition_summary,
    }


@nutrition_router.post("/recipes/{recipe_id}/calculate")
def calculate_recipe(
    recipe_id: str,
    cooking_richness: str = Query(default="standard"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = db.get(Recipe, recipe_id)
    if not r or r.user_id != user.id:
        return {"error": "Recipe not found"}
    return service._compute_recipe_totals(db, r.ingredients, r.servings, cooking_richness)


@nutrition_router.get("/recipes")
def list_recipes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"items": service.list_user_recipes(db, user)}


@nutrition_router.get("/history")
def nutrition_history(
    days: int = Query(default=7, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_nutrition_history(db, user, days=days)


class HydrationLogRequest(BaseModel):
    amount_ml: int = Field(ge=50, le=3000)
    evidence_id: str | None = None


@nutrition_router.get("/hydration/today")
def hydration_today(
    hot_climate: bool = Query(default=False),
    exercise_minutes: int = Query(default=0, ge=0, le=300),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_hydration_today(
        db, user, hot_climate=hot_climate, exercise_minutes=exercise_minutes
    )


@nutrition_router.post("/hydration/log", status_code=status.HTTP_201_CREATED)
def hydration_log(
    payload: HydrationLogRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.log_hydration_entry(
        db, user, amount_ml=payload.amount_ml, evidence_id=payload.evidence_id
    )

