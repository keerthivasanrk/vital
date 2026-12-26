"""Propose-only ActionPreview tools for workouts, reminders, battles, targets, memory, and meals."""

from datetime import datetime, time
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, user_local_day_bounds, validate_iana_timezone
from app.modules.coach.previews import create_action_preview, serialize_action_preview
from app.modules.coach.tools.propose_safety_tools import (
    propose_target_change,
    refuse_proposal,
)
from app.modules.coach.tools.propose_wellness_tools import (
    escalate_safety,
    propose_meal_log,
    propose_memory,
)
from app.modules.fitness.schemas import WorkoutGenerateRequest
from app.modules.fitness.service import get_or_generate_daily_schedule, get_today_workout_session
from app.modules.fitness.workout_service import generate_workout_plan
from app.modules.gamification.xp_rules import LeaderboardCategory
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.platform.models import ScheduledTask
from app.modules.platform.notification_scheduler import _is_in_quiet_hours, _parse_hhmm

__all__ = [
    "escalate_safety",
    "propose_battle",
    "propose_meal_log",
    "propose_memory",
    "propose_plan_change",
    "propose_reminder",
    "propose_target_change",
]


def propose_plan_change(
    db: Session,
    user: User,
    *,
    change_kind: str = "generate_workout",
    training_style: str = "home",
    weekly_days: int = 4,
    session_minutes: int | None = None,
    session_id: str | None = None,
    schedule_item_id: str | None = None,
    action: str | None = None,
    new_time: str | None = None,
    target_date: str | None = None,
    note: str | None = None,
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Create a pending VitaActionPreview for workout or schedule adaptation without mutating state."""
    require_health_consent(db, user.id)
    if change_kind == "switch_workout_home":
        today_wo = get_today_workout_session(db, user)
        sid = session_id or (today_wo.id if today_wo else None)
        if sid:
            pv = create_action_preview(
                db, user, action_type="switch_workout_home",
                title="Switch Today's Workout to Home Adaptation",
                summary="Adapts today's workout session to bodyweight/home exercises.",
                payload={"session_id": sid}, session_id=session_id_chat, idempotency_key=idempotency_key,
            )
            return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}
        change_kind = "generate_workout"
        training_style = "home"

    if change_kind == "planned_recovery_day":
        pv = create_action_preview(
            db, user, action_type="activate_recovery_day",
            title="Activate Planned Recovery Day",
            summary="Preserves Momentum cleanly with a restorative recovery day.",
            payload={"note": note}, session_id=session_id_chat, idempotency_key=idempotency_key,
        )
        return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}

    if change_kind == "adapt_schedule":
        sched = get_or_generate_daily_schedule(db, user)
        item_id = schedule_item_id or next(
            (r["id"] for r in sched if r["activity_type"] == "workout"),
            sched[0]["id"] if sched else "",
        )
        if not item_id:
            return refuse_proposal("schedule_item_missing", "No schedule item found to adapt.")
        pv = create_action_preview(
            db, user, action_type="adapt_schedule",
            title=f"Adapt Schedule ({(action or 'reschedule').replace('_', ' ').title()})",
            summary="Updates today's mission timing or structure with zero shame penalty.",
            payload={"schedule_item_id": item_id, "action": action or "shorter_session", "new_time": new_time, "target_date": target_date},
            session_id=session_id_chat, idempotency_key=idempotency_key,
        )
        return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}

    proposal = generate_workout_plan(
        db, user,
        WorkoutGenerateRequest(training_style=training_style, weekly_days=weekly_days, session_minutes=session_minutes, preview_only=True),
        force_apply=False,
    )
    pv = create_action_preview(
        db, user, action_type="generate_workout",
        title=f"Generate {training_style.title()} Workout Plan",
        summary=f"Create a {weekly_days}-day {training_style} plan ({proposal['proposal']['title']}).",
        payload={"training_style": training_style, "weekly_days": weekly_days, "session_minutes": session_minutes},
        session_id=session_id_chat, idempotency_key=idempotency_key,
    )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv), "diff": proposal["diff"]}


def propose_reminder(
    db: Session,
    user: User,
    *,
    title: str,
    scheduled_time: str,
    category: str = "hydration",
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Propose a scheduled reminder while enforcing daily_reminder_cap, quiet hours, and muted categories."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    muted = {str(c).lower() for c in (prefs.muted_insight_categories or [])} if prefs else set()
    if category.lower() in muted:
        return refuse_proposal("category_muted", f"Insight/reminder category '{category}' is muted in preferences.")

    parsed_t = _parse_hhmm(scheduled_time, time(9, 0))
    if f"{parsed_t.hour:02d}:{parsed_t.minute:02d}" != scheduled_time.strip():
        return refuse_proposal("invalid_time_format", "scheduled_time must be formatted as HH:MM (24-hour).")

    q_start = _parse_hhmm(prefs.quiet_hours_start if prefs else "22:30", time(22, 30))
    q_end = _parse_hhmm(prefs.quiet_hours_end if prefs else "07:00", time(7, 0))
    if _is_in_quiet_hours(parsed_t, q_start, q_end):
        return refuse_proposal(
            "quiet_hours_conflict",
            f"Requested time {scheduled_time} falls inside quiet hours ({q_start.strftime('%H:%M')}–{q_end.strftime('%H:%M')}).",
        )

    tz_raw = profile.timezone if profile else "Asia/Kolkata"
    local_today, start_utc, end_utc = user_local_day_bounds(tz_raw)
    daily_cap = max(0, int(prefs.daily_reminder_cap if prefs else 4))
    existing_count = len(db.scalars(select(ScheduledTask).where(
        ScheduledTask.user_id == user.id,
        ScheduledTask.scheduled_for >= start_utc,
        ScheduledTask.scheduled_for <= end_utc,
    )).all())
    if existing_count >= daily_cap:
        return refuse_proposal("daily_reminder_cap_reached", f"Daily reminder cap ({daily_cap}) has been reached for today.")

    try:
        user_tz = ZoneInfo(validate_iana_timezone(tz_raw))
    except InvalidTimezoneError:
        user_tz = ZoneInfo("UTC")
    scheduled_utc = datetime.combine(local_today, parsed_t, tzinfo=user_tz).astimezone(start_utc.tzinfo)
    pv = create_action_preview(
        db, user, action_type="schedule_reminder", title=f"Schedule Reminder: {title}",
        summary=f"Schedules a gentle {category} nudge at {scheduled_time} respecting quiet hours.",
        payload={"title": title, "scheduled_time": scheduled_time, "category": category, "scheduled_for_iso": scheduled_utc.isoformat()},
        session_id=session_id_chat, idempotency_key=idempotency_key,
    )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}


def propose_battle(
    db: Session,
    user: User,
    *,
    title: str = "7-Day VITAL Momentum Battle",
    category: str = "consistency",
    duration_days: int = 7,
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Propose an opt-in category-fair 7-day Battle without mutating challenges directly."""
    try:
        cat = LeaderboardCategory(category).value
    except ValueError:
        return refuse_proposal("unsupported_battle_category", f"Unsupported battle category: {category}")
    pv = create_action_preview(
        db, user, action_type="create_challenge", title=f"Create Battle: {title}",
        summary=f"Creates a private opt-in {duration_days}-day {cat} battle.",
        payload={"title": title, "category": cat, "duration_days": max(1, min(30, int(duration_days)))},
        session_id=session_id_chat, idempotency_key=idempotency_key,
    )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}
