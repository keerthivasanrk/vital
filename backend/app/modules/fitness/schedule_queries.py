"""Daily schedule generation, mission display state evaluation, and cross-domain sync."""

from datetime import date, datetime, time
from enum import StrEnum
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import (
    InvalidTimezoneError,
    format_utc_iso,
    user_local_day_bounds,
    utcnow,
    validate_iana_timezone,
)
from app.modules.fitness.models import DailyScheduleItem, WorkoutPlan, WorkoutSession
from app.modules.identity.models import User, UserPreference, UserProfile


class MissionDisplayStatus(StrEnum):
    """Canonical display states for daily planner missions."""

    UPCOMING = "upcoming"
    DUE = "due"
    OVERDUE = "overdue"
    SKIPPED = "skipped"
    ADAPTED = "adapted"
    DONE = "done"


def _resolve_tz(tz_name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(validate_iana_timezone(tz_name or "Asia/Kolkata"))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def _parse_hhmm(raw_time: str) -> time:
    try:
        hour_str, minute_str = raw_time.strip().split(":", 1)
        return time(int(hour_str), int(minute_str))
    except (ValueError, TypeError):
        return time(12, 0)


def compute_mission_display_status(
    item: DailyScheduleItem, *, now_local: datetime, tz: ZoneInfo
) -> str:
    """Resolve display status cleanly across upcoming, due, overdue, skipped, adapted, done."""
    if item.status in {
        MissionDisplayStatus.DONE.value,
        MissionDisplayStatus.SKIPPED.value,
        MissionDisplayStatus.ADAPTED.value,
    }:
        return item.status
    if item.status == "rescheduled":
        return MissionDisplayStatus.ADAPTED.value

    scheduled_dt = datetime.combine(item.schedule_date, _parse_hhmm(item.scheduled_time), tzinfo=tz)
    delta_minutes = (now_local - scheduled_dt).total_seconds() / 60.0
    if item.schedule_date > now_local.date() or delta_minutes < -30.0:
        return MissionDisplayStatus.UPCOMING.value
    if delta_minutes <= 60.0:
        return MissionDisplayStatus.DUE.value
    return MissionDisplayStatus.OVERDUE.value


def ensure_schedule_rows(db: Session, user: User, day: date) -> list[DailyScheduleItem]:
    """Return or initialize today's mission rows for the given local date."""
    existing = list(
        db.scalars(
            select(DailyScheduleItem)
            .where(DailyScheduleItem.user_id == user.id, DailyScheduleItem.schedule_date == day)
            .order_by(DailyScheduleItem.scheduled_time.asc())
        ).all()
    )
    if existing:
        return existing

    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    wake = prefs.wake_time if prefs else "07:00"
    sleep = prefs.sleep_time if prefs else "22:30"
    workout_t = prefs.preferred_workout_time if prefs else "18:00"
    meal_times = (
        prefs.typical_meal_times
        if prefs and prefs.typical_meal_times
        else {"breakfast": "08:30", "lunch": "13:00", "snack": "16:30", "dinner": "20:30"}
    )

    active_session = db.scalar(
        select(WorkoutSession)
        .join(WorkoutPlan, WorkoutPlan.id == WorkoutSession.plan_id)
        .where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.scheduled_date == day,
            WorkoutPlan.is_active.is_(True),
            WorkoutSession.status != "cancelled",
        )
        .order_by(desc(WorkoutPlan.created_at))
    )
    workout_title = f"Workout: {active_session.title}" if active_session else "Scheduled workout session"
    workout_details = (
        {
            "workout_session_id": active_session.id,
            "plan_id": active_session.plan_id,
            "training_style": active_session.training_style,
        }
        if active_session
        else {}
    )

    template = [
        (wake, "wake_up", "Wake up & check daily plan", {}),
        ("07:15", "hydration", "Morning hydration (500 ml)", {}),
        ("07:30", "movement", "Morning mobility & light movement", {}),
        (meal_times.get("breakfast", "08:30"), "meal", "Breakfast", {}),
        ("11:00", "movement", "Mid-day movement break", {}),
        (meal_times.get("lunch", "13:00"), "meal", "Lunch", {}),
        (meal_times.get("snack", "16:30"), "meal", "Planned snack", {}),
        (workout_t, "workout", workout_title, workout_details),
        ("19:00", "recovery", "Post-workout recovery & stretching", {}),
        (meal_times.get("dinner", "20:30"), "meal", "Dinner", {}),
        (sleep, "sleep_prep", "Sleep wind-down", {}),
    ]
    rows = [
        DailyScheduleItem(
            user_id=user.id,
            schedule_date=day,
            scheduled_time=t,
            activity_type=atype,
            title=title,
            status="pending",
            details=details,
            updated_at=utcnow(),
        )
        for t, atype, title, details in template
    ]
    db.add_all(rows)
    db.flush()
    return rows


def get_or_generate_daily_schedule(
    db: Session, user: User, target_date: date | None = None
) -> list[dict[str, Any]]:
    """Return or create today's daily mission schedule with timezone-aware status resolution."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz = _resolve_tz(profile.timezone if profile else "Asia/Kolkata")
    now_local = datetime.now(tz)
    day = target_date or now_local.date()

    rows = ensure_schedule_rows(db, user, day)
    db.commit()
    return [
        {
            "id": item.id,
            "schedule_date": str(item.schedule_date),
            "scheduled_time": item.scheduled_time,
            "activity_type": item.activity_type,
            "title": item.title,
            "status": compute_mission_display_status(item, now_local=now_local, tz=tz),
            "details": item.details,
            "updated_at": format_utc_iso(item.updated_at),
        }
        for item in rows
    ]


def sync_today_schedule_item(
    db: Session,
    user: User,
    *,
    activity_type: str,
    new_status: str | None = None,
    title: str | None = None,
    title_hint: str | None = None,
    details_patch: dict[str, Any] | None = None,
    commit: bool = False,
) -> DailyScheduleItem | None:
    """Ensure today's schedule exists and synchronize matching mission title, status, or metadata."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    rows = ensure_schedule_rows(db, user, local_today)

    candidates = [r for r in rows if r.activity_type == activity_type]
    if not candidates:
        return None

    target: DailyScheduleItem | None = None
    if title_hint:
        hint_l = title_hint.strip().lower()
        target = next(
            (c for c in candidates if hint_l in c.title.lower() and c.status != "done"),
            None,
        ) or next((c for c in candidates if hint_l in c.title.lower()), None)
    if target is None:
        target = next((c for c in candidates if c.status != "done"), candidates[0])

    if title is not None:
        target.title = title
    if new_status is not None and target.status != "done":
        target.status = new_status
    if details_patch:
        target.details = {**(target.details or {}), **details_patch}
    target.updated_at = utcnow()
    if commit:
        db.commit()
    return target
