"""Licensed multi-source food catalog seeding (125 foods, 6 yields, 12 composite recipes)."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import new_uuid
from app.modules.nutrition.models import (
    CookingYieldFactor,
    Food,
    FoodAlias,
    FoodNutrient,
    FoodSource,
    Recipe,
    RecipeIngredient,
)
from app.modules.nutrition.recipe_math import compute_recipe_totals
from app.modules.nutrition.seed_data import (
    ALL_COMPOSITE_RECIPES,
    ALL_SEED_FOODS,
    CANONICAL_FOOD_SOURCES,
    CANONICAL_YIELD_FACTORS,
    SeedFoodSpec,
)


def _is_catalog_current(db: Session, *, ifct_allowed: bool) -> bool:
    sources = {s.code: s for s in db.scalars(select(FoodSource)).all()}
    if len(sources) < len(CANONICAL_FOOD_SOURCES):
        return False
    ifct = sources.get("IFCT_2017")
    if ifct is None or ifct.commercial_allowed != ifct_allowed:
        return False
    yield_count = db.scalar(select(func.count(CookingYieldFactor.id))) or 0
    recipe_count = db.scalar(
        select(func.count(Recipe.id)).where(
            Recipe.is_curated_template.is_(True), Recipe.user_id.is_(None)
        )
    ) or 0
    if yield_count < len(CANONICAL_YIELD_FACTORS) or recipe_count < len(ALL_COMPOSITE_RECIPES):
        return False
    legacy_rice = db.scalar(select(Food).where(Food.canonical_name == "Cooked White Rice"))
    last_seed = db.scalar(
        select(Food.id).where(Food.canonical_name == ALL_SEED_FOODS[-1].canonical_name)
    )
    return bool(legacy_rice and legacy_rice.available_nutrients and last_seed)


def _upsert_sources(db: Session, *, ifct_allowed: bool) -> dict[str, FoodSource]:
    existing = {s.code: s for s in db.scalars(select(FoodSource)).all()}
    for spec in CANONICAL_FOOD_SOURCES:
        commercial = ifct_allowed if spec.code == "IFCT_2017" else spec.commercial_allowed
        row = existing.get(spec.code)
        if row is None:
            row = FoodSource(
                id=new_uuid(),
                code=spec.code,
                name=spec.name,
                license_type=spec.license_type,
                commercial_allowed=commercial,
                attribution=spec.attribution,
            )
            db.add(row)
            existing[spec.code] = row
        else:
            row.name = spec.name
            row.license_type = spec.license_type
            row.commercial_allowed = commercial
            row.attribution = spec.attribution
    db.flush()
    return existing


def _upsert_yield_factors(db: Session) -> None:
    existing = {
        (y.ingredient_category, y.cooking_method): y
        for y in db.scalars(select(CookingYieldFactor)).all()
    }
    for spec in CANONICAL_YIELD_FACTORS:
        key = (spec.ingredient_category, spec.cooking_method)
        row = existing.get(key)
        if row is None:
            db.add(
                CookingYieldFactor(
                    ingredient_category=spec.ingredient_category,
                    cooking_method=spec.cooking_method,
                    raw_to_cooked_ratio=spec.raw_to_cooked_ratio,
                    added_oil_factor_per_100g=spec.added_oil_factor_per_100g,
                )
            )
        else:
            row.raw_to_cooked_ratio = spec.raw_to_cooked_ratio
            row.added_oil_factor_per_100g = spec.added_oil_factor_per_100g
    db.flush()


def _sync_food_nutrients(db: Session, food: Food, spec: SeedFoodSpec) -> None:
    if food.nutrients is None:
        db.add(
            FoodNutrient(
                food_id=food.id,
                calories_per_100g=spec.calories_per_100g,
                protein_g_per_100g=spec.protein_g_per_100g,
                carbs_g_per_100g=spec.carbs_g_per_100g,
                fat_g_per_100g=spec.fat_g_per_100g,
                fibre_g_per_100g=spec.fibre_g_per_100g,
                micronutrients_per_100g=dict(spec.micronutrients_per_100g),
            )
        )
        return
    food.nutrients.calories_per_100g = spec.calories_per_100g
    food.nutrients.protein_g_per_100g = spec.protein_g_per_100g
    food.nutrients.carbs_g_per_100g = spec.carbs_g_per_100g
    food.nutrients.fat_g_per_100g = spec.fat_g_per_100g
    food.nutrients.fibre_g_per_100g = spec.fibre_g_per_100g
    food.nutrients.micronutrients_per_100g = dict(spec.micronutrients_per_100g)


def _upsert_foods(db: Session, sources: dict[str, FoodSource]) -> dict[str, Food]:
    existing_foods = db.scalars(
        select(Food).options(selectinload(Food.nutrients), selectinload(Food.aliases))
    ).all()
    by_name = {f.canonical_name: f for f in existing_foods}
    used_barcodes = {f.barcode: f.canonical_name for f in existing_foods if f.barcode}

    for spec in ALL_SEED_FOODS:
        src_id = sources[spec.source_code].id
        food = by_name.get(spec.canonical_name)
        barcode_owner = used_barcodes.get(spec.barcode) if spec.barcode else None
        safe_barcode = (
            spec.barcode if (spec.barcode and barcode_owner in {None, spec.canonical_name}) else None
        )
        if safe_barcode:
            used_barcodes[safe_barcode] = spec.canonical_name

        if food is None:
            food = Food(
                id=new_uuid(),
                source_id=src_id,
                canonical_name=spec.canonical_name,
                category=spec.category,
                barcode=safe_barcode,
                is_indian_dish=spec.is_indian_dish,
                default_serving_g=spec.default_serving_g,
                density_g_per_ml=spec.density_g_per_ml,
                dietary_tags=list(spec.dietary_tags),
                allergens=list(spec.allergens),
                available_nutrients=list(spec.available_nutrients),
                serving_options=dict(spec.serving_options),
                nutrient_basis=spec.nutrient_basis,
                verified=spec.verified,
                moderation_status="approved",
                is_active=True,
            )
            db.add(food)
            by_name[spec.canonical_name] = food
        else:
            food.source_id = src_id
            food.category = spec.category
            food.is_indian_dish = spec.is_indian_dish
            food.default_serving_g = spec.default_serving_g
            food.density_g_per_ml = spec.density_g_per_ml
            food.dietary_tags = list(spec.dietary_tags)
            food.allergens = list(spec.allergens)
            food.available_nutrients = list(spec.available_nutrients)
            food.serving_options = dict(spec.serving_options)
            food.nutrient_basis = spec.nutrient_basis
            food.verified = spec.verified
            food.moderation_status = "approved"
            food.is_active = True
            if safe_barcode and not food.barcode:
                food.barcode = safe_barcode

        _sync_food_nutrients(db, food, spec)
        existing_aliases = {a.alias_name.strip().lower() for a in food.aliases}
        for alias in spec.aliases:
            if alias.strip().lower() not in existing_aliases:
                db.add(FoodAlias(food_id=food.id, alias_name=alias))
                existing_aliases.add(alias.strip().lower())
    db.flush()
    return by_name


def _upsert_composite_recipes(db: Session, foods_by_name: dict[str, Food]) -> None:
    existing_recipes = {
        r.name: r
        for r in db.scalars(
            select(Recipe)
            .options(selectinload(Recipe.ingredients))
            .where(Recipe.is_curated_template.is_(True), Recipe.user_id.is_(None))
        ).all()
    }
    for spec in ALL_COMPOSITE_RECIPES:
        recipe = existing_recipes.get(spec.name)
        if recipe is None:
            recipe = Recipe(id=new_uuid(), user_id=None, name=spec.name)
            db.add(recipe)
        else:
            for old_ing in list(recipe.ingredients):
                db.delete(old_ing)
        recipe.servings = spec.servings
        recipe.cooking_method = spec.cooking_method
        recipe.is_curated_template = True
        recipe.cooking_richness = spec.cooking_richness
        recipe.dietary_tags = list(spec.dietary_tags)
        recipe.prep_minutes = spec.prep_minutes
        db.flush()

        ing_rows = [
            RecipeIngredient(
                recipe_id=recipe.id,
                food_id=foods_by_name[ing.food_name].id,
                weight_g=ing.weight_g,
                is_raw_weight=ing.is_raw_weight,
                cooking_method=ing.cooking_method,
            )
            for ing in spec.ingredients
        ]
        db.add_all(ing_rows)
        db.flush()
        summary = compute_recipe_totals(db, ing_rows, spec.servings, spec.cooking_richness)
        for row_dict, ing_spec in zip(summary["ingredients"], spec.ingredients, strict=True):
            row_dict["unit"] = ing_spec.unit
            row_dict["quantity"] = ing_spec.quantity
        summary["template_key"] = spec.key
        summary["estimated_cost_inr"] = spec.estimated_cost_inr
        summary["meal_slots"] = list(spec.meal_slots)
        recipe.nutrition_summary = summary


def seed_food_catalog(db: Session) -> None:
    """Idempotently upsert licensed sources, yields, 125 foods, aliases, and 12 curated recipes."""
    ifct_allowed = bool(get_settings().ifct_commercial_license_verified)
    if _is_catalog_current(db, ifct_allowed=ifct_allowed):
        return
    sources = _upsert_sources(db, ifct_allowed=ifct_allowed)
    _upsert_yield_factors(db)
    foods_by_name = _upsert_foods(db, sources)
    _upsert_composite_recipes(db, foods_by_name)
    db.commit()


def search_foods(
    db: Session,
    query: str = "",
    limit: int = 20,
    *,
    dietary_tag: str | None = None,
    jain_only: bool = False,
    fasting_ok: bool = False,
    viewer_user_id: str | None = None,
) -> list[dict[str, Any]]:
    """Ranked food search delegating to nutrition.search with optional dietary/fasting filters."""
    from app.modules.nutrition.search import search_foods_ranked

    return search_foods_ranked(
        db, query=query, dietary_filter=dietary_tag, jain_safe=jain_only,
        fasting_only=fasting_ok, limit=limit, viewer_user_id=viewer_user_id,
    )
