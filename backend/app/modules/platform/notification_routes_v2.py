"""Phase 7 adaptive notification preferences, actions, previews, and push token routes."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User, UserPreference
from app.modules.nutrition.hydration_reminders import get_hydration_reminders
from app.modules.platform.notification_actions import execute_notification_action
from app.modules.platform.notification_engine import build_schedule_preview
from app.modules.platform.notification_preferences_service import (
    get_or_create_notification_prefs,
    mark_all_notifications_read,
    mark_notification_read,
    register_user_device,
    serialize_notification_preferences,
)

notifications_v2_router = APIRouter()


class InvalidQuietHourFormatError(ValueError):
    """Raised when quiet_hours_start or quiet_hours_end is not valid HH:MM."""

    def __init__(self, raw_value: str) -> None:
        super().__init__(f"Invalid HH:MM time format: {raw_value!r}")


class NotificationPrefUpdateV2(BaseModel):
    workout_reminders: bool | None = None
    meal_reminders: bool | None = None
    hydration_reminders: bool | None = None
    social_notifications: bool | None = None
    recovery_reminders: bool | None = None
    weekly_weighin_reminders: bool | None = None
    checkin_reminders: bool | None = None
    battle_notifications: bool | None = None
    coach_notifications: bool | None = None
    daily_drop_notifications: bool | None = None
    push_enabled: bool | None = None
    daily_cap: int | None = Field(default=None, ge=1, le=24)
    preferred_tone: Literal["gentle", "direct", "quiet"] | None = None
    smart_suppression_enabled: bool | None = None
    prime_prompt_shown: bool | None = None
    quiet_hours_start: str | None = Field(default=None, max_length=16)
    quiet_hours_end: str | None = Field(default=None, max_length=16)

    @field_validator("quiet_hours_start", "quiet_hours_end")
    @classmethod
    def validate_hhmm(cls, value: str | None) -> str | None:
        """Require valid 24-hour HH:MM strings for quiet hours."""
        if value is None:
            return None
        parts = value.strip().split(":", 1)
        if len(parts) != 2:
            raise InvalidQuietHourFormatError(value)
        hour, minute = int(parts[0]), int(parts[1])
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            raise InvalidQuietHourFormatError(value)
        return f"{hour:02d}:{minute:02d}"


class NotificationActionRequest(BaseModel):
    action: Literal["add_water_250ml", "mark_done", "snooze_30m", "dismiss"]


class DeviceRegisterRequest(BaseModel):
    platform: Literal["ios", "android", "web"]
    push_token: str = Field(min_length=8, max_length=255)
    health_provider: str | None = Field(default=None, max_length=32)
    integrity_verified: bool = False


@notifications_v2_router.get("/preferences")
def get_notification_prefs(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return serialize_notification_preferences(db, user.id)


@notifications_v2_router.put("/preferences")
def update_notification_prefs_v2(
    payload: NotificationPrefUpdateV2,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    pref = get_or_create_notification_prefs(db, user.id)
    hard_limit = max(1, get_settings().notifications_daily_cap_hard_limit)
    updates = payload.model_dump(exclude_unset=True)
    if "daily_cap" in updates and updates["daily_cap"] is not None:
        updates["daily_cap"] = max(1, min(int(updates["daily_cap"]), hard_limit))
    for k, v in updates.items():
        setattr(pref, k, v)

    user_pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if user_pref is not None:
        if "quiet_hours_start" in updates:
            user_pref.quiet_hours_start = pref.quiet_hours_start
        if "quiet_hours_end" in updates:
            user_pref.quiet_hours_end = pref.quiet_hours_end
        if "daily_cap" in updates:
            user_pref.daily_reminder_cap = pref.daily_cap
        if "preferred_tone" in updates:
            user_pref.notification_tone = pref.preferred_tone

    db.commit()
    return {"updated": True, **serialize_notification_preferences(db, user.id)}


@notifications_v2_router.post("/read-all")
def read_all_notifications(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    return mark_all_notifications_read(db, user)


@notifications_v2_router.get("/hydration-window")
def notification_hydration_window(
    hot_climate: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_hydration_reminders(db, user, hot_climate=hot_climate)


@notifications_v2_router.get("/schedule-preview")
def notification_schedule_preview(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return build_schedule_preview(db, user)


@notifications_v2_router.post("/register-device")
def register_notification_device(
    payload: DeviceRegisterRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return register_user_device(
        db,
        user,
        platform=payload.platform,
        push_token=payload.push_token,
        health_provider=payload.health_provider,
        integrity_verified=payload.integrity_verified,
    )


@notifications_v2_router.post("/{notification_id}/read")
def read_notification(
    notification_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return mark_notification_read(db, user, notification_id)


@notifications_v2_router.post("/{notification_id}/action")
def act_on_notification(
    notification_id: str,
    payload: NotificationActionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_notification_action(db, user, notification_id, payload.action)
