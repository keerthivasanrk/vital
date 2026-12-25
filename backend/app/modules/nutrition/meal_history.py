"""Meal detail lookup, copy-yesterday cloning, and timezone-aware history bucketing."""

from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import (
    InvalidTimezoneError,
    ensure_utc,
    format_utc_iso,
    utcnow,
    validate_iana_timezone,
)
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.meal_serializer import load_owned_meal, serialize_meal
from app.modules.nutrition.models import Meal, MealItem


def _uid(user: User | str) -> str:
    return user.id if isinstance(user, User) else user


def _resolve_user_tz(db: Session, user_id: str) -> ZoneInfo:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    tz_raw = profile.timezone if profile else "Asia/Kolkata"
    try:
        return ZoneInfo(validate_iana_timezone(tz_raw))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def get_meal_detail(db: Session, user: User | str, meal_id: str) -> dict[str, Any]:
    """Return owner-scoped meal detail with itemized portions and metadata."""
    meal = load_owned_meal(db, _uid(user), meal_id)
    return serialize_meal(meal, include_items=True)


def copy_yesterday_meals(
    db: Session, user: User | str, *, meal_type: str | None = None
) -> dict[str, Any]:
    """Clone user's previous local-day meals (or one slot) into today using IANA ZoneInfo."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    user_obj = user if isinstance(user, User) else db.get(User, user_id)
    tz = _resolve_user_tz(db, user_id)

    local_today = datetime.now(tz).date()
    local_yesterday = local_today - timedelta(days=1)
    y_start_utc = datetime.combine(local_yesterday, time.min, tzinfo=tz).astimezone(UTC)
    y_end_utc = datetime.combine(local_yesterday, time.max, tzinfo=tz).astimezone(UTC)

    stmt = (
        select(Meal)
        .options(selectinload(Meal.items))
        .where(Meal.user_id == user_id, Meal.logged_at >= y_start_utc, Meal.logged_at <= y_end_utc)
        .order_by(Meal.logged_at.asc())
    )
    if meal_type is not None:
        stmt = stmt.where(Meal.meal_type == meal_type)
    yesterday_meals = db.scalars(stmt).all()

    copied: list[Meal] = []
    now = utcnow()
    for src in yesterday_meals:
        clone = Meal(
            user_id=user_id,
            meal_type=src.meal_type,
            input_method=src.input_method,
            evidence_id=None,
            cooking_richness=src.cooking_richness,
            shared_servings=src.shared_servings,
            consumed_fraction=src.consumed_fraction,
            is_fasting_day=src.is_fasting_day,
            entry_metadata={**(src.entry_metadata or {}), "copied_from_meal_id": src.id},
            total_calories=src.total_calories,
            total_protein_g=src.total_protein_g,
            total_carbs_g=src.total_carbs_g,
            total_fat_g=src.total_fat_g,
            total_fibre_g=src.total_fibre_g,
            micronutrients=dict(src.micronutrients or {}),
            logged_at=now,
        )
        db.add(clone)
        db.flush()
        for it in src.items:
            db.add(
                MealItem(
                    meal_id=clone.id,
                    food_id=it.food_id,
                    display_name=it.display_name,
                    quantity_g=it.quantity_g,
                    unit=it.unit,
                    serving_count=it.serving_count,
                    added_oil_g=it.added_oil_g,
                    method_tag=it.method_tag,
                    bowl_mode=it.bowl_mode,
                    confidence_low_g=it.confidence_low_g,
                    confidence_high_g=it.confidence_high_g,
                    calories=it.calories,
                    protein_g=it.protein_g,
                    carbs_g=it.carbs_g,
                    fat_g=it.fat_g,
                    fibre_g=it.fibre_g,
                )
            )
        if user_obj is not None:
            sync_today_schedule_item(
                db,
                user_obj,
                activity_type="meal",
                new_status="done",
                title_hint=clone.meal_type if clone.meal_type != "other" else None,
                details_patch={"meal_id": clone.id, "meal_type": clone.meal_type},
                commit=False,
            )
        copied.append(clone)

    db.commit()
    for c in copied:
        db.refresh(c)
    return {
        "source_date": str(local_yesterday),
        "target_date": str(local_today),
        "copied_count": len(copied),
        "meals": [serialize_meal(c, include_items=True) for c in copied],
    }


def get_nutrition_history(db: Session, user: User, days: int = 7) -> dict[str, Any]:
    """Bucket meal nutrition history by the user's IANA local calendar date."""
    tz = _resolve_user_tz(db, user.id)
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

    return {"days": days, "timezone": tz.key, "history": list(by_day.values())}
