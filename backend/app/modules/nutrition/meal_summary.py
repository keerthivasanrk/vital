"""Daily nutrition summary and preference-aware meal recommendations."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso, user_local_day_bounds
from app.modules.health.engine import select_micronutrient_reference
from app.modules.health.models import HealthTarget
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.nutrition.meal_history import get_nutrition_history
from app.modules.nutrition.meal_summary_nutrients import build_daily_nutrient_report
from app.modules.nutrition.models import Meal, SupplementAndFastingLog

__all__ = [
    "get_daily_nutrition_summary",
    "get_nutrition_history",
    "recommend_meals",
]


def get_daily_nutrition_summary(db: Session, user: User) -> dict[str, Any]:
    """Summarize today's macros, adherence, 24-nutrient provenance, TUL warnings, and fasting."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    no_numbers_mode = bool(settings and settings.no_numbers_mode)

    today, start_dt, end_dt = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    meals = db.scalars(
        select(Meal)
        .options(selectinload(Meal.items))
        .where(Meal.user_id == user.id, Meal.logged_at >= start_dt, Meal.logged_at <= end_dt)
        .order_by(Meal.logged_at.asc())
    ).all()
    supp_fast_logs = db.scalars(
        select(SupplementAndFastingLog).where(
            SupplementAndFastingLog.user_id == user.id,
            SupplementAndFastingLog.logged_at >= start_dt,
            SupplementAndFastingLog.logged_at <= end_dt,
        )
    ).all()
    target = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )

    consumed_kcal = round(sum(m.total_calories for m in meals), 1)
    consumed_p = round(sum(m.total_protein_g for m in meals), 1)
    consumed_c = round(sum(m.total_carbs_g for m in meals), 1)
    consumed_f = round(sum(m.total_fat_g for m in meals), 1)
    consumed_fib = round(sum(m.total_fibre_g for m in meals), 1)

    target_kcal = target.calorie_target_kcal if target else 2000
    target_p = target.protein_g if target else 120
    target_c = target.carbs_g if target else 220
    target_f = target.fat_g if target else 65
    target_fib = target.fibre_g if target else 30

    bio_sex = profile.biological_sex if profile else None
    micro_targets = (
        dict(target.micronutrient_targets)
        if target and target.micronutrient_targets
        else select_micronutrient_reference(bio_sex)
    )
    all_targets: dict[str, float] = {
        "calories": float(target_kcal),
        "protein_g": float(target_p),
        "carbs_g": float(target_c),
        "fat_g": float(target_f),
        "fibre_g": float(target_fib),
        **{k: float(v) for k, v in micro_targets.items() if v is not None},
    }

    report, micronutrients_detail, tul_warnings = build_daily_nutrient_report(
        db,
        meals=meals,
        supp_fast_logs=supp_fast_logs,
        targets=all_targets,
        biological_sex=bio_sex,
    )

    meal_breakdown: dict[str, list[dict[str, Any]]] = {
        "breakfast": [],
        "lunch": [],
        "snack": [],
        "dinner": [],
        "other": [],
    }
    for m in meals:
        bucket = m.meal_type if m.meal_type in meal_breakdown else "other"
        meal_breakdown[bucket].append(
            {
                "id": m.id,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "input_method": m.input_method,
                "is_fasting_day": bool(m.is_fasting_day),
                "logged_at": format_utc_iso(m.logged_at),
            }
        )

    calorie_range = (
        {
            "min": target.calorie_range_min,
            "max": target.calorie_range_max,
            "unit": "kcal/day",
        }
        if not no_numbers_mode
        and target is not None
        and target.calorie_range_min is not None
        and target.calorie_range_max is not None
        else None
    )
    total_tracked = len(report.nutrients) or 24
    unmeasured_count = sum(1 for e in report.nutrients if e.status == "not_available")
    coverage_pct = round((report.measured_nutrient_count / total_tracked) * 100.0, 1)
    fasting_today = bool(
        any(m.is_fasting_day for m in meals)
        or any(s.entry_kind == "fasting" for s in supp_fast_logs)
    )

    return {
        "date": str(today),
        "meal_count": len(meals),
        "calories": consumed_kcal,
        "protein_g": consumed_p,
        "carbs_g": consumed_c,
        "fat_g": consumed_f,
        "fibre_g": consumed_fib,
        "consumed": {
            "calories": consumed_kcal,
            "protein_g": consumed_p,
            "carbs_g": consumed_c,
            "fat_g": consumed_f,
            "fibre_g": consumed_fib,
        },
        "targets": {
            "calories": target_kcal,
            "protein_g": target_p,
            "carbs_g": target_c,
            "fat_g": target_f,
            "fibre_g": target_fib,
        },
        "remaining": {
            "calories": max(0.0, round(target_kcal - consumed_kcal, 1)),
            "protein_g": max(0.0, round(target_p - consumed_p, 1)),
            "carbs_g": max(0.0, round(target_c - consumed_c, 1)),
            "fat_g": max(0.0, round(target_f - consumed_f, 1)),
        },
        "adherence": {
            "calories_pct": round((consumed_kcal / target_kcal) * 100.0, 1) if target_kcal > 0 else 0.0,
            "protein_pct": round((consumed_p / target_p) * 100.0, 1) if target_p > 0 else 0.0,
            "carbs_pct": round((consumed_c / target_c) * 100.0, 1) if target_c > 0 else 0.0,
            "fat_pct": round((consumed_f / target_f) * 100.0, 1) if target_f > 0 else 0.0,
            "fibre_pct": round((consumed_fib / target_fib) * 100.0, 1) if target_fib > 0 else 0.0,
        },
        "calorie_range": calorie_range,
        "no_numbers_mode": no_numbers_mode,
        "measured_coverage_pct": coverage_pct,
        "unmeasured_nutrients_count": unmeasured_count,
        "has_tul_warnings": bool(tul_warnings),
        "tul_warnings": tul_warnings,
        "fasting_today": fasting_today,
        "summary_notice": report.summary_notice,
        "meal_breakdown": meal_breakdown,
        "micronutrients_detail": micronutrients_detail,
        "single_day_disclaimer": report.disclaimer,
        "meals": [
            {
                "id": m.id,
                "meal_type": m.meal_type,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "input_method": m.input_method,
                "logged_at": format_utc_iso(m.logged_at),
            }
            for m in meals
        ],
    }


