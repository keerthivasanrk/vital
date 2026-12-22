"""Daily nutrition summary, meal recommendations, and IANA timezone-aware history bucketing."""

from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import (
    InvalidTimezoneError,
    ensure_utc,
    format_utc_iso,
    user_local_day_bounds,
    utcnow,
    validate_iana_timezone,
)
from app.modules.health.engine import ADULT_MICRONUTRIENT_REFERENCE
from app.modules.health.models import HealthTarget
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.models import Meal

_MICRO_META: dict[str, tuple[str, str, str]] = {
    "vitamin_a_mcg": ("Vitamin A", "vitamins", "mcg"),
    "vitamin_b1_mg": ("Vitamin B1", "vitamins", "mg"),
    "vitamin_b2_mg": ("Vitamin B2", "vitamins", "mg"),
    "vitamin_b3_mg": ("Vitamin B3", "vitamins", "mg"),
    "vitamin_b6_mg": ("Vitamin B6", "vitamins", "mg"),
    "vitamin_b12_mcg": ("Vitamin B12", "vitamins", "mcg"),
    "vitamin_c_mg": ("Vitamin C", "vitamins", "mg"),
    "vitamin_d_mcg": ("Vitamin D", "vitamins", "mcg"),
    "vitamin_e_mg": ("Vitamin E", "vitamins", "mg"),
    "vitamin_k_mcg": ("Vitamin K", "vitamins", "mcg"),
    "calcium_mg": ("Calcium", "minerals", "mg"),
    "iron_mg": ("Iron", "minerals", "mg"),
    "magnesium_mg": ("Magnesium", "minerals", "mg"),
    "zinc_mg": ("Zinc", "minerals", "mg"),
    "potassium_mg": ("Potassium", "minerals", "mg"),
    "sodium_mg": ("Sodium", "minerals", "mg"),
}


def get_daily_nutrition_summary(db: Session, user: User) -> dict[str, Any]:
    """Summarize today's macros, remaining targets, meal breakdown, and micronutrients."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, start_dt, end_dt = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    meals = db.scalars(
        select(Meal).where(
            Meal.user_id == user.id,
            Meal.logged_at >= start_dt,
            Meal.logged_at <= end_dt,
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

    micro_targets = (
        target.micronutrient_targets
        if target and target.micronutrient_targets
        else ADULT_MICRONUTRIENT_REFERENCE
    )
    consumed_micros: dict[str, float] = {}
    meal_breakdown: dict[str, list[dict[str, Any]]] = {
        "breakfast": [],
        "lunch": [],
        "snack": [],
        "dinner": [],
        "other": [],
    }
    for m in meals:
        for mk, mv in (m.micronutrients or {}).items():
            consumed_micros[mk] = round(consumed_micros.get(mk, 0.0) + float(mv), 2)
        bucket = m.meal_type if m.meal_type in meal_breakdown else "other"
        meal_breakdown[bucket].append(
            {
                "id": m.id,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "input_method": m.input_method,
                "logged_at": format_utc_iso(m.logged_at),
            }
        )

    micronutrients_detail = []
    for key, (label, cat, unit) in _MICRO_META.items():
        tgt = float(micro_targets.get(key, ADULT_MICRONUTRIENT_REFERENCE.get(key, 0.0)))
        cons = round(consumed_micros.get(key, 0.0), 2)
        micronutrients_detail.append(
            {
                "key": key,
                "label": label,
                "category": cat,
                "consumed": cons,
                "target": tgt,
                "remaining": max(0.0, round(tgt - cons, 2)),
                "unit": unit,
                "source": "ICMR-NIN / USDA reference",
                "confidence": "estimated_from_logged_meals",
            }
        )

    return {
        "date": str(today),
        "meal_count": len(meals),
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
        "meal_breakdown": meal_breakdown,
        "micronutrients_detail": micronutrients_detail,
        "single_day_disclaimer": (
            "Single-day food logs show estimated intake vs reference guidelines and do not diagnose nutrient deficiencies."
        ),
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


def get_nutrition_history(db: Session, user: User, days: int = 7) -> dict[str, Any]:
    """Bucket meal nutrition history by the user's IANA local calendar date."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz_raw = profile.timezone if profile else "Asia/Kolkata"
    try:
        tz = ZoneInfo(validate_iana_timezone(tz_raw))
    except InvalidTimezoneError:
        tz = ZoneInfo("UTC")

    local_today = datetime.now(tz).date()
    start_local_utc = datetime.combine(
        local_today - timedelta(days=days - 1), time.min, tzinfo=tz
    ).astimezone(UTC)
    cutoff = min(utcnow() - timedelta(days=days), start_local_utc)

    meals = db.scalars(
        select(Meal)
        .where(Meal.user_id == user.id, Meal.logged_at >= cutoff)
        .order_by(Meal.logged_at.asc())
    ).all()
    by_day: dict[str, dict[str, Any]] = {}
    for m in meals:
        utc_dt = ensure_utc(m.logged_at)
        if utc_dt is None or utc_dt < start_local_utc:
            continue
        day_key = utc_dt.astimezone(tz).date().isoformat()
        bucket = by_day.setdefault(
            day_key,
            {
                "date": day_key,
                "calories": 0.0,
                "protein_g": 0.0,
                "carbs_g": 0.0,
                "fat_g": 0.0,
                "meals": 0,
                "latest_logged_at": format_utc_iso(utc_dt),
            },
        )
        bucket["calories"] = round(bucket["calories"] + m.total_calories, 1)
        bucket["protein_g"] = round(bucket["protein_g"] + m.total_protein_g, 1)
        bucket["carbs_g"] = round(bucket["carbs_g"] + m.total_carbs_g, 1)
        bucket["fat_g"] = round(bucket["fat_g"] + m.total_fat_g, 1)
        bucket["meals"] += 1
        bucket["latest_logged_at"] = format_utc_iso(utc_dt)

    return {
        "days": days,
        "timezone": tz.key,
        "history": list(by_day.values()),
    }
