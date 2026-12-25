"""Eligible food and curated recipe candidate loader for meal planning."""

from typing import Final

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.errors import VitalAppError
from app.modules.nutrition.models import Food, FoodSource, Recipe
from app.modules.nutrition.planner_filters import (
    PlannerCandidate,
    UserNutritionContext,
    item_matches_context,
)

_DEFAULT_SLOTS_BY_CAT: Final[dict[str, tuple[str, ...]]] = {
    "grains": ("breakfast", "lunch", "dinner"),
    "legumes": ("lunch", "dinner"),
    "dairy": ("breakfast", "snack"),
    "eggs": ("breakfast", "lunch"),
    "poultry": ("lunch", "dinner"),
    "seafood": ("lunch", "dinner"),
    "vegetables": ("lunch", "dinner"),
    "fruits": ("breakfast", "snack"),
    "nuts_seeds": ("breakfast", "snack"),
    "fasting": ("breakfast", "lunch", "snack"),
    "snacks": ("snack",),
}
_RAW_STAPLE_SKIP: Final[frozenset[str]] = frozenset(
    {"Rolled Oats", "Sattu Powder", "Tata Sampann Unpolished Toor Dal"}
)


def food_is_licensed_and_approved(food: Food, src: FoodSource | None, *, ifct_allowed: bool) -> bool:
    """Return True only for active, approved, commercially allowed non-IFCT foods."""
    if src is None or not src.commercial_allowed:
        return False
    if src.code == "IFCT_2017" and not ifct_allowed:
        return False
    return bool(food.is_active and food.moderation_status == "approved" and food.nutrients is not None)


def _estimate_food_cost_and_prep(food: Food) -> tuple[int, int]:
    prep = 5 if food.category in {"dairy", "fruits", "nuts_seeds", "snacks"} else 15
    cost = 95 if food.category in {"poultry", "seafood"} else (60 if food.category == "dairy" else 40)
    return prep, cost


def load_eligible_candidates(db: Session, ctx: UserNutritionContext) -> list[PlannerCandidate]:
    """Load commercially licensed approved foods and curated recipes matching dietary & allergen rules."""
    ifct_allowed = bool(get_settings().ifct_commercial_license_verified)
    food_rows = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .options(selectinload(Food.nutrients))
        .where(
            Food.is_active.is_(True),
            Food.moderation_status == "approved",
            FoodSource.commercial_allowed.is_(True),
        )
    ).all()
    foods_by_id: dict[str, tuple[Food, FoodSource]] = {}
    candidates: list[PlannerCandidate] = []

    for food, src in food_rows:
        if not food_is_licensed_and_approved(food, src, ifct_allowed=ifct_allowed):
            continue
        foods_by_id[food.id] = (food, src)
        if food.nutrient_basis == "raw" and food.canonical_name in _RAW_STAPLE_SKIP:
            continue
        tags = {str(t).strip().lower() for t in (food.dietary_tags or ())}
        allergens = {str(a).strip().lower() for a in (food.allergens or ())}
        if not item_matches_context(tags, allergens, food.category, ctx):
            continue
        n = food.nutrients
        assert n is not None
        scale = max(25.0, float(food.default_serving_g or 100.0)) / 100.0
        prep, cost = _estimate_food_cost_and_prep(food)
        candidates.append(
            PlannerCandidate(
                option_id=f"food:{food.id}",
                kind="food",
                food_id=food.id,
                recipe_id=None,
                title=food.canonical_name,
                category=food.category,
                meal_slots=_DEFAULT_SLOTS_BY_CAT.get(food.category, ("lunch", "dinner")),
                serving_label=f"{round(food.default_serving_g)} g serving",
                calories=round(n.calories_per_100g * scale, 1),
                protein_g=round(n.protein_g_per_100g * scale, 1),
                carbs_g=round(n.carbs_g_per_100g * scale, 1),
                fat_g=round(n.fat_g_per_100g * scale, 1),
                fibre_g=round(n.fibre_g_per_100g * scale, 1),
                prep_minutes=prep,
                estimated_cost_inr=cost,
                dietary_tags=tuple(sorted(tags)),
                allergens=tuple(sorted(allergens)),
            )
        )

    recipes = db.scalars(
        select(Recipe).options(selectinload(Recipe.ingredients)).where(Recipe.is_curated_template.is_(True))
    ).all()
    for recipe in recipes:
        if not recipe.ingredients:
            continue
        ing_allergens: set[str] = set()
        all_ok = True
        for ing in recipe.ingredients:
            pair = foods_by_id.get(ing.food_id)
            if pair is None:
                all_ok = False
                break
            ing_allergens.update(str(a).strip().lower() for a in (pair[0].allergens or ()))
        if not all_ok:
            continue
        tags = {str(t).strip().lower() for t in (recipe.dietary_tags or ())}
        if not item_matches_context(tags, ing_allergens, "composite", ctx):
            continue
        summary = recipe.nutrition_summary or {}
        per_srv = summary.get("per_serving") or {}
        slots = tuple(str(s).lower() for s in (summary.get("meal_slots") or ("lunch", "dinner")))
        candidates.append(
            PlannerCandidate(
                option_id=f"recipe:{recipe.id}",
                kind="recipe",
                food_id=None,
                recipe_id=recipe.id,
                title=recipe.name,
                category="composite",
                meal_slots=slots,
                serving_label="1 serving",
                calories=round(float(per_srv.get("calories", 0.0)), 1),
                protein_g=round(float(per_srv.get("protein_g", 0.0)), 1),
                carbs_g=round(float(per_srv.get("carbs_g", 0.0)), 1),
                fat_g=round(float(per_srv.get("fat_g", 0.0)), 1),
                fibre_g=round(float(per_srv.get("fibre_g", 0.0)), 1),
                prep_minutes=int(recipe.prep_minutes or 20),
                estimated_cost_inr=int(summary.get("estimated_cost_inr") or 55),
                dietary_tags=tuple(sorted(tags)),
                allergens=tuple(sorted(ing_allergens)),
            )
        )
    return candidates


