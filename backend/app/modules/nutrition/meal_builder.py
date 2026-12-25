"""Deterministic meal item portion resolution and added-oil math."""

from collections.abc import Mapping

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import VitalAppError
from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.catalog import search_foods
from app.modules.nutrition.densities import (
    DEFAULT_FOOD_DENSITY_G_PER_ML,
    PIECE_UNIT_ALIASES,
    NutritionUnitError,
    resolve_unit_to_grams,
)
from app.modules.nutrition.meal_serializer import serialize_meal
from app.modules.nutrition.models import Food, Meal, MealItem, UserFoodCorrection
from app.modules.nutrition.schemas import MealItemInput

__all__ = [
    "build_and_attach_meal_items",
    "resolve_item_grams",
    "serialize_meal",
]

_FALLBACK_OIL_MACROS: tuple[float, float, float, float, float] = (884.0, 0.0, 0.0, 100.0, 0.0)
_FALLBACK_OIL_MICROS: dict[str, float] = {
    "vitamin_e_mg": 14.0,
    "saturated_fat_g": 14.0,
    "mufa_g": 24.0,
    "pufa_g": 57.0,
}


def _norm_unit(raw: str) -> str:
    return "_".join(raw.strip().lower().replace("-", " ").split())


def resolve_item_grams(
    item: MealItemInput,
    food: Food | None,
    user_utensils: Mapping[str, float],
) -> float:
    """Resolve item weight in grams via user utensil/piece presets or explicit quantity_g."""
    if item.unit and item.unit.strip():
        unit_clean = item.unit.strip()
        unit_key = _norm_unit(unit_clean)
        is_mass_grams = unit_key in {"g", "gm", "gms", "gram", "grams"}
        if is_mass_grams and item.quantity_g is not None and item.serving_count is None:
            return round(float(item.quantity_g), 2)
        if item.serving_count is not None or item.quantity_g is None:
            qty = float(item.serving_count) if item.serving_count is not None else 1.0
            density = (
                food.density_g_per_ml
                if food is not None and food.density_g_per_ml > 0
                else DEFAULT_FOOD_DENSITY_G_PER_ML
            )
            canonical_piece = PIECE_UNIT_ALIASES.get(unit_key, unit_key)
            serving_opts = (food.serving_options or {}) if food is not None else {}
            piece_wt = serving_opts.get(canonical_piece) or serving_opts.get(unit_key)
            if piece_wt is None and food is not None and unit_key in {"serving", "servings", "portion", "portions"}:
                piece_wt = food.default_serving_g
            try:
                grams, _ = resolve_unit_to_grams(
                    qty,
                    unit_clean,
                    density_g_per_ml=density,
                    piece_weight_g=float(piece_wt) if piece_wt is not None else None,
                    custom_utensils=user_utensils,
                )
            except NutritionUnitError as exc:
                raise VitalAppError(
                    status_code=422,
                    error_code="invalid_nutrition_unit",
                    title="Invalid Nutrition Unit",
                    detail=str(exc),
                ) from exc
            return grams
    if item.quantity_g is not None:
        return round(float(item.quantity_g), 2)
    raise VitalAppError(
        status_code=422,
        error_code="missing_item_quantity",
        title="Missing Meal Item Quantity",
        detail="Either quantity_g or unit must be provided.",
    )


def _load_oil_profile(
    db: Session,
) -> tuple[tuple[float, float, float, float, float], dict[str, float]]:
    oil = db.scalar(
        select(Food).options(selectinload(Food.nutrients)).where(Food.canonical_name == "Cooking Oil")
    )
    if oil and oil.nutrients:
        n = oil.nutrients
        return (
            (
                n.calories_per_100g,
                n.protein_g_per_100g,
                n.carbs_g_per_100g,
                n.fat_g_per_100g,
                n.fibre_g_per_100g,
            ),
            dict(n.micronutrients_per_100g or _FALLBACK_OIL_MICROS),
        )
    return _FALLBACK_OIL_MACROS, dict(_FALLBACK_OIL_MICROS)


def _upsert_food_correction(
    db: Session, user_id: str, detected_label: str, food_id: str, portion_g: float
) -> None:
    label_key = detected_label.strip().lower()
    existing_corr = db.scalar(
        select(UserFoodCorrection).where(
            UserFoodCorrection.user_id == user_id,
            UserFoodCorrection.detected_label == label_key,
        )
    )
    if existing_corr:
        existing_corr.corrected_food_id = food_id
        existing_corr.preferred_portion_g = portion_g
        existing_corr.correction_count += 1
    else:
        db.add(
            UserFoodCorrection(
                user_id=user_id,
                detected_label=label_key,
                corrected_food_id=food_id,
                preferred_portion_g=portion_g,
            )
        )


