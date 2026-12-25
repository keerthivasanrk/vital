"""Shared meal ownership loading and API serialization helpers."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.nutrition.models import Meal


def load_owned_meal(db: Session, user_id: str, meal_id: str) -> Meal:
    """Load an owner-scoped Meal with eager-loaded items, raising 404 if missing."""
    meal = db.scalar(
        select(Meal).options(selectinload(Meal.items)).where(Meal.id == meal_id, Meal.user_id == user_id)
    )
    if meal is None:
        raise VitalAppError(
            status_code=404,
            error_code="meal_not_found",
            title="Meal Not Found",
            detail="Meal not found.",
        )
    return meal


def serialize_meal(meal: Meal, *, include_items: bool = True) -> dict[str, Any]:
    """Serialize a Meal (and optionally its MealItems) into an API dictionary."""
    out: dict[str, Any] = {
        "id": meal.id,
        "meal_type": meal.meal_type,
        "input_method": meal.input_method,
        "evidence_id": meal.evidence_id,
        "cooking_richness": meal.cooking_richness,
        "shared_servings": meal.shared_servings,
        "consumed_fraction": meal.consumed_fraction,
        "is_fasting_day": bool(meal.is_fasting_day),
        "entry_metadata": dict(meal.entry_metadata or {}),
        "total_calories": meal.total_calories,
        "total_protein_g": meal.total_protein_g,
        "total_carbs_g": meal.total_carbs_g,
        "total_fat_g": meal.total_fat_g,
        "total_fibre_g": meal.total_fibre_g,
        "micronutrients": dict(meal.micronutrients or {}),
        "logged_at": format_utc_iso(meal.logged_at),
    }
    if include_items:
        out["items"] = [
            {
                "id": it.id,
                "food_id": it.food_id,
                "display_name": it.display_name,
                "quantity_g": it.quantity_g,
                "unit": it.unit,
                "serving_count": it.serving_count,
                "added_oil_g": it.added_oil_g,
                "method_tag": it.method_tag,
                "bowl_mode": it.bowl_mode,
                "confidence_low_g": it.confidence_low_g,
                "confidence_high_g": it.confidence_high_g,
                "calories": it.calories,
                "protein_g": it.protein_g,
                "carbs_g": it.carbs_g,
                "fat_g": it.fat_g,
                "fibre_g": it.fibre_g,
            }
            for it in meal.items
        ]
    return out
