"""Shared REST recovery protocol catalog, serializers, sleep window math, and summary helpers."""

from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Final
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import (
    InvalidTimezoneError,
    ensure_utc,
    format_utc_iso,
    utcnow,
    validate_iana_timezone,
)
from app.core.errors import VitalAppError
from app.modules.fitness.models import DailyScheduleItem
from app.modules.fitness.models_recovery import ReadinessCheckin, RecoverySession, SleepLog
from app.modules.fitness.schemas_recovery import SleepLogCreateRequest
from app.modules.gamification.models import Streak
from app.modules.health.engine import AASM_SLEEP_MAX_H, AASM_SLEEP_MIN_H
from app.modules.identity.models import UserProfile

PROTOCOL_CATALOG: Final[dict[str, dict[str, Any]]] = {
    "box_breathing": {
        "key": "box_breathing",
        "title": "Box Breathing 4-4-4-4",
        "category": "breathwork",
        "duration_minutes": 5,
        "steps": ["Inhale 4s", "Hold 4s", "Exhale 4s", "Hold 4s"],
    },
    "wind_down_478": {
        "key": "wind_down_478",
        "title": "Evening 4-7-8 Wind-Down",
        "category": "breathwork",
        "duration_minutes": 6,
        "steps": ["Inhale 4s", "Hold 7s", "Exhale 8s"],
    },
    "desk_hip_mobility": {
        "key": "desk_hip_mobility",
        "title": "10-Min Desk & Hip Reset",
        "category": "mobility",
        "duration_minutes": 10,
        "steps": ["90/90 Hip Switches", "Thoracic Openers", "Half-Kneeling Hip Flexor Stretch"],
    },
    "post_run_reset": {
        "key": "post_run_reset",
        "title": "Post-Run Calf & Hamstring Reset",
        "category": "mobility",
        "duration_minutes": 8,
        "steps": ["Wall Calf Stretch", "Standing Hamstring Sweep", "Ankle Circles"],
    },
}


