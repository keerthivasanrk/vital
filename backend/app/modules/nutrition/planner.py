"""Deterministic Next-Meal Suggestions respecting dietary patterns, allergies, and no-numbers mode."""

from typing import Any

from sqlalchemy.orm import Session

from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.meal_summary import get_daily_nutrition_summary
from app.modules.nutrition.planner_candidates import load_eligible_candidates
from app.modules.nutrition.planner_filters import (
    PlannerCandidate,
    UserNutritionContext,
    infer_meal_slot,
    load_user_nutrition_context,
)


def _format_why_this_fits(
    cand: PlannerCandidate,
    *,
    ctx: UserNutritionContext,
    active_slot: str,
) -> str:
    if ctx.no_numbers_mode:
        parts = [f"Balanced {active_slot} choice aligned with your food preferences"]
        if ctx.fasting_active and ("fasting_navratri" in cand.dietary_tags or "fasting" in cand.dietary_tags):
            parts.append("and fasting rhythm")
        elif ctx.conservative_mode:
            parts.append("with gentle, steady nourishment")
        elif cand.protein_g >= 12.0:
            parts.append("offering steady protein and lasting fullness")
        else:
            parts.append("with easy everyday prep")
        return " ".join(parts) + "."

    cal = round(cand.calories)
    prot = round(cand.protein_g, 1)
    if ctx.fasting_active and ("fasting_navratri" in cand.dietary_tags or "fasting" in cand.dietary_tags):
        return f"Fasting-friendly {active_slot} pick ({prot} g protein, {cal} kcal) ready in ~{cand.prep_minutes} min."
    return f"Fits your {active_slot} rhythm with {prot} g protein (~{cal} kcal) in {cand.prep_minutes} min."


def _score_candidate(
    cand: PlannerCandidate,
    *,
    active_slot: str,
    rem_kcal: float,
    rem_protein: float,
    ctx: UserNutritionContext,
) -> tuple[Any, ...]:
    slot_penalty = 0 if active_slot in cand.meal_slots else 1
    kind_penalty = 0 if cand.kind == "recipe" else 1
    target_meal_kcal = min(max(240.0, rem_kcal * 0.50), 620.0) if rem_kcal > 80.0 else 320.0
    protein_density = (cand.protein_g / max(cand.calories, 50.0)) * 100.0
    if ctx.kidney_care and cand.protein_g > 32.0:
        protein_density *= 0.4
    cal_diff = abs(cand.calories - target_meal_kcal) / 120.0
    protein_gap = abs(cand.protein_g - min(max(rem_protein * 0.45, 12.0), 35.0)) / 10.0
    fasting_boost = 0 if (ctx.fasting_active and "fasting_navratri" in cand.dietary_tags) else 1
    score = cal_diff + protein_gap - (0.35 * protein_density)
    return (slot_penalty, fasting_boost, kind_penalty, round(score, 4), cand.title.lower(), cand.option_id)


def get_next_meal_suggestions(
    db: Session, user: User, slot: str | None = None
) -> dict[str, Any]:
    """Return 3 deterministic, allergen-safe, commercially licensed best-fit meal options."""
    seed_food_catalog(db)
    summary = get_daily_nutrition_summary(db, user)
    ctx = load_user_nutrition_context(
        db,
        user,
        fasting_today=bool(summary.get("fasting_today")),
    )
    active_slot = (
        slot.strip().lower()
        if slot and slot.strip()
        else infer_meal_slot(ctx.timezone, ctx.typical_meal_times)
    )
    candidates = load_eligible_candidates(db, ctx)

    rem_kcal = float(summary["remaining"]["calories"])
    rem_protein = float(summary["remaining"]["protein_g"])
    ranked = sorted(
        candidates,
        key=lambda c: _score_candidate(
            c,
            active_slot=active_slot,
            rem_kcal=rem_kcal,
            rem_protein=rem_protein,
            ctx=ctx,
        ),
    )

    picked: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    for cand in ranked:
        key = cand.title.strip().lower()
        if key in seen_titles:
            continue
        seen_titles.add(key)
        picked.append(
            {
                "option_id": cand.option_id,
                "kind": cand.kind,
                "food_id": cand.food_id,
                "recipe_id": cand.recipe_id,
                "title": cand.title,
                "slot": active_slot,
                "serving_label": cand.serving_label,
                "calories": cand.calories,
                "protein_g": cand.protein_g,
                "carbs_g": cand.carbs_g,
                "fat_g": cand.fat_g,
                "fibre_g": cand.fibre_g,
                "why_this_fits": _format_why_this_fits(cand, ctx=ctx, active_slot=active_slot),
                "prep_minutes": cand.prep_minutes,
                "dietary_tags": list(cand.dietary_tags),
            }
        )
        if len(picked) == 3:
            break

    return {
        "headline": "Best-fit options for today",
        "slot": active_slot,
        "no_numbers_mode": ctx.no_numbers_mode,
        "conservative_mode": ctx.conservative_mode,
        "remaining": None if ctx.no_numbers_mode else summary["remaining"],
        "options": picked,
    }
