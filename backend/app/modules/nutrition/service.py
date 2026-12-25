"""Nutrition service facade re-exporting catalog, utensils, recipes, meals, recognition, and hydration."""

from typing import Any

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.identity.models import User
from app.modules.nutrition.barcode import lookup_barcode, parse_nutrition_label_ocr
from app.modules.nutrition.calculator import estimate_bowl_weight
from app.modules.nutrition.catalog import search_foods, seed_food_catalog
from app.modules.nutrition.challenges import (
    get_clean_plate_status,
    list_supplement_fasting_logs,
    log_clean_plate_day,
    log_supplement_fasting,
)
from app.modules.nutrition.hydration import (
    delete_hydration_entry,
    get_hydration_history,
    get_hydration_today,
    log_hydration_entry,
)
from app.modules.nutrition.hydration_presets import (
    delete_hydration_preset,
    list_hydration_presets,
    upsert_hydration_preset,
)
from app.modules.nutrition.hydration_reminders import get_hydration_reminders
from app.modules.nutrition.meal_history import (
    copy_yesterday_meals,
    get_meal_detail,
    get_nutrition_history,
)
from app.modules.nutrition.meal_serializer import serialize_meal
from app.modules.nutrition.meal_summary import (
    get_daily_nutrition_summary,
    recommend_meals,
)
from app.modules.nutrition.meals import (
    delete_meal,
    log_meal,
    update_meal,
)
from app.modules.nutrition.models import Food
from app.modules.nutrition.moderation import submit_custom_food, submit_food_error_report
from app.modules.nutrition.offline_catalog import build_offline_catalog
from app.modules.nutrition.planner import get_next_meal_suggestions
from app.modules.nutrition.planner_plan import (
    get_or_generate_meal_plan,
    swap_meal_plan_item,
)
from app.modules.nutrition.recipe_math import compute_recipe_totals
from app.modules.nutrition.recipes import (
    create_recipe,
    list_recipes,
    save_meal_as_recipe,
    serialize_recipe,
    update_recipe,
)
from app.modules.nutrition.recognition import recognize_food_candidates
from app.modules.nutrition.schemas import BowlEstimateRequest
from app.modules.nutrition.search import get_food_detail
from app.modules.nutrition.utensils import get_user_utensils, upsert_user_utensils
from app.modules.nutrition.voice_service import parse_meal_text_for_user

__all__ = [
    "_compute_recipe_totals",
    "build_offline_catalog",
    "compute_recipe_totals",
    "copy_yesterday_meals",
    "create_recipe",
    "delete_hydration_entry",
    "delete_hydration_preset",
    "delete_meal",
    "estimate_bowl_for_food",
    "get_clean_plate_status",
    "get_daily_nutrition_summary",
    "get_food_detail",
    "get_hydration_history",
    "get_hydration_reminders",
    "get_hydration_today",
    "get_meal_detail",
    "get_next_meal_suggestions",
    "get_nutrition_history",
    "get_or_generate_meal_plan",
    "get_user_utensils",
    "list_hydration_presets",
    "list_recipes",
    "list_supplement_fasting_logs",
    "list_user_recipes",
    "log_clean_plate_day",
    "log_hydration_entry",
    "log_meal",
    "log_supplement_fasting",
    "lookup_barcode",
    "parse_meal_text_for_user",
    "parse_nutrition_label_ocr",
    "recognize_food_candidates",
    "recommend_meals",
    "save_meal_as_recipe",
    "search_foods",
    "seed_food_catalog",
    "serialize_meal",
    "serialize_recipe",
    "submit_custom_food",
    "submit_food_error_report",
    "swap_meal_plan_item",
    "update_meal",
    "update_recipe",
    "upsert_hydration_preset",
    "upsert_user_utensils",
]

_compute_recipe_totals = compute_recipe_totals


def list_user_recipes(db: Session, user: User) -> list[dict[str, Any]]:
    """Backwards-compatible listing of custom user recipes only."""
    return list_recipes(db, user.id, include_curated=False)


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
