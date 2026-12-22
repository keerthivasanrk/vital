"""Resumable 13-step onboarding handler registry and processor (Phase 0 & Phase 2 compatible)."""

from collections.abc import Callable
from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, format_utc_iso, utcnow, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.identity.consents import require_health_consent, upsert_consent
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.identity.schemas import ConsentUpdateRequest, OnboardingStageRequest

OnboardingStageHandler = Callable[[Session, User, dict[str, Any]], None]
_ONBOARDING_STAGE_HANDLERS: dict[int, OnboardingStageHandler] = {}

_ALLOWED_DIETARY_PATTERNS: Final[frozenset[str]] = frozenset(
    {"vegetarian", "eggitarian", "non_vegetarian", "vegan", "jain"}
)
_PROFILE_FIELDS: Final[tuple[str, ...]] = (
    "display_name",
    "biological_sex",
    "height_cm",
    "country",
    "location_city",
    "preferred_language",
    "timezone",
)
_PREF_FIELDS: Final[tuple[str, ...]] = (
    "wake_time",
    "sleep_time",
    "work_schedule",
    "preferred_workout_time",
    "available_workout_minutes",
    "gym_available",
    "home_equipment",
    "food_preferences",
    "dietary_restrictions",
    "dietary_pattern",
    "cooking_availability",
    "typical_meal_times",
    "approximate_food_budget_inr",
    "notification_tone",
    "daily_reminder_cap",
    "quiet_hours_start",
    "quiet_hours_end",
    "training_preferences",
)
_SCREENING_KEYS: Final[frozenset[str]] = frozenset(
    {
        "parq_responses",
        "parq_flagged",
        "conditions",
        "medications",
        "pregnancy_or_breastfeeding",
        "injuries",
        "ed_safeguard_flag",
    }
)


def register_onboarding_stage_handler(stage: int, handler: OnboardingStageHandler) -> None:
    """Register a domain handler for a specific onboarding stage (decouples identity from health)."""
    _ONBOARDING_STAGE_HANDLERS[stage] = handler


def _dispatch_required_handler(
    db: Session, user: User, stage_id: int, data: dict[str, Any]
) -> None:
    handler = _ONBOARDING_STAGE_HANDLERS.get(stage_id)
    if handler is None:
        raise VitalAppError(
            status_code=500,
            error_code="onboarding_handler_unregistered",
            title="Onboarding Handler Unavailable",
            detail=f"Onboarding stage {stage_id} handler is not registered.",
        )
    handler(db, user, data)


def _apply_profile_updates(profile: UserProfile | None, data: dict[str, Any]) -> None:
    if profile is None:
        return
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
    for field_name in _PROFILE_FIELDS:
        if field_name in data and data[field_name] is not None:
            setattr(profile, field_name, data[field_name])


def _apply_preference_and_settings(
    prefs: UserPreference, settings: UserSettings, data: dict[str, Any]
) -> None:
    if "dietary_pattern" in data and data["dietary_pattern"] is not None:
        pattern = str(data["dietary_pattern"]).strip().lower()
        if pattern not in _ALLOWED_DIETARY_PATTERNS:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_dietary_pattern",
                title="Invalid Dietary Pattern",
                detail=f"Unsupported dietary_pattern: {pattern}",
            )
        data["dietary_pattern"] = pattern

    for field_name in _PREF_FIELDS:
        if field_name in data and data[field_name] is not None:
            setattr(prefs, field_name, data[field_name])

    if "modalities" in data and isinstance(data["modalities"], list):
        prefs.modalities = [str(item) for item in data["modalities"] if str(item).strip()]
        if "gym_available" not in data:
            prefs.gym_available = "gym" in prefs.modalities

    for setting_field in ("no_numbers_mode", "hide_weight_trends", "units_system"):
        if setting_field in data and data[setting_field] is not None:
            setattr(settings, setting_field, data[setting_field])


def submit_onboarding_stage(
    db: Session, user: User, req: OnboardingStageRequest
) -> dict[str, object]:
    """Process resumable 1..13 onboarding steps while keeping Phase 0 1..5 compatibility."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.flush()
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if settings is None:
        settings = UserSettings(user_id=user.id)
        db.add(settings)
        db.flush()

    data = dict(req.data)
    _apply_profile_updates(profile, data)
    _apply_preference_and_settings(prefs, settings, data)

    is_body_step = (
        req.step_key in {"body_basics", "measurements"}
        or "weight_kg" in data
        or "prefer_not_to_say" in data
        or (req.stage == 2 and req.step_key is None and not req.skipped)
    )
    if is_body_step:
        body_payload = {"prefer_not_to_say": True, **data} if req.skipped else data
        _dispatch_required_handler(db, user, 2, body_payload)

    is_goal_step = bool(data.get("primary_objective")) or (
        req.stage == 3 and req.step_key in {None, "goal"} and not req.skipped
    )
    if is_goal_step:
        _dispatch_required_handler(db, user, 3, data)

    is_screening_step = (
        not req.skipped
        and (req.stage == 8 or req.step_key == "health_screening" or bool(_SCREENING_KEYS & set(data.keys())))
    )
    if is_screening_step:
        _dispatch_required_handler(db, user, 8, data)

    is_reminders_step = (
        req.stage == 9
        or req.step_key == "reminders"
        or any(
            k in data
            for k in (
                "quiet_hours_start",
                "quiet_hours_end",
                "workout_reminders",
                "meal_reminders",
                "hydration_reminders",
                "social_notifications",
            )
        )
    )
    if is_reminders_step:
        notif_handler = _ONBOARDING_STAGE_HANDLERS.get(9)
        if notif_handler is not None:
            notif_handler(db, user, data)

    if isinstance(data.get("consents"), dict):
        for ctype, granted in data["consents"].items():
            upsert_consent(
                db,
                user,
                ConsentUpdateRequest(consent_type=str(ctype), granted=bool(granted)),
                commit=False,
            )

    draft = dict(prefs.onboarding_draft or {})
    steps_meta = dict(draft.get("steps", {}))
    step_label = req.step_key or f"stage_{req.stage}"
    steps_meta[step_label] = {
        "stage": req.stage,
        "step_key": req.step_key,
        "skipped": req.skipped,
        "data": data,
        "updated_at": format_utc_iso(utcnow()),
    }
    draft["last_stage"] = req.stage
    draft["last_step_key"] = step_label
    draft["steps"] = steps_meta
    prefs.onboarding_draft = draft

    user.onboarding_stage = max(user.onboarding_stage, req.stage)
    should_complete = bool(
        req.finalize is True
        or (
            req.finalize is None
            and (req.stage >= 13 or (req.stage == 5 and req.step_key is None))
        )
    )
    if should_complete and not user.onboarding_completed:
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
        "step_key": step_label,
        "skipped": req.skipped,
        "onboarding_stage": user.onboarding_stage,
        "onboarding_completed": user.onboarding_completed,
        "onboarding_draft": prefs.onboarding_draft,
    }
