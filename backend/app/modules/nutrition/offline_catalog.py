"""Offline-syncable food catalog builder and shared food summary serializer."""

import hashlib
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.densities import (
    DEFAULT_FOOD_DENSITY_G_PER_ML,
    DENSITY_SOURCE_ATTRIBUTION,
    FOOD_DENSITY_BY_CATEGORY,
    FOOD_DENSITY_OVERRIDES,
    HOUSEHOLD_UTENSIL_PRESETS,
    PIECE_WEIGHT_PRESETS_G,
)
from app.modules.nutrition.models import CookingYieldFactor, Food, FoodSource


def serialize_food_summary(
    food: Food, source: FoodSource, *, match_score: float | None = None
) -> dict[str, Any]:
    """Serialize a food row and its license source into compact search/offline summary."""
    n = food.nutrients
    payload: dict[str, Any] = {
        "id": food.id,
        "canonical_name": food.canonical_name,
        "category": food.category,
        "is_indian_dish": food.is_indian_dish,
        "nutrient_basis": food.nutrient_basis,
        "default_serving_g": food.default_serving_g,
        "density_g_per_ml": food.density_g_per_ml,
        "calories_per_100g": n.calories_per_100g if n else 0.0,
        "protein_g_per_100g": n.protein_g_per_100g if n else 0.0,
        "carbs_g_per_100g": n.carbs_g_per_100g if n else 0.0,
        "fat_g_per_100g": n.fat_g_per_100g if n else 0.0,
        "fibre_g_per_100g": n.fibre_g_per_100g if n else 0.0,
        "dietary_tags": list(food.dietary_tags or ()),
        "allergens": list(food.allergens or ()),
        "available_nutrients": list(food.available_nutrients or ()),
        "serving_options": (
            food.serving_options if food.serving_options else {"serving": food.default_serving_g}
        ),
        "verified": bool(food.verified),
        "moderation_status": food.moderation_status,
        "barcode": food.barcode,
        "source_code": source.code,
        "source_attribution": source.attribution,
        "aliases": [a.alias_name for a in food.aliases],
        "micronutrients_per_100g": dict(n.micronutrients_per_100g or {}) if n else {},
    }
    if match_score is not None:
        payload["match_score"] = match_score
    return payload


def build_offline_catalog(
    db: Session, *, viewer_user_id: str | None = None
) -> dict[str, Any]:
    """Build compact offline-syncable catalog excluding restricted/unlicensed sources."""
    seed_food_catalog(db)
    sources = db.scalars(
        select(FoodSource).where(FoodSource.commercial_allowed.is_(True)).order_by(FoodSource.code)
    ).all()
    vis = (
        and_(
            Food.moderation_status != "rejected",
            or_(Food.moderation_status == "approved", Food.created_by_user_id == viewer_user_id),
        )
        if viewer_user_id
        else (Food.moderation_status == "approved")
    )
    rows = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .options(selectinload(Food.nutrients), selectinload(Food.aliases))
        .where(
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            vis,
        )
        .order_by(Food.canonical_name)
    ).all()
    yields = db.scalars(select(CookingYieldFactor)).all()

    foods_out: list[dict[str, Any]] = []
    aliases_out: list[dict[str, str]] = []
    servings_out: dict[str, Any] = {}
    for food, src in rows:
        item = serialize_food_summary(food, src)
        foods_out.append(item)
        servings_out[food.id] = item["serving_options"]
        for alias in food.aliases:
            aliases_out.append(
                {
                    "food_id": food.id,
                    "alias_name": alias.alias_name,
                    "region_or_language": alias.region_or_language,
                }
            )

    digest = hashlib.sha256(
        "|".join(f"{f['id']}:{f['canonical_name']}" for f in foods_out).encode("utf-8")
    ).hexdigest()[:12]
    return {
        "version": f"v3-{len(foods_out)}-{digest}",
        "foods": foods_out,
        "aliases": aliases_out,
        "servings": servings_out,
        "yields": [
            {
                "ingredient_category": y.ingredient_category,
                "cooking_method": y.cooking_method,
                "raw_to_cooked_ratio": y.raw_to_cooked_ratio,
                "added_oil_factor_per_100g": y.added_oil_factor_per_100g,
            }
            for y in yields
        ],
        "densities": {
            "attribution": DENSITY_SOURCE_ATTRIBUTION,
            "default_g_per_ml": DEFAULT_FOOD_DENSITY_G_PER_ML,
            "by_category": dict(FOOD_DENSITY_BY_CATEGORY),
            "overrides": dict(FOOD_DENSITY_OVERRIDES),
            "utensils_ml": dict(HOUSEHOLD_UTENSIL_PRESETS),
            "pieces_g": dict(PIECE_WEIGHT_PRESETS_G),
        },
        "sources": [
            {
                "code": s.code,
                "name": s.name,
                "license_type": s.license_type,
                "commercial_allowed": s.commercial_allowed,
                "attribution": s.attribution,
            }
            for s in sources
        ],
    }
