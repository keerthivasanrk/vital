"""Rhythm forgiveness summary, flexible weekly goals, and idempotent Recovery Passes."""

from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import AuditLog, emit_event, record_audit
from app.modules.fitness.models import DailyScheduleItem
from app.modules.gamification.models import Streak
from app.modules.gamification.rhythm_metrics import (
    collect_week_activity,
    ensure_rhythm_streak,
    evaluate_overtraining_guardrail,
    local_tz,
)
from app.modules.identity.models import User


def get_rhythm_summary(db: Session, user: User) -> dict[str, Any]:
    """Compute flexible weekly Rhythm, monthly Recovery Passes, comeback copy, and guardrail."""
    tz = local_tz(db, user.id)
    local_today = datetime.now(tz).date()
    rhythm, dirty = ensure_rhythm_streak(db, user.id, local_today)

    all_streaks = list(db.scalars(select(Streak).where(Streak.user_id == user.id)).all())
    active_days, week_days, planned_rest_days = collect_week_activity(db, user.id, local_today, tz)
    pass_today = bool(
        db.scalar(
            select(AuditLog.id).where(
                AuditLog.actor_user_id == user.id,
                AuditLog.action == "RHYTHM_RECOVERY_PASS_USED",
                AuditLog.target_id == f"{user.id}:{local_today.isoformat()}",
            )
        )
    )
    is_rest_today = local_today in planned_rest_days or pass_today

    last_candidates = [d for d in active_days if d <= local_today]
    for st in all_streaks:
        if st.last_active_date is not None and st.last_active_date <= local_today:
            last_candidates.append(st.last_active_date)
    last_active = max(last_candidates) if last_candidates else None

    days_since = (local_today - last_active).days if last_active else 0
    if last_active is not None and days_since >= 2 and not pass_today:
        status = "paused"
        rhythm_label = "Rhythm paused"
        comeback_message = "Rhythm paused — ready for one small step today?"
        if rhythm.paused_at is None or rhythm.comeback_message != comeback_message:
            rhythm.paused_at = rhythm.paused_at or utcnow()
            rhythm.comeback_message = comeback_message
            dirty = True
    elif last_active is not None or pass_today:
        status = "rest_day" if is_rest_today else "active"
        rhythm_label = "Planned Recovery Day" if is_rest_today else "Rhythm steady"
        comeback_message = None
        if rhythm.paused_at is not None or rhythm.comeback_message is not None:
            rhythm.paused_at = None
            rhythm.comeback_message = None
            dirty = True
    else:
        status = "ready"
        rhythm_label = "Ready to begin"
        comeback_message = "One small healthy step today builds calm Rhythm."

    today_items = list(
        db.scalars(
            select(DailyScheduleItem).where(
                DailyScheduleItem.user_id == user.id, DailyScheduleItem.schedule_date == local_today
            )
        ).all()
    )
    done_today = sum(1 for item in today_items if item.status in {"done", "adapted"})
    momentum_pct = (
        100
        if is_rest_today
        else (
            round((done_today / len(today_items)) * 100)
            if today_items
            else (100 if local_today in active_days else 0)
        )
    )

    rhythm_days = max(
        rhythm.current_count,
        max((s.current_count for s in all_streaks), default=0),
        len(week_days),
    )
    longest_rhythm = max(
        rhythm.longest_count,
        max((s.longest_count for s in all_streaks), default=0),
        rhythm_days,
    )
    guardrail = evaluate_overtraining_guardrail(db, user.id, local_today, tz, is_rest_today)

    if dirty:
        db.commit()
        db.refresh(rhythm)

    return {
        "status": status,
        "rhythm_label": rhythm_label,
        "comeback_message": comeback_message,
        "rhythm_days": rhythm_days,
        "longest_rhythm_days": longest_rhythm,
        "weekly_goal_days": rhythm.weekly_goal_days,
        "weekly_healthy_days": len(week_days),
        "weekly_progress_pct": min(100, round((len(week_days) / max(1, rhythm.weekly_goal_days)) * 100)),
        "recovery_passes_remaining": rhythm.recovery_grace_days_remaining,
        "grace_refill_month": rhythm.grace_refill_month,
        "is_planned_recovery_day_today": is_rest_today,
        "planned_recovery_days_total": max(rhythm.planned_recovery_days, len(planned_rest_days)),
        "today_momentum_pct": momentum_pct,
        "pass_applied_today": pass_today,
        "last_active_date": str(last_active) if last_active else None,
        "paused_at": format_utc_iso(rhythm.paused_at),
        "overtraining_guardrail": guardrail,
    }


def update_rhythm_goal(db: Session, user: User, weekly_goal_days: int) -> dict[str, Any]:
    """Update flexible weekly Rhythm target between 3 and 7 days."""
    if not (3 <= weekly_goal_days <= 7):
        raise VitalAppError(
            status_code=422,
            error_code="invalid_rhythm_goal",
            title="Invalid Weekly Goal",
            detail="weekly_goal_days must be between 3 and 7.",
        )
    tz = local_tz(db, user.id)
    local_today = datetime.now(tz).date()
    rhythm, _ = ensure_rhythm_streak(db, user.id, local_today)
    rhythm.weekly_goal_days = weekly_goal_days
    db.commit()
    return get_rhythm_summary(db, user)


def use_recovery_pass(db: Session, user: User) -> dict[str, Any]:
    """Idempotently apply one Recovery Pass for today's local date to preserve Rhythm."""
    tz = local_tz(db, user.id)
    local_today = datetime.now(tz).date()
    rhythm, _ = ensure_rhythm_streak(db, user.id, local_today)

    target_key = f"{user.id}:{local_today.isoformat()}"
    existing_pass = db.scalar(
        select(AuditLog.id).where(
            AuditLog.actor_user_id == user.id,
            AuditLog.action == "RHYTHM_RECOVERY_PASS_USED",
            AuditLog.target_id == target_key,
        )
    )
    if existing_pass:
        summary = get_rhythm_summary(db, user)
        summary["already_applied"] = True
        return summary

    if rhythm.recovery_grace_days_remaining <= 0:
        raise VitalAppError(
            status_code=409,
            error_code="no_recovery_passes_remaining",
            title="No Recovery Passes Remaining",
            detail="All Recovery Passes for this month have been used. Passes refill automatically next month.",
        )

    next_passes = rhythm.recovery_grace_days_remaining - 1
    for st in db.scalars(select(Streak).where(Streak.user_id == user.id)).all():
        st.recovery_grace_days_remaining = next_passes
        st.paused_at = None
        st.comeback_message = None
        st.last_active_date = local_today
        if st.category == "consistency":
            st.planned_recovery_days += 1
            st.longest_count = max(st.longest_count, st.current_count)

    record_audit(
        db,
        actor_user_id=user.id,
        action="RHYTHM_RECOVERY_PASS_USED",
        target_type="streak",
        target_id=target_key,
        details={"local_date": local_today.isoformat(), "remaining": next_passes},
    )
    emit_event(
        db,
        event_type="RECOVERY_PASS_USED",
        aggregate_type="streak",
        aggregate_id=rhythm.id,
        payload={"user_id": user.id, "local_date": local_today.isoformat(), "remaining": next_passes},
    )
    db.commit()
    summary = get_rhythm_summary(db, user)
    summary["already_applied"] = False
    return summary