def resolve_user_tz(db: Session, user_id: str) -> ZoneInfo:
    """Resolve user profile timezone safely with Asia/Kolkata default."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    try:
        return ZoneInfo(validate_iana_timezone(profile.timezone if profile else "Asia/Kolkata"))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def serialize_sleep(row: SleepLog) -> dict[str, Any]:
    """Serialize a SleepLog ORM row with AASM 7-9h target status."""
    return {
        "id": row.id,
        "log_date": str(row.log_date),
        "bedtime_utc": format_utc_iso(row.bedtime_utc),
        "wake_time_utc": format_utc_iso(row.wake_time_utc),
        "duration_hours": row.duration_hours,
        "within_aasm_target": AASM_SLEEP_MIN_H <= row.duration_hours <= AASM_SLEEP_MAX_H,
        "quality_1_to_5": row.quality_1_to_5,
        "source": row.source,
        "created_at": format_utc_iso(row.created_at),
    }


def serialize_readiness(row: ReadinessCheckin) -> dict[str, Any]:
    """Serialize a ReadinessCheckin ORM row preserving weights and inputs."""
    meta = dict(row.inputs_json or {})
    return {
        "id": row.id,
        "checkin_date": str(row.checkin_date),
        "score": row.score,
        "band": row.band,
        "weights": dict(meta.get("weights") or {}),
        "inputs": dict(meta.get("inputs") or {}),
        "recommendation": row.recommendation,
        "suggests_recovery_scale": row.band == "recover",
        "source_ids": ["aasm-sleep-2015", "acsm-rt-2026", "bct-mhealth-2023"],
        "created_at": format_utc_iso(row.created_at),
    }


def serialize_recovery_session(row: RecoverySession) -> dict[str, Any]:
    """Serialize a completed breathwork or mobility RecoverySession."""
    spec = PROTOCOL_CATALOG.get(row.protocol_key)
    return {
        "id": row.id,
        "protocol_key": row.protocol_key,
        "protocol_title": spec["title"] if spec else row.protocol_key,
        "category": row.category,
        "duration_minutes": row.duration_minutes,
        "note": row.note,
        "completed_at": format_utc_iso(row.completed_at),
    }


def summarize_sleep(logs: list[SleepLog], tz: ZoneInfo, *, days: int) -> dict[str, Any]:
    """Compute average duration, AASM target adherence, and bedtime spread across logs."""
    count = len(logs)
    avg_dur = round(sum(s.duration_hours for s in logs) / count, 2) if count else None
    within_target = sum(1 for s in logs if AASM_SLEEP_MIN_H <= s.duration_hours <= AASM_SLEEP_MAX_H)
    spread_minutes: int | None = None
    consistency_label: str | None = None
    if count >= 2:
        bed_mins: list[int] = []
        for s in logs:
            bt_local = (ensure_utc(s.bedtime_utc) or utcnow()).astimezone(tz)
            mins = bt_local.hour * 60 + bt_local.minute + (24 * 60 if bt_local.hour < 12 else 0)
            bed_mins.append(mins)
        spread_minutes = max(bed_mins) - min(bed_mins)
        consistency_label = "consistent" if spread_minutes <= 45 else ("moderate" if spread_minutes <= 90 else "variable")
    return {
        "days": days,
        "count": count,
        "avg_duration_hours": avg_dur,
        "aasm_min_hours": AASM_SLEEP_MIN_H,
        "aasm_max_hours": AASM_SLEEP_MAX_H,
        "within_target_count": within_target,
        "bedtime_spread_minutes": spread_minutes,
        "consistency_label": consistency_label,
    }


def resolve_sleep_window(
    payload: SleepLogCreateRequest, *, log_date: date, tz: ZoneInfo
) -> tuple[datetime, datetime, float]:
    """Resolve valid UTC bedtime, wake time, and duration_hours from sleep input."""
    if payload.bedtime_utc is not None and payload.wake_time_utc is not None:
        bed = ensure_utc(payload.bedtime_utc) or utcnow()
        wake = ensure_utc(payload.wake_time_utc) or utcnow()
        if wake <= bed:
            raise VitalAppError(status_code=422, error_code="invalid_sleep_window", title="Invalid Sleep Window", detail="wake_time_utc must be after bedtime_utc.")
        computed = round((wake - bed).total_seconds() / 3600.0, 2)
        if computed > 24.0:
            raise VitalAppError(status_code=422, error_code="invalid_sleep_duration", title="Invalid Sleep Duration", detail="Sleep duration cannot exceed 24 hours.")
        duration = round(float(payload.duration_hours), 2) if payload.duration_hours is not None else computed
        return bed, wake, duration

    duration = round(float(payload.duration_hours or 0.0), 2)
    if payload.wake_time_utc is not None:
        wake = ensure_utc(payload.wake_time_utc) or utcnow()
        return wake - timedelta(hours=duration), wake, duration
    if payload.bedtime_utc is not None:
        bed = ensure_utc(payload.bedtime_utc) or utcnow()
        return bed, bed + timedelta(hours=duration), duration
    wake = datetime.combine(log_date, time(7, 0), tzinfo=tz).astimezone(UTC)
    return wake - timedelta(hours=duration), wake, duration


def get_recovery_grace_days_remaining(db: Session, user_id: str) -> int:
    """Read Rhythm recovery grace days remaining from Streak records."""
    by_cat = {s.category: s.recovery_grace_days_remaining for s in db.scalars(select(Streak).where(Streak.user_id == user_id)).all()}
    if "workout" in by_cat:
        return by_cat["workout"]
    if "consistency" in by_cat:
        return by_cat["consistency"]
    return min(by_cat.values()) if by_cat else 2


def fetch_overview_records(
    db: Session, user_id: str, local_today: date
) -> tuple[list[SleepLog], ReadinessCheckin | None, list[RecoverySession], bool]:
    """Query 7-day sleep, today's readiness, recent recovery sessions, and planned recovery flag."""
    start_day = local_today - timedelta(days=6)
    sleep_logs = list(
        db.scalars(
            select(SleepLog)
            .where(SleepLog.user_id == user_id, SleepLog.log_date >= start_day, SleepLog.log_date <= local_today)
            .order_by(SleepLog.log_date.desc(), SleepLog.created_at.desc())
        ).all()
    )
    today_readiness = db.scalar(
        select(ReadinessCheckin)
        .where(ReadinessCheckin.user_id == user_id, ReadinessCheckin.checkin_date == local_today)
        .order_by(ReadinessCheckin.created_at.desc())
    )
    recent_sessions = list(
        db.scalars(
            select(RecoverySession)
            .where(RecoverySession.user_id == user_id)
            .order_by(RecoverySession.completed_at.desc())
            .limit(10)
        ).all()
    )
    today_schedule = list(
        db.scalars(
            select(DailyScheduleItem).where(
                DailyScheduleItem.user_id == user_id, DailyScheduleItem.schedule_date == local_today
            )
        ).all()
    )
    is_planned = any(bool((item.details or {}).get("is_planned_recovery_day")) for item in today_schedule)
    return sleep_logs, today_readiness, recent_sessions, is_planned


def sync_sleep_prep_item(
    db: Session, user_id: str, local_today: date, *, sleep_log_id: str, duration_hours: float
) -> None:
    """Mark today's sleep_prep DailyScheduleItem done when present."""
    sleep_item = db.scalar(
        select(DailyScheduleItem).where(
            DailyScheduleItem.user_id == user_id,
            DailyScheduleItem.schedule_date == local_today,
            DailyScheduleItem.activity_type == "sleep_prep",
        )
    )
    if sleep_item is not None and sleep_item.status != "done":
        sleep_item.status = "done"
        sleep_item.details = {**(sleep_item.details or {}), "sleep_log_id": sleep_log_id, "duration_hours": duration_hours}
        sleep_item.updated_at = utcnow()
