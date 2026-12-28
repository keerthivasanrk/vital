"""Privacy-safe compact Widget / Live Activities snapshot obeying No-Numbers Mode."""

from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, user_local_day_bounds, utcnow, validate_iana_timezone
from app.core.feature_flags import is_enabled
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    WorkoutPlan,
    WorkoutSession,
)
from app.modules.gamification.rhythm_service import get_rhythm_summary
from app.modules.health.models import HealthTarget
from app.modules.identity.models import User, UserProfile, UserSettings


def _today_hydration_ml(db: Session, user_id: str, tz: ZoneInfo) -> int:
    local_today = datetime.now(tz).date()
    total = 0
    for act in db.scalars(
        select(ActivitySession).where(ActivitySession.user_id == user_id, ActivitySession.activity_type == "hydration")
    ).all():
        d = (ensure_utc(act.recorded_at) or utcnow()).astimezone(tz).date()
        if d == local_today:
            total += max(0, int(act.hydration_ml))
    return total


def _today_workout(db: Session, user_id: str, local_today: date) -> WorkoutSession | None:
    sess = db.scalar(
        select(WorkoutSession)
        .join(WorkoutPlan, WorkoutPlan.id == WorkoutSession.plan_id)
        .where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.scheduled_date == local_today,
            WorkoutPlan.is_active.is_(True),
            WorkoutSession.status != "cancelled",
        )
        .order_by(desc(WorkoutPlan.created_at))
    )
    if sess is not None:
        return sess
    return db.scalar(
        select(WorkoutSession)
        .where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.scheduled_date == local_today,
            WorkoutSession.plan_id.is_(None),
            WorkoutSession.status != "cancelled",
        )
        .order_by(desc(WorkoutSession.started_at))
    )


def get_widget_snapshot(db: Session, user: User) -> dict[str, Any]:
    """Return compact lock-screen/widget summary without private weight or calorie totals."""
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz_name = prof.timezone if prof else "Asia/Kolkata"
    tz = ZoneInfo(validate_iana_timezone(tz_name))
    local_today, _, _ = user_local_day_bounds(tz_name)

    no_numbers = bool(settings and settings.no_numbers_mode)
    widgets_enabled = is_enabled(db, "widgets_live_activities", default=False)
    rhythm = get_rhythm_summary(db, user)

    hydration_ml = _today_hydration_ml(db, user.id, tz)
    target = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    hydration_target_ml = int(target.hydration_ml) if target else 2500

    today_workout = _today_workout(db, user.id, local_today)
    sched_items = list(
        db.scalars(
            select(DailyScheduleItem).where(
                DailyScheduleItem.user_id == user.id, DailyScheduleItem.schedule_date == local_today
            )
        ).all()
    )
    done_cnt = sum(1 for item in sched_items if item.status in {"done", "adapted"})
    momentum_pct = int(rhythm["today_momentum_pct"])
    if sched_items and not rhythm["is_planned_recovery_day_today"]:
        momentum_pct = round((done_cnt / len(sched_items)) * 100)

    is_rest = bool(rhythm["is_planned_recovery_day_today"])
    status_summary = (
        "Planned Recovery Day"
        if is_rest
        else ("Steady Rhythm in progress" if rhythm["rhythm_days"] > 0 else "Ready for one small step")
    )

    return {
        "local_date": str(local_today),
        "widgets_live_activities_enabled": widgets_enabled,
        "no_numbers_mode": no_numbers,
        "is_planned_recovery_day": is_rest,
        "momentum_pct": None if no_numbers else momentum_pct,
        "rhythm_days": None if no_numbers else rhythm["rhythm_days"],
        "recovery_passes_remaining": None if no_numbers else rhythm["recovery_passes_remaining"],
        "hydration_ml": None if no_numbers else hydration_ml,
        "hydration_target_ml": None if no_numbers else hydration_target_ml,
        "active_workout_title": today_workout.title if today_workout else None,
        "active_workout_status": today_workout.status if today_workout else None,
        "status_summary": status_summary,
    }
