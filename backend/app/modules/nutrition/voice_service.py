"""Database-backed voice and natural-language meal parsing service."""

from collections.abc import Mapping
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.densities import DENSITY_SOURCE_ATTRIBUTION
from app.modules.nutrition.models import Food, FoodSource
from app.modules.nutrition.utensils import get_user_utensil_volumes
from app.modules.nutrition.voice_parser import CatalogFoodEntry, parse_meal_text


def parse_meal_text_for_user(
    db: Session,
    user: User,
    *,
    text: str,
    language: str = "en-IN",
) -> dict[str, Any]:
    """Parse spoken or typed meal text against licensed catalog foods and user utensils."""
    seed_food_catalog(db)
    rows = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .options(selectinload(Food.nutrients), selectinload(Food.aliases))
        .where(
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            and_(
                Food.moderation_status != "rejected",
                or_(
                    Food.moderation_status == "approved",
                    Food.created_by_user_id == user.id,
                ),
            ),
        )
    ).all()

    entries: list[CatalogFoodEntry] = []
    source_attr_by_food: dict[str, str] = {}
    for food, src in rows:
        if food.nutrients is None:
            continue
        serv_opts = (
            dict(food.serving_options)
            if isinstance(food.serving_options, Mapping)
            else {}
        )
        entries.append(
            CatalogFoodEntry(
                food_id=food.id,
                canonical_name=food.canonical_name,
                category=food.category,
                default_serving_g=food.default_serving_g,
                density_g_per_ml=food.density_g_per_ml,
                nutrient_basis=food.nutrient_basis,
                calories_per_100g=food.nutrients.calories_per_100g,
                protein_g_per_100g=food.nutrients.protein_g_per_100g,
                carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
                fat_g_per_100g=food.nutrients.fat_g_per_100g,
                fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
                aliases=tuple(a.alias_name for a in food.aliases),
                serving_options=serv_opts,
            )
        )
        if src.attribution:
            source_attr_by_food[food.id] = src.attribution

    utensils = get_user_utensil_volumes(db, user.id)
    parsed = parse_meal_text(
        text, entries, custom_utensils=utensils, language=language
    )

    matched_attrs = list(
        dict.fromkeys(
            source_attr_by_food[item.food_id]
            for item in parsed.items
            if item.food_id and item.food_id in source_attr_by_food
        )
    )
    attribution = (
        f"{DENSITY_SOURCE_ATTRIBUTION}; " + "; ".join(matched_attrs)
        if matched_attrs
        else DENSITY_SOURCE_ATTRIBUTION
    )

    return {
        "raw_text": parsed.raw_text,
        "language": language,
        "parsed_items": [
            {
                "food_id": item.food_id,
                "canonical_name": item.food_name,
                "raw_segment": item.raw_segment,
                "grams": item.quantity_g,
                "quantity_g": item.quantity_g,
                "confidence_low_g": item.confidence_low_g,
                "confidence_high_g": item.confidence_high_g,
                "unit": item.unit,
                "quantity": item.quantity,
                "unit_basis": item.unit_basis,
                "match_confidence": item.match_confidence,
                "added_oil_g": item.added_oil_g,
                "calories": item.calories,
                "protein_g": item.protein_g,
                "carbs_g": item.carbs_g,
                "fat_g": item.fat_g,
                "fibre_g": item.fibre_g,
                "macros": {
                    "protein_g": item.protein_g,
                    "carbs_g": item.carbs_g,
                    "fat_g": item.fat_g,
                    "fibre_g": item.fibre_g,
                },
            }
            for item in parsed.items
        ],
        "unmatched_segments": list(parsed.unresolved_segments),
        "needs_confirmation": True,
        "attribution": attribution,
        "source_attributions": matched_attrs,
        "totals": {
            "calories": parsed.total_calories,
            "protein_g": parsed.total_protein_g,
            "carbs_g": parsed.total_carbs_g,
            "fat_g": parsed.total_fat_g,
            "fibre_g": parsed.total_fibre_g,
        },
    }