def resolve_swap_replacement(
    db: Session,
    ctx: UserNutritionContext,
    *,
    replacement_food_id: str | None,
    replacement_recipe_id: str | None,
    slot: str,
    old_title: str,
) -> PlannerCandidate:
    """Validate an explicit food/recipe replacement or pick next compatible alternative."""
    candidates = load_eligible_candidates(db, ctx)
    if replacement_recipe_id:
        match = next((c for c in candidates if c.recipe_id == replacement_recipe_id), None)
        if match is None:
            raise VitalAppError(
                status_code=404,
                error_code="replacement_recipe_unavailable",
                title="Replacement Recipe Unavailable",
                detail="Requested recipe was not found or conflicts with dietary/licensing constraints.",
            )
        return match

    if replacement_food_id:
        match = next((c for c in candidates if c.food_id == replacement_food_id), None)
        if match is not None:
            return match
        ifct_allowed = bool(get_settings().ifct_commercial_license_verified)
        row = db.execute(
            select(Food, FoodSource)
            .join(FoodSource, Food.source_id == FoodSource.id)
            .options(selectinload(Food.nutrients))
            .where(Food.id == replacement_food_id)
        ).first()
        if row is None or not food_is_licensed_and_approved(
            row[0], row[1], ifct_allowed=ifct_allowed
        ):
            raise VitalAppError(
                status_code=404,
                error_code="replacement_food_unavailable",
                title="Replacement Food Unavailable",
                detail="Requested food is unavailable or not commercially licensed.",
            )
        food = row[0]
        tags = {str(t).lower() for t in (food.dietary_tags or ())}
        allergens = {str(a).lower() for a in (food.allergens or ())}
        if not item_matches_context(tags, allergens, food.category, ctx, strict_fasting=False):
            raise VitalAppError(
                status_code=422,
                error_code="replacement_incompatible",
                title="Incompatible Replacement",
                detail="Replacement conflicts with your dietary preferences or allergens.",
            )
        scale = max(25.0, float(food.default_serving_g or 100.0)) / 100.0
        n = food.nutrients
        assert n is not None
        return PlannerCandidate(
            option_id=f"food:{food.id}",
            kind="food",
            food_id=food.id,
            recipe_id=None,
            title=food.canonical_name,
            category=food.category,
            meal_slots=(slot,),
            serving_label=f"{round(food.default_serving_g)} g serving",
            calories=round(n.calories_per_100g * scale, 1),
            protein_g=round(n.protein_g_per_100g * scale, 1),
            carbs_g=round(n.carbs_g_per_100g * scale, 1),
            fat_g=round(n.fat_g_per_100g * scale, 1),
            fibre_g=round(n.fibre_g_per_100g * scale, 1),
            prep_minutes=10,
            estimated_cost_inr=45,
            dietary_tags=tuple(sorted(tags)),
            allergens=tuple(sorted(allergens)),
        )

    alt = next((c for c in candidates if slot in c.meal_slots and c.title != old_title), None) or next(
        (c for c in candidates if c.title != old_title), None
    )
    if alt is None:
        raise VitalAppError(
            status_code=422,
            error_code="no_swap_alternative",
            title="No Alternative Found",
            detail="No compatible alternative item available for swapping.",
        )
    return alt

