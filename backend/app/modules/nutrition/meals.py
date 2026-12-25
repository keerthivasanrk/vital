"""Meal logging lifecycle (log, edit, delete) and history/summary re-exports."""

from typing import Any

from sqlalchemy.orm import Session

from app.core.outbox import emit_event
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence
from app.modules.nutrition.meal_builder import build_and_attach_meal_items
from app.modules.nutrition.meal_history import (
    copy_yesterday_meals,
    get_meal_detail,
    get_nutrition_history,
)
from app.modules.nutrition.meal_serializer import load_owned_meal, serialize_meal
from app.modules.nutrition.meal_summary import (
    get_daily_nutrition_summary,
    recommend_meals,
)
from app.modules.nutrition.models import Meal
from app.modules.nutrition.schemas import MealCreateRequest, MealItemInput, MealUpdateRequest
from app.modules.nutrition.utensils import get_user_utensil_volumes

__all__ = [
    "copy_yesterday_meals",
    "delete_meal",
    "get_daily_nutrition_summary",
    "get_meal_detail",
    "get_nutrition_history",
    "log_meal",
    "recommend_meals",
    "serialize_meal",
    "update_meal",
]


def _uid(user: User | str) -> str:
    return user.id if isinstance(user, User) else user


def log_meal(db: Session, user: User, payload: MealCreateRequest) -> Meal:
    """Persist a user-confirmed meal log with unit/oil/shared-pot math and Today mission sync."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)

    if payload.evidence_id is not None:
        validate_nutrition_evidence(
            db,
            user_id=user.id,
            evidence_id=payload.evidence_id,
            expected_kind="meal",
            require_accepted=True,
        )

    shared = max(float(payload.shared_servings), 1.0)
    scale = float(payload.consumed_fraction) / shared
    utensils = get_user_utensil_volumes(db, user.id)

    meal = Meal(
        user_id=user.id,
        meal_type=payload.meal_type,
        input_method=payload.input_method,
        evidence_id=payload.evidence_id,
        cooking_richness=payload.cooking_richness,
        shared_servings=shared,
        consumed_fraction=float(payload.consumed_fraction),
        is_fasting_day=bool(payload.is_fasting_day),
        entry_metadata=dict(payload.entry_metadata),
    )
    db.add(meal)
    db.flush()

    build_and_attach_meal_items(
        db,
        meal=meal,
        user_id=user.id,
        items=payload.items,
        cooking_richness=payload.cooking_richness,
        scale_factor=scale,
        user_utensils=utensils,
    )

    sync_today_schedule_item(
        db,
        user,
        activity_type="meal",
        new_status="done",
        title_hint=payload.meal_type if payload.meal_type != "other" else None,
        details_patch={"meal_id": meal.id, "meal_type": payload.meal_type},
        commit=False,
    )
    emit_event(
        db,
        event_type="MEAL_CONFIRMED",
        aggregate_type="meal",
        aggregate_id=meal.id,
        payload={
            "user_id": user.id,
            "meal_type": meal.meal_type,
            "calories": meal.total_calories,
            "protein_g": meal.total_protein_g,
            "evidence_id": payload.evidence_id,
        },
    )
    db.commit()
    db.refresh(meal)
    return meal


def update_meal(
    db: Session, user: User | str, meal_id: str, payload: MealUpdateRequest
) -> Meal:
    """Update logged meal items, richness, or shared-pot fractions and recompute totals."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    seed_food_catalog(db)
    meal = load_owned_meal(db, user_id, meal_id)

    prev_scale = float(meal.consumed_fraction) / max(float(meal.shared_servings), 1.0)
    if payload.meal_type is not None:
        meal.meal_type = payload.meal_type
    if payload.cooking_richness is not None:
        meal.cooking_richness = payload.cooking_richness
    if payload.shared_servings is not None:
        meal.shared_servings = max(float(payload.shared_servings), 1.0)
    if payload.consumed_fraction is not None:
        meal.consumed_fraction = float(payload.consumed_fraction)
    if payload.is_fasting_day is not None:
        meal.is_fasting_day = bool(payload.is_fasting_day)
    if payload.entry_metadata is not None:
        meal.entry_metadata = dict(payload.entry_metadata)

    new_scale = float(meal.consumed_fraction) / max(float(meal.shared_servings), 1.0)
    needs_recalc = (
        payload.items is not None
        or payload.cooking_richness is not None
        or payload.shared_servings is not None
        or payload.consumed_fraction is not None
    )
    if needs_recalc:
        if payload.items is not None:
            rebuilt_inputs = payload.items
        else:
            safe_prev = prev_scale if prev_scale > 0 else 1.0
            rebuilt_inputs = [
                MealItemInput(
                    food_id=it.food_id,
                    display_name=it.display_name,
                    quantity_g=round(max(0.01, float(it.quantity_g) / safe_prev), 2),
                    unit=None,
                    serving_count=it.serving_count,
                    added_oil_g=round(max(0.0, float(it.added_oil_g) / safe_prev), 2),
                    method_tag=it.method_tag,
                    bowl_mode=it.bowl_mode,
                    confidence_low_g=it.confidence_low_g,
                    confidence_high_g=it.confidence_high_g,
                )
                for it in meal.items
            ]
        for old_item in list(meal.items):
            db.delete(old_item)
        db.flush()

        utensils = get_user_utensil_volumes(db, user_id)
        build_and_attach_meal_items(
            db,
            meal=meal,
            user_id=user_id,
            items=rebuilt_inputs,
            cooking_richness=meal.cooking_richness,
            scale_factor=new_scale,
            user_utensils=utensils,
            record_corrections=payload.items is not None,
        )

    emit_event(
        db,
        event_type="MEAL_UPDATED",
        aggregate_type="meal",
        aggregate_id=meal.id,
        payload={"user_id": user_id, "calories": meal.total_calories},
    )
    db.commit()
    db.refresh(meal)
    return meal


def delete_meal(db: Session, user: User | str, meal_id: str) -> dict[str, Any]:
    """Delete an owner-scoped meal and cascade its meal items."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    meal = load_owned_meal(db, user_id, meal_id)
    db.delete(meal)
    emit_event(
        db,
        event_type="MEAL_DELETED",
        aggregate_type="meal",
        aggregate_id=meal_id,
        payload={"user_id": user_id},
    )
    db.commit()
    return {"deleted": True, "id": meal_id}