def recommend_meals(db: Session, user: User) -> dict[str, Any]:
    """Recommend preference-filtered meal options ranked against remaining protein and calories."""
    summary = get_daily_nutrition_summary(db, user)
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    restrictions = [r.lower() for r in (prefs.dietary_restrictions if prefs else [])]
    pattern = (prefs.dietary_pattern or "").strip().lower() if prefs and prefs.dietary_pattern else ""
    rem_p = summary["remaining"]["protein_g"]
    rem_kcal = summary["remaining"]["calories"]

    options = [
        {"title": "Paneer Bhurji + 2 Whole Wheat Rotis + Curd", "protein_g": 34, "calories": 540, "tags": ["vegetarian", "indian", "jain"], "prep_minutes": 20},
        {"title": "Grilled Chicken Breast + Dal Tadka + Steamed Rice", "protein_g": 44, "calories": 580, "tags": ["non_veg", "high_protein", "indian"], "prep_minutes": 25},
        {"title": "Moong Dal Chilla (3) + Mint Chutney + Curd Bowl", "protein_g": 26, "calories": 420, "tags": ["vegetarian", "indian", "budget_friendly", "jain"], "prep_minutes": 15},
        {"title": "Boiled Eggs (3) + Oats & Banana Bowl", "protein_g": 28, "calories": 460, "tags": ["eggitarian", "quick"], "prep_minutes": 10},
    ]

    is_veg_or_plant = pattern in {"vegetarian", "vegan", "jain"} or any(
        tag in restrictions for tag in ("vegetarian", "vegan", "jain")
    )
    is_egg_free = pattern in {"vegan", "jain"} or any(
        tag in restrictions for tag in ("vegan", "jain", "no_eggs")
    )
    is_jain = pattern == "jain" or "jain" in restrictions
    if is_veg_or_plant:
        options = [o for o in options if "non_veg" not in o["tags"]]
    if is_egg_free:
        options = [o for o in options if "eggitarian" not in o["tags"]]
    if is_jain:
        options = [o for o in options if "jain" in o["tags"]]

    ranked = sorted(
        options,
        key=lambda o: abs(o["protein_g"] - min(rem_p, 45)) + (0.05 * max(0.0, o["calories"] - rem_kcal)),
    )[:3]
    return {
        "remaining_protein_g": rem_p,
        "remaining_calories": rem_kcal,
        "suggestions": ranked,
        "guidance": "Suggestions align with your remaining targets and preferences—you choose what fits your day.",
    }
