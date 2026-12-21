"""Nutrition service facade: recipes, bowl estimation, and re-exports for meals/recognition/hydration."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.calculator import compute_ingredient_nutrition, estimate_bowl_weight
from app.modules.nutrition.catalog import search_foods, seed_food_catalog
from app.modules.nutrition.hydration import get_hydration_today, log_hydration_entry
from app.modules.nutrition.meals import (
    get_daily_nutrition_summary,
    get_nutrition_history,
    log_meal,
    recommend_meals,
)
from app.modules.nutrition.models import (
    CookingYieldFactor,
    Food,
    Recipe,
    RecipeIngredient,
)
from app.modules.nutrition.recognition import recognize_food_candidates
from app.modules.nutrition.schemas import (
    BowlEstimateRequest,
    RecipeCreateRequest,
    RecipeUpdateRequest,
)

__all__ = [
    "_compute_recipe_totals",
    "create_recipe",
    "estimate_bowl_for_food",
    "get_daily_nutrition_summary",
    "get_hydration_today",
    "get_nutrition_history",
    "list_user_recipes",
    "log_hydration_entry",
    "log_meal",
    "recognize_food_candidates",
    "recommend_meals",
    "search_foods",
    "seed_food_catalog",
    "update_recipe",
]


def estimate_bowl_for_food(db: Session, req: BowlEstimateRequest) -> dict[str, Any]:
    """Estimate bowl weight and confidence interval for a licensed catalog food."""
    seed_food_catalog(db)
    food = db.get(Food, req.food_id)
    if not food:
        raise VitalAppError(
            status_code=404,
            error_code="food_not_found",
            title="Food Not Found",
            detail="Food not found.",
        )
    est = estimate_bowl_weight(
        mode=req.mode,
        density_g_per_ml=food.density_g_per_ml,
        fill_ratio=req.fill_ratio,
        utensil_preset=req.utensil_preset,
        top_diameter_cm=req.top_diameter_cm,
        bottom_diameter_cm=req.bottom_diameter_cm,
        height_cm=req.height_cm,
        depth_volume_ml=req.depth_volume_ml,
    )
    return {
        "food_id": food.id,
        "food_name": food.canonical_name,
        "mode": est.mode,
        "capacity_ml": est.capacity_ml,
        "food_volume_ml": est.food_volume_ml,
        "estimated_weight_g": est.estimated_weight_g,
        "confidence_low_g": est.confidence_low_g,
        "confidence_high_g": est.confidence_high_g,
        "note": "Quantity is an estimate; confirm or edit before saving.",
    }


def _compute_recipe_totals(
    db: Session,
    ingredients: list[RecipeIngredient],
    servings: float,
    cooking_richness: str = "standard",
) -> dict[str, Any]:
    total = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}
    breakdown: list[dict[str, Any]] = []

    for ing in ingredients:
        food = db.get(Food, ing.food_id)
        if not food or not food.nutrients:
            raise VitalAppError(
                status_code=404,
                error_code="food_not_found",
                title="Food Not Found",
                detail=f"Food {ing.food_id} not found.",
            )
        ratio = 1.0
        if ing.cooking_method != "as_entered":
            yf = db.scalar(
                select(CookingYieldFactor).where(
                    CookingYieldFactor.ingredient_category == food.category,
                    CookingYieldFactor.cooking_method == ing.cooking_method,
                )
            )
            if yf:
                ratio = yf.raw_to_cooked_ratio

        calc = compute_ingredient_nutrition(
            weight_g=ing.weight_g,
            calories_per_100g=food.nutrients.calories_per_100g,
            protein_g_per_100g=food.nutrients.protein_g_per_100g,
            carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
            fat_g_per_100g=food.nutrients.fat_g_per_100g,
            fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
            micronutrients_per_100g=food.nutrients.micronutrients_per_100g,
            is_raw_weight=ing.is_raw_weight,
            raw_to_cooked_ratio=ratio,
            cooking_richness=cooking_richness,
            nutrient_basis=food.nutrient_basis,
        )
        for k in total:
            total[k] += calc[k]
        for mk, mv in calc["micronutrients"].items():
            micros[mk] = round(micros.get(mk, 0.0) + mv, 3)

        breakdown.append(
            {
                "food_id": food.id,
                "name": food.canonical_name,
                "nutrient_basis": food.nutrient_basis,
                "weight_g": ing.weight_g,
                "effective_weight_g": calc["effective_weight_g"],
                "cooked_yield_g": calc["cooked_yield_g"],
                "calories": calc["calories"],
                "protein_g": calc["protein_g"],
                "carbs_g": calc["carbs_g"],
                "fat_g": calc["fat_g"],
            }
        )

    per_serving = {k: round(v / servings, 2) for k, v in total.items()}
    return {
        "total": {k: round(v, 2) for k, v in total.items()},
        "per_serving": per_serving,
        "servings": servings,
        "micronutrients_total": micros,
        "ingredients": breakdown,
    }


def create_recipe(db: Session, user: User, payload: RecipeCreateRequest) -> Recipe:
    """Create a user recipe and deterministically compute macro/micronutrient totals."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)
    recipe = Recipe(
        user_id=user.id,
        name=payload.name,
        servings=payload.servings,
        cooking_method=payload.cooking_method,
    )
    db.add(recipe)
    db.flush()

    ing_rows = [
        RecipeIngredient(
            recipe_id=recipe.id,
            food_id=item.food_id,
            weight_g=item.weight_g,
            is_raw_weight=item.is_raw_weight,
            cooking_method=item.cooking_method,
        )
        for item in payload.ingredients
    ]
    db.add_all(ing_rows)
    db.flush()

    recipe.nutrition_summary = _compute_recipe_totals(
        db, ing_rows, payload.servings, payload.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def update_recipe(
    db: Session, user: User, recipe_id: str, payload: RecipeUpdateRequest
) -> Recipe:
    """Edit recipe ingredients or servings and recompute deterministic totals."""
    require_health_consent(db, user.id)
    recipe = db.get(Recipe, recipe_id)
    if not recipe or recipe.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="recipe_not_found",
            title="Recipe Not Found",
            detail="Recipe not found.",
        )
    if payload.name is not None:
        recipe.name = payload.name
    if payload.servings is not None:
        recipe.servings = payload.servings
    if payload.cooking_method is not None:
        recipe.cooking_method = payload.cooking_method
    if payload.ingredients is not None:
        for old in list(recipe.ingredients):
            db.delete(old)
        db.flush()
        for item in payload.ingredients:
            db.add(
                RecipeIngredient(
                    recipe_id=recipe.id,
                    food_id=item.food_id,
                    weight_g=item.weight_g,
                    is_raw_weight=item.is_raw_weight,
                    cooking_method=item.cooking_method,
                )
            )
        db.flush()
    db.refresh(recipe)
    recipe.nutrition_summary = _compute_recipe_totals(
        db, recipe.ingredients, recipe.servings, payload.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def list_user_recipes(db: Session, user: User) -> list[dict[str, Any]]:
    """Return user's custom recipes ordered by most recently updated."""
    rows = db.scalars(
        select(Recipe).where(Recipe.user_id == user.id).order_by(desc(Recipe.updated_at))
    ).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "servings": r.servings,
            "cooking_method": r.cooking_method,
            "nutrition_summary": r.nutrition_summary,
            "updated_at": format_utc_iso(r.updated_at),
        }
        for r in rows
    ]
