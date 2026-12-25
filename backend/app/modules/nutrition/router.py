"""API routes for Nutrition Intelligence, mounting catalog, meals, recipes, and hydration."""

from typing import Any

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import VitalAppError
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.models import Recipe
from app.modules.nutrition.router_catalog import catalog_router
from app.modules.nutrition.router_extras import router_extras
from app.modules.nutrition.router_hydration import hydration_router
from app.modules.nutrition.router_meals import meals_router
from app.modules.nutrition.router_planner import router_planner
from app.modules.nutrition.schemas import RecipeCreateRequest, RecipeUpdateRequest

nutrition_router = APIRouter(prefix="/nutrition", tags=["nutrition"])
nutrition_router.include_router(router_extras)
nutrition_router.include_router(catalog_router)
nutrition_router.include_router(meals_router)
nutrition_router.include_router(router_planner)
nutrition_router.include_router(hydration_router)


@nutrition_router.post("/recipes", status_code=status.HTTP_201_CREATED)
def create_recipe(
    payload: RecipeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    r = service.create_recipe(db, user, payload)
    return service.serialize_recipe(r)


@nutrition_router.put("/recipes/{recipe_id}")
def update_recipe(
    recipe_id: str,
    payload: RecipeUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    r = service.update_recipe(db, user, recipe_id, payload)
    return service.serialize_recipe(r)


@nutrition_router.post("/recipes/{recipe_id}/calculate")
def calculate_recipe(
    recipe_id: str,
    cooking_richness: str = Query(default="standard"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    r = db.get(Recipe, recipe_id)
    if not r or (r.user_id != user.id and not r.is_curated_template):
        raise VitalAppError(
            status_code=404,
            error_code="recipe_not_found",
            title="Recipe Not Found",
            detail="Recipe not found.",
        )
    return service.compute_recipe_totals(db, r.ingredients, r.servings, cooking_richness)


@nutrition_router.get("/recipes")
def list_recipes(
    include_curated: bool = Query(default=True),
    dietary_tag: str | None = Query(default=None, max_length=40),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {
        "items": service.list_recipes(
            db, user.id, include_curated=include_curated, dietary_tag=dietary_tag
        )
    }
