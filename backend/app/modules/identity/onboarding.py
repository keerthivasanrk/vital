"""Conversational 5-stage onboarding handler registry and processor."""

from collections.abc import Callable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, format_utc_iso, utcnow, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.identity.schemas import OnboardingStageRequest

OnboardingStageHandler = Callable[[Session, User, dict[str, Any]], None]
_ONBOARDING_STAGE_HANDLERS: dict[int, OnboardingStageHandler] = {}


def register_onboarding_stage_handler(stage: int, handler: OnboardingStageHandler) -> None:
    """Register a domain handler for a specific onboarding stage (decouples identity from health)."""
    _ONBOARDING_STAGE_HANDLERS[stage] = handler


def submit_onboarding_stage(
    db: Session, user: User, req: OnboardingStageRequest
) -> dict[str, object]:
    """Process conversational onboarding stages 1..5."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.flush()
    data = req.data

    if req.stage == 1 and profile:
        if "timezone" in data and data["timezone"] is not None:
            try:
                data["timezone"] = validate_iana_timezone(str(data["timezone"]))
            except InvalidTimezoneError as exc:
                raise VitalAppError(
                    status_code=422,
                    error_code="invalid_timezone",
                    title="Invalid Timezone",
                    detail=str(exc),
                ) from exc
        for field in (
            "display_name",
            "biological_sex",
            "height_cm",
            "country",
            "location_city",
            "preferred_language",
            "timezone",
        ):
            if field in data and data[field] is not None:
                setattr(profile, field, data[field])
    elif req.stage in {2, 3}:
        handler = _ONBOARDING_STAGE_HANDLERS.get(req.stage)
        if handler is None:
            raise VitalAppError(
                status_code=500,
                error_code="onboarding_handler_unregistered",
                title="Onboarding Handler Unavailable",
                detail=f"Onboarding stage {req.stage} handler is not registered.",
            )
        handler(db, user, data)
    elif req.stage == 4:
        for field in (
            "wake_time",
            "sleep_time",
            "work_schedule",
            "preferred_workout_time",
            "available_workout_minutes",
            "gym_available",
            "home_equipment",
            "food_preferences",
            "dietary_restrictions",
            "cooking_availability",
            "typical_meal_times",
            "approximate_food_budget_inr",
        ):
            if field in data and data[field] is not None:
                setattr(prefs, field, data[field])
    elif req.stage == 5 and "training_preferences" in data:
        prefs.training_preferences = data["training_preferences"]

    user.onboarding_stage = max(user.onboarding_stage, req.stage)
    if req.stage >= 5 and not user.onboarding_completed:
        user.onboarding_completed = True
        emit_event(
            db,
            event_type="PROFILE_COMPLETED",
            aggregate_type="user",
            aggregate_id=user.id,
            payload={"completed_at": format_utc_iso(utcnow())},
        )

    db.commit()
    return {
        "user_id": user.id,
        "stage_recorded": req.stage,
        "onboarding_stage": user.onboarding_stage,
        "onboarding_completed": user.onboarding_completed,
    }
