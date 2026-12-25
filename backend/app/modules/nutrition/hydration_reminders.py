"""Context loader wiring user profile, preferences, logs, and flags into smart hydration reminders."""

from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import (
    InvalidTimezoneError,
    ensure_utc,
    validate_iana_timezone,
)
from app.core.feature_flags import is_enabled
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.hydration import resolve_hydration_target_for_user
from app.modules.platform.models import NotificationPreference
from app.modules.platform.notification_scheduler import compute_smart_hydration_schedule


def _resolve_tz(tz_name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(validate_iana_timezone(tz_name or "Asia/Kolkata"))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def get_hydration_reminders(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    now_override: datetime | None = None,
) -> dict[str, Any]:
    """Compute today's smart hydration reminder schedule for the authenticated user."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    notif_pref = db.get(NotificationPreference, user.id)

    tz = _resolve_tz(profile.timezone if profile else "Asia/Kolkata")
    now_local = now_override.astimezone(tz) if now_override is not None else datetime.now(tz)
    now_utc = now_local.astimezone(UTC)

    today = now_local.date()
    start_dt = datetime.combine(today, time.min, tzinfo=tz).astimezone(UTC)
    end_dt = datetime.combine(today, time.max, tzinfo=tz).astimezone(UTC)
    entries = db.scalars(
        select(ActivitySession)
        .where(
            ActivitySession.user_id == user.id,
            ActivitySession.activity_type == "hydration",
            ActivitySession.recorded_at >= start_dt,
            ActivitySession.recorded_at <= end_dt,
        )
        .order_by(ActivitySession.recorded_at.asc())
    ).all()

    logged_ml = sum(int(e.hydration_ml) for e in entries)
    effective_logged_ml = sum(
        round(e.hydration_ml * float(e.hydration_factor or 1.0)) for e in entries
    )
    last_log_utc = ensure_utc(entries[-1].recorded_at) if entries else None
    last_log_local = last_log_utc.astimezone(tz) if last_log_utc is not None else None

    recent_cutoff = now_utc - timedelta(hours=3)
    recent_workout = db.scalar(
        select(WorkoutSession.id).where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.status == "completed",
            WorkoutSession.completed_at.is_not(None),
            WorkoutSession.completed_at >= recent_cutoff,
            WorkoutSession.completed_at <= now_utc,
        )
    )
    recent_cardio = db.scalar(
        select(ActivitySession.id).where(
            ActivitySession.user_id == user.id,
            ActivitySession.activity_type.in_(("running", "cycling", "walking", "yoga")),
            ActivitySession.recorded_at >= recent_cutoff,
            ActivitySession.recorded_at <= now_utc,
        )
    )
    workout_recent = bool(recent_workout or recent_cardio)

    _, target_ml, _, _ = resolve_hydration_target_for_user(
        db, user, hot_climate=hot_climate, exercise_minutes=0
    )
    flag_enabled = is_enabled(db, "smart_hydration_reminders", default=True)
    user_hydration_opt = notif_pref.hydration_reminders if notif_pref is not None else True

    schedule = compute_smart_hydration_schedule(
        now_local=now_local,
        logged_ml=effective_logged_ml,
        target_ml=target_ml,
        last_log_local=last_log_local,
        workout_completed_recently=workout_recent,
        hot_climate=hot_climate,
        quiet_hours_start=prefs.quiet_hours_start if prefs else "22:30",
        quiet_hours_end=prefs.quiet_hours_end if prefs else "07:00",
        daily_cap=prefs.daily_reminder_cap if prefs else 4,
        enabled=bool(flag_enabled and user_hydration_opt),
    )
    return {
        "date": str(today),
        "timezone": tz.key,
        "logged_ml": logged_ml,
        "effective_logged_ml": effective_logged_ml,
        "target_ml": target_ml,
        **schedule,
    }
