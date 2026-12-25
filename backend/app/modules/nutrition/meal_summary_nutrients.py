"""24-nutrient daily aggregation bridge across MealItems, Food provenance, and Supplements."""

from collections.abc import Sequence
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.modules.nutrition.models import Food, Meal, SupplementAndFastingLog
from app.modules.nutrition.nutrient_analytics import (
    NutrientLogItem,
    NutrientSummaryReport,
    compute_24_nutrient_summary,
)

_OIL_MICROS_PER_100G: dict[str, float] = {
    "vitamin_e_mg": 14.0,
    "saturated_fat_g": 14.0,
    "mufa_g": 24.0,
    "pufa_g": 57.0,
}


def build_daily_nutrient_report(
    db: Session,
    *,
    meals: Sequence[Meal],
    supp_fast_logs: Sequence[SupplementAndFastingLog],
    targets: dict[str, float],
    biological_sex: str | None,
) -> tuple[NutrientSummaryReport, list[dict[str, Any]], list[str]]:
    """Aggregate today's MealItems and Supplements into a 24-nutrient report with TUL warnings."""
    food_ids = {
        str(it.food_id)
        for meal in meals
        for it in meal.items
        if it.food_id
    }
    foods_by_id: dict[str, Food] = {}
    if food_ids:
        for food in db.scalars(
            select(Food).options(selectinload(Food.nutrients)).where(Food.id.in_(food_ids))
        ).all():
            foods_by_id[food.id] = food

    log_items: list[NutrientLogItem] = []
    for meal in meals:
        if not meal.items:
            fallback_vals: dict[str, float] = {
                "energy_kcal": float(meal.total_calories),
                "protein_g": float(meal.total_protein_g),
                "carbs_g": float(meal.total_carbs_g),
                "fat_g": float(meal.total_fat_g),
                "fibre_g": float(meal.total_fibre_g),
                **{k: float(v) for k, v in (meal.micronutrients or {}).items() if v is not None},
            }
            log_items.append(
                NutrientLogItem(
                    display_name=f"{meal.meal_type.title()} Meal",
                    weight_g=100.0,
                    nutrients=fallback_vals,
                    available_nutrients=tuple(fallback_vals.keys()),
                )
            )
            continue

        for it in meal.items:
            food = foods_by_id.get(it.food_id) if it.food_id else None
            vals: dict[str, float] = {
                "energy_kcal": float(it.calories),
                "protein_g": float(it.protein_g),
                "carbs_g": float(it.carbs_g),
                "fat_g": float(it.fat_g),
                "fibre_g": float(it.fibre_g),
            }
            if food and food.nutrients:
                factor = max(0.0, float(it.quantity_g)) / 100.0
                for mk, mv in (food.nutrients.micronutrients_per_100g or {}).items():
                    if mv is not None:
                        vals[mk] = round(float(mv) * factor, 3)

            if it.added_oil_g and it.added_oil_g > 0:
                oil_factor = float(it.added_oil_g) / 100.0
                for mk, mv in _OIL_MICROS_PER_100G.items():
                    vals[mk] = round(vals.get(mk, 0.0) + (mv * oil_factor), 3)

            base_avail = tuple(food.available_nutrients or ()) if food is not None else ()
            avail = tuple(dict.fromkeys([*base_avail, *vals.keys()]))
            log_items.append(
                NutrientLogItem(
                    display_name=it.display_name,
                    weight_g=max(0.0, float(it.quantity_g)),
                    nutrients=vals,
                    available_nutrients=avail,
                )
            )

    for row in supp_fast_logs:
        if row.entry_kind != "supplement":
            continue
        supp_vals = {k: float(v) for k, v in (row.nutrients_json or {}).items() if v is not None}
        log_items.append(
            NutrientLogItem(
                display_name=row.name,
                weight_g=0.0,
                nutrients=supp_vals,
                available_nutrients=tuple(supp_vals.keys()),
                is_supplement=True,
            )
        )

    report = compute_24_nutrient_summary(
        log_items, targets=targets, biological_sex=biological_sex
    )

    detail_rows: list[dict[str, Any]] = []
    tul_warnings: list[str] = []
    for entry in report.nutrients:
        available = entry.status != "not_available"
        remaining = (
            max(0.0, round(entry.target - entry.consumed, 2))
            if (entry.consumed is not None and entry.target is not None)
            else None
        )
        if entry.tul_warning:
            tul_warnings.append(f"{entry.label}: {entry.tul_warning}")
        detail_rows.append(
            {
                "key": entry.key,
                "label": entry.label,
                "category": entry.category,
                "unit": entry.unit,
                "available": available,
                "status": entry.status,
                "intake": entry.consumed,
                "consumed": entry.consumed,
                "target": entry.target,
                "pct_of_target": entry.pct_of_target,
                "remaining": remaining,
                "measured_coverage_pct": entry.measured_coverage_pct,
                "tul_limit": entry.tul_limit,
                "tul_warning": entry.tul_warning,
                "explanation": entry.explanation,
                "top_contributors": [
                    {
                        "display_name": c.display_name,
                        "amount": c.amount,
                        "unit": c.unit,
                        "share_pct": c.share_pct,
                    }
                    for c in entry.top_contributors
                ],
                "source": "ICMR-NIN 2024 / USDA",
                "confidence": "not_available" if not available else "estimated_from_logged_meals",
            }
        )

    for row in supp_fast_logs:
        if row.entry_kind == "supplement" and row.tul_warning and not any(
            row.tul_warning in w for w in tul_warnings
        ):
            tul_warnings.append(f"{row.name}: {row.tul_warning}")

    return report, detail_rows, tul_warnings
