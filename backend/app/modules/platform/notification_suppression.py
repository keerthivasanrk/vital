"""Quiet-hour, daily-cap, ignored-backoff, and activity-done suppression evaluators."""

from __future__ import annotations

from datetime import UTC, datetime, time
from typing import Final
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import (
    InvalidTimezoneError,
    ensure_utc,
    utcnow,
    validate_iana_timezone,
)
from app.core.feature_flags import is_enabled
from app.modules.fitness.models import ActivitySession, DailyScheduleItem, WorkoutSession
from app.modules.gamification.models_v2 import DailyDropClaim
from app.modules.identity.models import UserProfile
from app.modules.platform.models import NotificationDeliveryLog, NotificationPreference
from app.modules.platform.notification_scheduler import _is_in_quiet_hours, _parse_hhmm
from app.modules.platform.notification_templates import normalize_language

CATEGORY_PREF_FIELD: Final[dict[str, str]] = {
    "hydration": "hydration_reminders",
    "meals": "meal_reminders",
    "workouts": "workout_reminders",
    "recovery": "recovery_reminders",
    "weigh_in": "weekly_weighin_reminders",
    "check_ins": "checkin_reminders",
    "battles": "battle_notifications",
    "social": "social_notifications",
    "coach_messages": "coach_notifications",
    "daily_drop": "daily_drop_notifications",
}
IGNORED_BACKOFF_THRESHOLD: Final[int] = 5
HYDRATION_SUPPRESSION_MINUTES: Final[int] = 90


def resolve_user_clock(
    db: Session, user_id: str, now_utc: datetime | None
) -> tuple[ZoneInfo, datetime, datetime, str]:
    """Resolve user's IANA timezone, UTC reference timestamp, local time, and language."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    tz_raw = profile.timezone if profile else "Asia/Kolkata"
    try:
        tz = ZoneInfo(validate_iana_timezone(tz_raw))
    except InvalidTimezoneError:
        tz = ZoneInfo("UTC")
    ref_utc = ensure_utc(now_utc) or utcnow()
    lang = normalize_language(profile.preferred_language if profile else "en")
    return tz, ref_utc, ref_utc.astimezone(tz), lang


def count_delivered_today(db: Session, user_id: str, ref_local: datetime, tz: ZoneInfo) -> int:
    """Count delivered notifications for user's current local calendar day."""
    local_day = ref_local.date()
    start_utc = datetime.combine(local_day, time.min, tzinfo=tz).astimezone(UTC)
    end_utc = datetime.combine(local_day, time.max, tzinfo=tz).astimezone(UTC)
    rows = db.scalars(
        select(NotificationDeliveryLog).where(
            NotificationDeliveryLog.user_id == user_id,
            NotificationDeliveryLog.status == "delivered",
        )
    ).all()
    return sum(
        1
        for row in rows
        if (dt := ensure_utc(row.created_at)) is not None and start_utc <= dt <= end_utc
    )


def check_already_done_suppression(
    db: Session, user_id: str, category: str, ref_utc: datetime, tz: ZoneInfo
) -> str | None:
    """Suppress hydration (<90m), workout (completed today), and claimed daily drops."""
    if category == "hydration":
        entries = db.scalars(
            select(ActivitySession).where(
                ActivitySession.user_id == user_id,
                ActivitySession.activity_type == "hydration",
            )
        ).all()
        for entry in entries:
            rec_dt = ensure_utc(entry.recorded_at)
            if rec_dt is not None and 0 <= (ref_utc - rec_dt).total_seconds() < HYDRATION_SUPPRESSION_MINUTES * 60:
                return "hydration_logged_recently"
    elif category == "workouts":
        local_today = ref_utc.astimezone(tz).date()
        completed_ws = db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.status == "completed",
            )
        ).all()
        for ws in completed_ws:
            comp_dt = ensure_utc(ws.completed_at)
            comp_day = comp_dt.astimezone(tz).date() if comp_dt is not None else None
            if ws.scheduled_date == local_today or comp_day == local_today:
                return "workout_completed_today"
        done_sched = db.scalar(
            select(DailyScheduleItem.id).where(
                DailyScheduleItem.user_id == user_id,
                DailyScheduleItem.schedule_date == local_today,
                DailyScheduleItem.activity_type == "workout",
                DailyScheduleItem.status == "done",
            )
        )
        if done_sched is not None:
            return "workout_completed_today"
    elif category == "daily_drop":
        local_today = ref_utc.astimezone(tz).date()
        claimed = db.scalar(
            select(DailyDropClaim.id).where(
                DailyDropClaim.user_id == user_id,
                DailyDropClaim.local_date == local_today,
            )
        )
        if claimed is not None:
            return "daily_drop_already_claimed"
    return None


def evaluate_suppression(
    db: Session,
    *,
    user_id: str,
    norm_cat: str,
    pref: NotificationPreference,
    ref_utc: datetime,
    ref_local: datetime,
    tz: ZoneInfo,
    bypass_kill_switch: bool,
) -> tuple[str, str] | None:
    """Evaluate kill switch, category opt-in, quiet hours, smart suppression, and daily cap."""
    if not bypass_kill_switch and is_enabled(db, "notifications_global_kill_switch", default=False):
        return "suppressed_kill_switch", "global_kill_switch"
    pref_field = CATEGORY_PREF_FIELD.get(norm_cat)
    if pref_field is not None and not bool(getattr(pref, pref_field, True)):
        return "suppressed_ignored", "category_opted_out"
    q_start = _parse_hhmm(pref.quiet_hours_start, time(22, 30))
    q_end = _parse_hhmm(pref.quiet_hours_end, time(7, 0))
    if _is_in_quiet_hours(ref_local.time(), q_start, q_end):
        return "suppressed_quiet", "quiet_hours_active"
    if pref.smart_suppression_enabled:
        ignored_count = int((pref.ignored_categories or {}).get(norm_cat, 0))
        if ignored_count >= IGNORED_BACKOFF_THRESHOLD:
            return "suppressed_ignored", "ignored_category_backoff"
        done_reason = check_already_done_suppression(db, user_id, norm_cat, ref_utc, tz)
        if done_reason is not None:
            return "suppressed_done", done_reason
    hard_limit = max(1, get_settings().notifications_daily_cap_hard_limit)
    effective_cap = max(1, min(int(pref.daily_cap), hard_limit))
    if count_delivered_today(db, user_id, ref_local, tz) >= effective_cap:
        return "suppressed_cap", "daily_cap_reached"
    return None
