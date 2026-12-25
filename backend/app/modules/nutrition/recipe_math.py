"""Deterministic recipe nutrition aggregation shared by catalog seeding and recipe CRUD."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.models import CookingYieldFactor, Food, RecipeIngredient


def compute_recipe_totals(
    db: Session,
    ingredients: list[RecipeIngredient],
    servings: float,
    cooking_richness: str = "standard",
) -> dict[str, Any]:
    """Compute total, per-serving, and per-ingredient macros & micronutrients for a recipe."""
    total = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}
    breakdown: list[dict[str, Any]] = []
    safe_servings = servings if servings > 0 else 1.0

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
        for key in total:
            total[key] += calc[key]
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

    per_serving = {k: round(v / safe_servings, 2) for k, v in total.items()}
    return {
        "total": {k: round(v, 2) for k, v in total.items()},
        "per_serving": per_serving,
        "servings": safe_servings,
        "micronutrients_total": micros,
        "ingredients": breakdown,
    }
