"""Meal plan serializer and categorized shopping list builder."""

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso
from app.modules.nutrition.models import Food, MealPlan, MealPlanItem, Recipe
from app.modules.nutrition.planner_filters import shopping_category_for_food_category

PLAN_SLOTS: Final[tuple[str, ...]] = ("breakfast", "lunch", "dinner")
SHOPPING_BUCKETS: Final[tuple[str, ...]] = (
    "Grains & Dals",
    "Dairy & Protein",
    "Produce",
    "Pantry & Fats",
)


def compute_shopping_list(db: Session, items: list[MealPlanItem]) -> dict[str, list[dict[str, Any]]]:
    """Expand MealPlanItems into 4 categorized grocery groups with servings, cost, and days."""
    grouped: dict[str, list[dict[str, Any]]] = {bucket: [] for bucket in SHOPPING_BUCKETS}
    agg: dict[tuple[str, str], dict[str, Any]] = {}

    recipe_ids = {str(it.recipe_id) for it in items if it.recipe_id}
    food_ids = {str(it.food_id) for it in items if it.food_id}
    recipes_by_id: dict[str, Recipe] = {}
    if recipe_ids:
        for rec in db.scalars(
            select(Recipe).options(selectinload(Recipe.ingredients)).where(Recipe.id.in_(recipe_ids))
        ).all():
            recipes_by_id[rec.id] = rec
            for ing in rec.ingredients:
                food_ids.add(ing.food_id)

    foods_by_id: dict[str, Food] = {}
    if food_ids:
        for food in db.scalars(select(Food).where(Food.id.in_(food_ids))).all():
            foods_by_id[food.id] = food

    def _add_entry(cat: str, name: str, servings: float, cost: int, day_idx: int) -> None:
        key = (cat, name)
        entry = agg.setdefault(
            key,
            {"item_name": name, "total_servings": 0.0, "estimated_cost_inr": 0, "days": set()},
        )
        entry["total_servings"] = round(entry["total_servings"] + servings, 2)
        entry["estimated_cost_inr"] += max(1, cost)
        entry["days"].add(day_idx)

    for item in items:
        recipe = recipes_by_id.get(item.recipe_id) if item.recipe_id else None
        if recipe and recipe.ingredients:
            ings = [ing for ing in recipe.ingredients if ing.food_id in foods_by_id]
            per_ing_cost = max(1, round(item.estimated_cost_inr / max(1, len(ings))))
            for ing in ings:
                food = foods_by_id[ing.food_id]
                cat = shopping_category_for_food_category(food.category)
                srv = round(
                    max(0.25, ing.weight_g / max(20.0, float(food.default_serving_g or 100.0))), 2
                )
                _add_entry(cat, food.canonical_name, srv, per_ing_cost, item.day_index)
            continue

        food = foods_by_id.get(item.food_id) if item.food_id else None
        cat = shopping_category_for_food_category(food.category if food else "composite")
        name = food.canonical_name if food else item.title
        _add_entry(cat, name, 1.0, item.estimated_cost_inr, item.day_index)

    for (cat, _), data in sorted(agg.items(), key=lambda pair: (pair[0][0], pair[0][1].lower())):
        grouped[cat].append(
            {
                "item_name": data["item_name"],
                "total_servings": data["total_servings"],
                "estimated_cost_inr": data["estimated_cost_inr"],
                "days": sorted(data["days"]),
            }
        )
    return grouped


def serialize_meal_plan(
    db: Session, plan: MealPlan, *, swapped_item_id: str | None = None
) -> dict[str, Any]:
    """Serialize MealPlan, ordered items, total INR cost, and regenerated shopping list."""
    slot_rank = {s: idx for idx, s in enumerate(PLAN_SLOTS)}
    ordered_items = sorted(plan.items, key=lambda it: (it.day_index, slot_rank.get(it.slot, 9), it.title))
    shopping_list = compute_shopping_list(db, ordered_items)
    payload: dict[str, Any] = {
        "id": plan.id,
        "week_start_date": str(plan.week_start_date),
        "dietary_pattern": plan.dietary_pattern,
        "budget_inr_per_day": plan.budget_inr_per_day,
        "max_prep_minutes": plan.max_prep_minutes,
        "total_estimated_cost_inr": sum(it.estimated_cost_inr for it in ordered_items),
        "created_at": format_utc_iso(plan.created_at),
        "items": [
            {
                "id": it.id,
                "day_index": it.day_index,
                "slot": it.slot,
                "title": it.title,
                "food_id": it.food_id,
                "recipe_id": it.recipe_id,
                "calories": it.calories,
                "protein_g": it.protein_g,
                "carbs_g": it.carbs_g,
                "fat_g": it.fat_g,
                "prep_minutes": it.prep_minutes,
                "estimated_cost_inr": it.estimated_cost_inr,
                "swapped_from": it.swapped_from,
            }
            for it in ordered_items
        ],
        "shopping_list": shopping_list,
    }
    if swapped_item_id is not None:
        payload["swapped_item_id"] = swapped_item_id
    return payload
