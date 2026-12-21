"""Meal logging persistence, linked evidence verification, and summary re-exports."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.outbox import emit_event
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.catalog import search_foods, seed_food_catalog
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence
from app.modules.nutrition.meal_summary import (
    get_daily_nutrition_summary,
    get_nutrition_history,
    recommend_meals,
)
from app.modules.nutrition.models import Food, Meal, MealItem, UserFoodCorrection
from app.modules.nutrition.schemas import MealCreateRequest

__all__ = [
    "get_daily_nutrition_summary",
    "get_nutrition_history",
    "log_meal",
    "recommend_meals",
]


def log_meal(db: Session, user: User, payload: MealCreateRequest) -> Meal:
    """Persist a user-confirmed meal log, validate optional evidence, and sync Today missions."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)

    if payload.evidence_id is not None:
        validate_nutrition_evidence(
            db,
            user_id=user.id,
            evidence_id=payload.evidence_id,
            expected_kind="meal",
            require_accepted=True,
        )

    meal = Meal(
        user_id=user.id,
        meal_type=payload.meal_type,
        input_method=payload.input_method,
        evidence_id=payload.evidence_id,
        cooking_richness=payload.cooking_richness,
    )
    db.add(meal)
    db.flush()

    totals = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}

    for item in payload.items:
        food = db.get(Food, item.food_id) if item.food_id else None
        if not food:
            matches = search_foods(db, item.display_name, limit=1)
            food = db.get(Food, matches[0]["id"]) if matches else None

        if food and food.nutrients:
            calc = compute_ingredient_nutrition(
                weight_g=item.quantity_g,
                calories_per_100g=food.nutrients.calories_per_100g,
                protein_g_per_100g=food.nutrients.protein_g_per_100g,
                carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
                fat_g_per_100g=food.nutrients.fat_g_per_100g,
                fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
                micronutrients_per_100g=food.nutrients.micronutrients_per_100g,
                cooking_richness=payload.cooking_richness,
                nutrient_basis=food.nutrient_basis,
            )
            if item.detected_label:
                existing_corr = db.scalar(
                    select(UserFoodCorrection).where(
                        UserFoodCorrection.user_id == user.id,
                        UserFoodCorrection.detected_label == item.detected_label.lower(),
                    )
                )
                if existing_corr:
                    existing_corr.corrected_food_id = food.id
                    existing_corr.preferred_portion_g = item.quantity_g
                    existing_corr.correction_count += 1
                else:
                    db.add(
                        UserFoodCorrection(
                            user_id=user.id,
                            detected_label=item.detected_label.lower(),
                            corrected_food_id=food.id,
                            preferred_portion_g=item.quantity_g,
                        )
                    )
        else:
            calc = {
                "calories": round(item.quantity_g * 1.5, 2),
                "protein_g": round(item.quantity_g * 0.05, 2),
                "carbs_g": round(item.quantity_g * 0.2, 2),
                "fat_g": round(item.quantity_g * 0.05, 2),
                "fibre_g": 1.0,
                "micronutrients": {},
            }

        db.add(
            MealItem(
                meal_id=meal.id,
                food_id=food.id if food else None,
                display_name=item.display_name,
                quantity_g=item.quantity_g,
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

    sync_today_schedule_item(
        db,
        user,
        activity_type="meal",
        new_status="done",
        title_hint=payload.meal_type if payload.meal_type != "other" else None,
        details_patch={"meal_id": meal.id, "meal_type": payload.meal_type},
        commit=False,
    )

    emit_event(
        db,
        event_type="MEAL_CONFIRMED",
        aggregate_type="meal",
        aggregate_id=meal.id,
        payload={
            "user_id": user.id,
            "meal_type": meal.meal_type,
            "calories": meal.total_calories,
            "protein_g": meal.total_protein_g,
            "evidence_id": payload.evidence_id,
        },
    )
    db.commit()
    db.refresh(meal)
    return meal