def build_and_attach_meal_items(
    db: Session,
    *,
    meal: Meal,
    user_id: str,
    items: list[MealItemInput],
    cooking_richness: str,
    scale_factor: float,
    user_utensils: Mapping[str, float],
    record_corrections: bool = True,
) -> None:
    """Compute item nutrition (with utensils, added oil, and shared-pot scaling) and attach rows."""
    totals = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}
    oil_macros, oil_micros = _load_oil_profile(db)

    for item in items:
        food = (
            db.scalar(select(Food).options(selectinload(Food.nutrients)).where(Food.id == item.food_id))
            if item.food_id
            else None
        )
        if not food:
            matches = search_foods(db, item.display_name, limit=1)
            if matches:
                food = db.scalar(
                    select(Food)
                    .options(selectinload(Food.nutrients))
                    .where(Food.id == matches[0]["id"])
                )

        pot_grams = resolve_item_grams(item, food, user_utensils)
        portion_g = round(max(0.01, pot_grams * scale_factor), 2)
        portion_oil_g = round(max(0.0, float(item.added_oil_g) * scale_factor), 2)

        if food and food.nutrients:
            calc = compute_ingredient_nutrition(
                weight_g=portion_g,
                calories_per_100g=food.nutrients.calories_per_100g,
                protein_g_per_100g=food.nutrients.protein_g_per_100g,
                carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
                fat_g_per_100g=food.nutrients.fat_g_per_100g,
                fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
                micronutrients_per_100g=food.nutrients.micronutrients_per_100g,
                cooking_richness=cooking_richness,
                nutrient_basis=food.nutrient_basis,
            )
            if record_corrections and item.detected_label:
                _upsert_food_correction(db, user_id, item.detected_label, food.id, portion_g)
        else:
            calc = {
                "calories": round(portion_g * 1.5, 2),
                "protein_g": round(portion_g * 0.05, 2),
                "carbs_g": round(portion_g * 0.2, 2),
                "fat_g": round(portion_g * 0.05, 2),
                "fibre_g": round(max(0.1, portion_g * 0.01), 2),
                "micronutrients": {},
            }

        if portion_oil_g > 0:
            oil_calc = compute_ingredient_nutrition(
                weight_g=portion_oil_g,
                calories_per_100g=oil_macros[0],
                protein_g_per_100g=oil_macros[1],
                carbs_g_per_100g=oil_macros[2],
                fat_g_per_100g=oil_macros[3],
                fibre_g_per_100g=oil_macros[4],
                micronutrients_per_100g=oil_micros,
                cooking_richness="standard",
                nutrient_basis="raw",
            )
            for k in totals:
                calc[k] = round(calc[k] + oil_calc[k], 2)
            for mk, mv in oil_calc["micronutrients"].items():
                calc["micronutrients"][mk] = round(calc["micronutrients"].get(mk, 0.0) + mv, 3)

        db.add(
            MealItem(
                meal_id=meal.id,
                food_id=food.id if food else None,
                display_name=item.display_name,
                quantity_g=portion_g,
                unit=item.unit,
                serving_count=item.serving_count,
                added_oil_g=portion_oil_g,
                method_tag=item.method_tag,
                bowl_mode=item.bowl_mode,
                confidence_low_g=item.confidence_low_g,
                confidence_high_g=item.confidence_high_g,
                calories=calc["calories"],
                protein_g=calc["protein_g"],
                carbs_g=calc["carbs_g"],
                fat_g=calc["fat_g"],
                fibre_g=calc["fibre_g"],
            )
        )
        for k in totals:
            totals[k] += calc[k]
        for mk, mv in calc["micronutrients"].items():
            micros[mk] = round(micros.get(mk, 0.0) + mv, 3)

    meal.total_calories = round(totals["calories"], 2)
    meal.total_protein_g = round(totals["protein_g"], 2)
    meal.total_carbs_g = round(totals["carbs_g"], 2)
    meal.total_fat_g = round(totals["fat_g"], 2)
    meal.total_fibre_g = round(totals["fibre_g"], 2)
    meal.micronutrients = micros
