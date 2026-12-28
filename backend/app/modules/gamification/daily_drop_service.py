"""Bounded 1-per-local-date Daily Drop appreciation service (zero rerolls or FOMO)."""

from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import (
    ensure_utc,
    format_utc_iso,
    user_local_day_bounds,
    utcnow,
    validate_iana_timezone,
)
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession, DailyScheduleItem, WorkoutSession
from app.modules.fitness.models_recovery import RecoverySession
from app.modules.gamification.catalog import seed_gamification_catalog
from app.modules.gamification.models_v2 import DailyDropClaim
from app.modules.gamification.trophy_evaluator import award_milestone_bonus_xp
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.models import Meal

DAILY_DROP_XP_BONUS = 20


def _local_date(dt: datetime, tz: ZoneInfo) -> date:
    return (ensure_utc(dt) or utcnow()).astimezone(tz).date()


def _count_completed_logs_today(db: Session, user_id: str, local_today: date, tz: ZoneInfo) -> int:
    count = 0
    count += len(
        db.scalars(
            select(WorkoutSession.id).where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.status == "completed",
                WorkoutSession.scheduled_date == local_today,
            )
        ).all()
    )
    count += len(
        db.scalars(
            select(DailyScheduleItem.id).where(
                DailyScheduleItem.user_id == user_id,
                DailyScheduleItem.schedule_date == local_today,
                DailyScheduleItem.status == "done",
            )
        ).all()
    )
    count += sum(
        1
        for m in db.scalars(select(Meal).where(Meal.user_id == user_id)).all()
        if _local_date(m.logged_at, tz) == local_today
    )
    count += sum(
        1
        for a in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
        if _local_date(a.recorded_at, tz) == local_today
    )
    count += sum(
        1
        for r in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all()
        if _local_date(r.completed_at, tz) == local_today
    )
    return count


def get_daily_drop_status(db: Session, user: User) -> dict[str, Any]:
    """Return today's Daily Drop eligibility, feature flag status, and existing claim."""
    enabled = is_enabled(db, "daily_drop_enabled", default=True)
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz_name = prof.timezone if prof else "Asia/Kolkata"
    tz = ZoneInfo(validate_iana_timezone(tz_name))
    local_today, _, _ = user_local_day_bounds(tz_name)

    logs_today = _count_completed_logs_today(db, user.id, local_today, tz)
    existing = db.scalar(
        select(DailyDropClaim).where(
            DailyDropClaim.user_id == user.id, DailyDropClaim.local_date == local_today
        )
    )
    return {
        "enabled": enabled,
        "local_date": str(local_today),
        "eligible": enabled and logs_today >= 1 and existing is None,
        "completed_logs_today": logs_today,
        "claimed_today": existing is not None,
        "xp_reward": DAILY_DROP_XP_BONUS,
        "claim": (
            {
                "id": existing.id,
                "local_date": str(existing.local_date),
                "drop_kind": existing.drop_kind,
                "reward_code": existing.reward_code,
                "xp_awarded": existing.xp_awarded,
                "created_at": format_utc_iso(existing.created_at),
            }
            if existing
            else None
        ),
    }


def claim_daily_drop(
    db: Session, user: User, *, idempotency_key: str | None = None
) -> dict[str, Any]:
    """Grant bounded +20 XP once per local calendar date after >= 1 healthy log."""
    if not is_enabled(db, "daily_drop_enabled", default=True):
        raise VitalAppError(
            status_code=503,
            error_code="daily_drop_disabled",
            title="Daily Drop Unavailable",
            detail="Daily Drop is currently disabled.",
        )

    seed_gamification_catalog(db)
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz_name = prof.timezone if prof else "Asia/Kolkata"
    tz = ZoneInfo(validate_iana_timezone(tz_name))
    local_today, _, _ = user_local_day_bounds(tz_name)

    existing = db.scalar(
        select(DailyDropClaim).where(
            DailyDropClaim.user_id == user.id, DailyDropClaim.local_date == local_today
        )
    )
    if existing is not None:
        raise VitalAppError(
            status_code=409,
            error_code="daily_drop_already_claimed",
            title="Daily Drop Already Claimed",
            detail="Today's Daily Drop has already been claimed. Come back tomorrow!",
        )

    logs_today = _count_completed_logs_today(db, user.id, local_today, tz)
    if logs_today < 1:
        raise VitalAppError(
            status_code=400,
            error_code="daily_drop_not_eligible",
            title="Complete One Healthy Action First",
            detail="Log at least 1 meal, hydration, workout, activity, or recovery session today to claim your Daily Drop.",
        )

    source_key = f"daily_drop:{user.id}:{local_today.isoformat()}"
    xp_res = award_milestone_bonus_xp(
        db,
        user_id=user.id,
        activity_code="daily_drop",
        source_event_key=source_key,
        xp_amount=DAILY_DROP_XP_BONUS,
        commit=False,
    )
    claim_key = (
        f"{user.id}:{local_today.isoformat()}:{idempotency_key.strip()}"[:128]
        if idempotency_key and idempotency_key.strip()
        else source_key
    )
    claim = DailyDropClaim(
        user_id=user.id,
        local_date=local_today,
        drop_kind="xp_spark",
        reward_code=None,
        xp_awarded=xp_res["xp_amount"],
        idempotency_key=claim_key,
    )
    db.add(claim)
    db.flush()
    emit_event(
        db,
        event_type="DAILY_DROP_CLAIMED",
        aggregate_type="daily_drop_claim",
        aggregate_id=claim.id,
        payload={
            "user_id": user.id,
            "local_date": str(local_today),
            "xp_awarded": claim.xp_awarded,
        },
    )
    db.commit()
    db.refresh(claim)
    return {
        "claimed": True,
        "local_date": str(local_today),
        "drop_kind": claim.drop_kind,
        "xp_awarded": claim.xp_awarded,
        "total_xp": xp_res["total_xp"],
        "level": xp_res["level"],
        "title": xp_res["title"],
        "message": "Daily Drop claimed (+20 XP) — thank you for checking in with yourself today.",
    }
