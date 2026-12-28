"""Rhythm activity windows, monthly Recovery Pass refill check, and overtraining guardrail."""

from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, utcnow, validate_iana_timezone
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.models_recovery import ReadinessCheckin, RecoverySession, SleepLog
from app.modules.gamification.models import Streak, XpLedger
from app.modules.identity.models import UserProfile
from app.modules.nutrition.models import Meal


def local_tz(db: Session, user_id: str) -> ZoneInfo:
    """Resolve user's IANA timezone cleanly."""
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    return ZoneInfo(validate_iana_timezone(prof.timezone if prof else "Asia/Kolkata"))


def local_date(dt: datetime, tz: ZoneInfo) -> date:
    """Convert UTC or naive datetime into user's local calendar date."""
    return (ensure_utc(dt) or utcnow()).astimezone(tz).date()


def ensure_rhythm_streak(db: Session, user_id: str, local_today: date) -> tuple[Streak, bool]:
    """Ensure consistency Rhythm row exists and auto-refill 2 Recovery Passes on month change."""
    month_key = local_today.strftime("%Y-%m")
    all_streaks = list(db.scalars(select(Streak).where(Streak.user_id == user_id)).all())
    rhythm = next((s for s in all_streaks if s.category == "consistency"), None)
    dirty = False
    if rhythm is None:
        initial_grace = min((s.recovery_grace_days_remaining for s in all_streaks), default=2)
        rhythm = Streak(
            user_id=user_id,
            category="consistency",
            current_count=0,
            longest_count=0,
            recovery_grace_days_remaining=initial_grace,
            weekly_goal_days=5,
            grace_refill_month=month_key,
            planned_recovery_days=0,
        )
        db.add(rhythm)
        db.flush()
        all_streaks.append(rhythm)
        dirty = True

    if rhythm.grace_refill_month is None:
        rhythm.grace_refill_month = month_key
        dirty = True
    elif rhythm.grace_refill_month != month_key:
        rhythm.grace_refill_month = month_key
        rhythm.recovery_grace_days_remaining = 2
        for st in all_streaks:
            st.grace_refill_month = month_key
            st.recovery_grace_days_remaining = 2
        dirty = True

    return rhythm, dirty


def collect_week_activity(
    db: Session, user_id: str, local_today: date, tz: ZoneInfo
) -> tuple[set[date], set[date], set[date]]:
    """Gather all healthy active dates, current week dates, and Planned Recovery Days."""
    week_start = local_today - timedelta(days=local_today.weekday())
    active_days: set[date] = set()
    planned_rest_days: set[date] = set()

    for ws in db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.scheduled_date >= week_start - timedelta(days=7),
            WorkoutSession.scheduled_date <= local_today,
        )
    ).all():
        is_rest_ws = bool(getattr(ws, "is_planned_recovery_day", False)) or (
            ws.training_style == "recovery" or "planned recovery" in ws.title.lower()
        )
        if is_rest_ws and ws.status != "cancelled":
            planned_rest_days.add(ws.scheduled_date)
            active_days.add(ws.scheduled_date)
        elif ws.status == "completed":
            active_days.add(ws.scheduled_date)

    for item in db.scalars(
        select(DailyScheduleItem).where(
            DailyScheduleItem.user_id == user_id,
            DailyScheduleItem.schedule_date >= week_start - timedelta(days=7),
            DailyScheduleItem.schedule_date <= local_today,
        )
    ).all():
        details = item.details or {}
        if details.get("is_planned_recovery_day") or details.get("recovery_day"):
            planned_rest_days.add(item.schedule_date)
            active_days.add(item.schedule_date)

    for act in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all():
        if act.steps > 0 or act.hydration_ml > 0 or act.duration_minutes > 0:
            active_days.add(local_date(act.recorded_at, tz))
    for meal in db.scalars(select(Meal).where(Meal.user_id == user_id)).all():
        active_days.add(local_date(meal.logged_at, tz))
    for rec in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all():
        active_days.add(local_date(rec.completed_at, tz))
    for sl in db.scalars(select(SleepLog).where(SleepLog.user_id == user_id)).all():
        active_days.add(sl.log_date)
    for xp in db.scalars(select(XpLedger).where(XpLedger.user_id == user_id)).all():
        active_days.add(local_date(xp.created_at, tz))

    week_days = {d for d in active_days if week_start <= d <= local_today}
    return active_days, week_days, planned_rest_days


def evaluate_overtraining_guardrail(
    db: Session, user_id: str, local_today: date, tz: ZoneInfo, is_rest_today: bool
) -> dict[str, Any]:
    """Flag calm recovery guidance when intense training load meets low sleep or high soreness."""
    cutoff_d = local_today - timedelta(days=6)
    recent_workouts = list(
        db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.status == "completed",
                WorkoutSession.scheduled_date >= cutoff_d,
            )
        ).all()
    )
    sets_7d = int(
        db.scalar(
            select(func.count(WorkoutSet.id))
            .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.status == "completed",
                WorkoutSession.scheduled_date >= cutoff_d,
                WorkoutSet.completed.is_(True),
            )
        )
        or 0
    )
    high_rpe = any((w.perceived_rpe or 0.0) >= 8.5 for w in recent_workouts)
    intense_load = len(recent_workouts) >= 5 or sets_7d >= 45 or (len(recent_workouts) >= 3 and high_rpe)

    readiness = db.scalar(
        select(ReadinessCheckin)
        .where(ReadinessCheckin.user_id == user_id)
        .order_by(ReadinessCheckin.checkin_date.desc(), ReadinessCheckin.created_at.desc())
    )
    recent_sleep = db.scalar(
        select(SleepLog)
        .where(SleepLog.user_id == user_id, SleepLog.log_date >= local_today - timedelta(days=2))
        .order_by(SleepLog.log_date.desc(), SleepLog.created_at.desc())
    )
    recovery_sessions_7d = sum(
        1
        for r in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all()
        if local_date(r.completed_at, tz) >= cutoff_d
    )

    low_sleep = bool(
        (recent_sleep and recent_sleep.duration_hours < 6.0)
        or (readiness and readiness.sleep_hours < 6.0)
    )
    high_soreness = bool(
        readiness and (readiness.soreness_1_to_5 >= 4 or readiness.band == "recover" or readiness.score < 45)
    )
    triggered = intense_load and (low_sleep or high_soreness) and not is_rest_today
    notice = (
        "Intense training load meets low sleep or elevated soreness. A Planned Recovery Day or guided RecoverySession preserves 100% Momentum."
        if triggered
        else None
    )
    return {
        "triggered": triggered,
        "notice": notice,
        "suggested_action": "planned_recovery_day" if triggered else None,
        "recent_workouts_7d": len(recent_workouts),
        "recent_recovery_sessions_7d": recovery_sessions_7d,
    }
