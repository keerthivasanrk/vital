"""7-Day deterministic Meal Plan generator and slot swap workflows."""

from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import user_local_day_bounds
from app.core.errors import VitalAppError
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.models import MealPlan, MealPlanItem
from app.modules.nutrition.planner_candidates import (
    load_eligible_candidates,
    resolve_swap_replacement,
)
from app.modules.nutrition.planner_filters import (
    PlannerCandidate,
    load_user_nutrition_context,
)
from app.modules.nutrition.planner_shopping import PLAN_SLOTS, serialize_meal_plan


def _pick_slot_pool(
    candidates: list[PlannerCandidate],
    *,
    slot: str,
    max_prep: int,
    max_slot_cost: int | None,
) -> list[PlannerCandidate]:
    def _sort_pool(pool: list[PlannerCandidate]) -> list[PlannerCandidate]:
        return sorted(
            pool,
            key=lambda c: (0 if c.kind == "recipe" else 1, c.prep_minutes, -c.protein_g, c.title.lower()),
        )

    tiers = (
        lambda c: slot in c.meal_slots
        and c.prep_minutes <= max_prep
        and (max_slot_cost is None or c.estimated_cost_inr <= max_slot_cost),
        lambda c: slot in c.meal_slots and c.prep_minutes <= max_prep,
        lambda c: slot in c.meal_slots,
        lambda c: c.prep_minutes <= max_prep,
        lambda _c: True,
    )
    for pred in tiers:
        matched = [c for c in candidates if pred(c)]
        if matched:
            return _sort_pool(matched)
    return []


def get_or_generate_meal_plan(
    db: Session,
    user: User,
    *,
    force_regenerate: bool = False,
    dietary_pattern: str | None = None,
    budget_inr_per_day: int | None = None,
    max_prep_minutes: int | None = None,
) -> dict[str, Any]:
    """Fetch user's active 7-day plan or deterministically generate 21 slot-varied meals."""
    seed_food_catalog(db)
    ctx = load_user_nutrition_context(
        db, user, dietary_pattern_override=dietary_pattern, budget_override=budget_inr_per_day
    )
    today, _, _ = user_local_day_bounds(ctx.timezone)
    week_start = today - timedelta(days=today.weekday())

    if not force_regenerate:
        existing = db.scalar(
            select(MealPlan)
            .options(selectinload(MealPlan.items))
            .where(MealPlan.user_id == user.id)
            .order_by(MealPlan.created_at.desc())
        )
        if existing is not None:
            return serialize_meal_plan(db, existing)

    require_health_consent(db, user.id)
    candidates = load_eligible_candidates(db, ctx)
    if not candidates:
        raise VitalAppError(
            status_code=422,
            error_code="no_compatible_foods",
            title="No Compatible Foods",
            detail="No licensed foods match the active dietary and allergen constraints.",
        )

    eff_prep = max_prep_minutes if max_prep_minutes is not None else 30
    eff_budget = ctx.budget_inr_per_day
    max_slot_cost = max(35, round(eff_budget * 0.45)) if eff_budget else None

    for old_plan in db.scalars(
        select(MealPlan).where(MealPlan.user_id == user.id, MealPlan.week_start_date == week_start)
    ).all():
        db.delete(old_plan)
    db.flush()

    plan = MealPlan(
        user_id=user.id,
        week_start_date=week_start,
        dietary_pattern=ctx.dietary_pattern or None,
        budget_inr_per_day=eff_budget,
        max_prep_minutes=eff_prep,
        preferences={"excluded_allergens": sorted(ctx.excluded_allergens)},
    )
    db.add(plan)
    db.flush()

    slot_pools = {
        slot: _pick_slot_pool(candidates, slot=slot, max_prep=eff_prep, max_slot_cost=max_slot_cost)
        for slot in PLAN_SLOTS
    }
    plan_items: list[MealPlanItem] = []
    for day_idx in range(7):
        for slot_idx, slot in enumerate(PLAN_SLOTS):
            pool = slot_pools[slot]
            chosen = pool[(day_idx + slot_idx) % len(pool)]
            plan_items.append(
                MealPlanItem(
                    meal_plan_id=plan.id,
                    day_index=day_idx,
                    slot=slot,
                    title=chosen.title,
                    food_id=chosen.food_id,
                    recipe_id=chosen.recipe_id,
                    calories=chosen.calories,
                    protein_g=chosen.protein_g,
                    carbs_g=chosen.carbs_g,
                    fat_g=chosen.fat_g,
                    prep_minutes=chosen.prep_minutes,
                    estimated_cost_inr=chosen.estimated_cost_inr,
                )
            )
    db.add_all(plan_items)
    db.commit()
    db.refresh(plan)
    return serialize_meal_plan(db, plan)


def swap_meal_plan_item(
    db: Session,
    user: User,
    *,
    item_id: str,
    replacement_food_id: str | None = None,
    replacement_recipe_id: str | None = None,
) -> dict[str, Any]:
    """Swap an owned MealPlanItem, recording swapped_from lineage and regenerating shopping_list."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)

    item = db.scalar(
        select(MealPlanItem)
        .join(MealPlan, MealPlanItem.meal_plan_id == MealPlan.id)
        .where(MealPlanItem.id == item_id, MealPlan.user_id == user.id)
    )
    if item is None:
        raise VitalAppError(
            status_code=404,
            error_code="meal_plan_item_not_found",
            title="Meal Plan Item Not Found",
            detail="Meal plan item not found.",
        )

    plan = db.scalar(
        select(MealPlan).options(selectinload(MealPlan.items)).where(MealPlan.id == item.meal_plan_id)
    )
    assert plan is not None
    ctx = load_user_nutrition_context(
        db,
        user,
        dietary_pattern_override=plan.dietary_pattern,
        budget_override=plan.budget_inr_per_day,
    )
    replacement = resolve_swap_replacement(
        db,
        ctx,
        replacement_food_id=replacement_food_id,
        replacement_recipe_id=replacement_recipe_id,
        slot=item.slot,
        old_title=item.title,
    )
    item.swapped_from = item.title
    item.title = replacement.title
    item.food_id = replacement.food_id
    item.recipe_id = replacement.recipe_id
    item.calories = replacement.calories
    item.protein_g = replacement.protein_g
    item.carbs_g = replacement.carbs_g
    item.fat_g = replacement.fat_g
    item.prep_minutes = replacement.prep_minutes
    item.estimated_cost_inr = replacement.estimated_cost_inr
    db.commit()
    db.refresh(plan)
    return serialize_meal_plan(db, plan, swapped_item_id=item.id)
