"""REST recovery service: sleep logs, readiness scoring, guided protocols, and planned recovery."""

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.models import DailyScheduleItem
from app.modules.fitness.models_recovery import ReadinessCheckin, RecoverySession, SleepLog
from app.modules.fitness.recovery_helpers import (
    PROTOCOL_CATALOG,
    fetch_overview_records,
    get_recovery_grace_days_remaining,
    resolve_sleep_window,
    resolve_user_tz,
    serialize_readiness,
    serialize_recovery_session,
    serialize_sleep,
    summarize_sleep,
    sync_sleep_prep_item,
)
from app.modules.fitness.schedule_queries import ensure_schedule_rows, sync_today_schedule_item
from app.modules.fitness.schemas_recovery import (
    ReadinessCheckinRequest,
    RecoverySessionCreateRequest,
    SleepLogCreateRequest,
)
from app.modules.health.engine import AASM_SLEEP_MAX_H, AASM_SLEEP_MIN_H, calculate_readiness_score
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User

__all__ = [
    "PROTOCOL_CATALOG",
    "activate_planned_recovery_day",
    "get_recovery_overview",
    "list_readiness_checkins",
    "list_sleep_logs",
    "log_recovery_session",
    "log_sleep",
    "submit_readiness_checkin",
]


def get_recovery_overview(db: Session, user: User) -> dict[str, Any]:
    """Return 7-day AASM sleep summary, today's readiness, recovery protocols, and Rhythm grace days."""
    tz = resolve_user_tz(db, user.id)
    local_today = datetime.now(tz).date()
    sleep_logs, today_readiness, recent_sessions, is_planned_recovery = fetch_overview_records(
        db, user.id, local_today
    )
    return {
        "date": str(local_today),
        "timezone": tz.key,
        "sleep_summary": summarize_sleep(sleep_logs, tz, days=7),
        "recent_sleep_logs": [serialize_sleep(s) for s in sleep_logs],
        "today_readiness": serialize_readiness(today_readiness) if today_readiness else None,
        "recent_recovery_sessions": [serialize_recovery_session(r) for r in recent_sessions],
        "recovery_grace_days_remaining": get_recovery_grace_days_remaining(db, user.id),
        "is_planned_recovery_day": is_planned_recovery,
        "protocol_catalog": {k: dict(v) for k, v in PROTOCOL_CATALOG.items()},
        "source_ids": ["aasm-sleep-2015", "acsm-rt-2026", "bct-mhealth-2023"],
    }


def list_sleep_logs(db: Session, user: User, days: int = 14) -> dict[str, Any]:
    """List recent sleep logs and AASM 7-9h target adherence summary."""
    tz = resolve_user_tz(db, user.id)
    start_day = datetime.now(tz).date() - timedelta(days=days - 1)
    logs = list(
        db.scalars(
            select(SleepLog)
            .where(SleepLog.user_id == user.id, SleepLog.log_date >= start_day)
            .order_by(SleepLog.log_date.desc(), SleepLog.created_at.desc())
        ).all()
    )
    return {"days": days, "summary": summarize_sleep(logs, tz, days=days), "items": [serialize_sleep(s) for s in logs]}


def log_sleep(db: Session, user: User, payload: SleepLogCreateRequest) -> dict[str, Any]:
    """Persist SleepLog (deriving duration if omitted) and sync today's sleep_prep item if present."""
    require_health_consent(db, user.id)
    tz = resolve_user_tz(db, user.id)
    local_today = datetime.now(tz).date()
    log_date = payload.log_date or local_today
    bed, wake, duration = resolve_sleep_window(payload, log_date=log_date, tz=tz)

    row = SleepLog(
        user_id=user.id,
        log_date=log_date,
        bedtime_utc=bed,
        wake_time_utc=wake,
        duration_hours=duration,
        quality_1_to_5=payload.quality_1_to_5,
        source=payload.source,
    )
    db.add(row)
    db.flush()
    sync_sleep_prep_item(db, user.id, local_today, sleep_log_id=row.id, duration_hours=duration)
    emit_event(
        db,
        event_type="SLEEP_LOGGED",
        aggregate_type="sleep_log",
        aggregate_id=row.id,
        payload={"user_id": user.id, "log_date": str(log_date), "duration_hours": duration},
    )
    db.commit()
    db.refresh(row)
    return {**serialize_sleep(row), "aasm_min_hours": AASM_SLEEP_MIN_H, "aasm_max_hours": AASM_SLEEP_MAX_H}


def list_readiness_checkins(db: Session, user: User, days: int = 14) -> dict[str, Any]:
    """List recent readiness check-ins ordered newest-first."""
    tz = resolve_user_tz(db, user.id)
    start_day = datetime.now(tz).date() - timedelta(days=days - 1)
    rows = list(
        db.scalars(
            select(ReadinessCheckin)
            .where(ReadinessCheckin.user_id == user.id, ReadinessCheckin.checkin_date >= start_day)
            .order_by(ReadinessCheckin.checkin_date.desc(), ReadinessCheckin.created_at.desc())
        ).all()
    )
    items = [serialize_readiness(r) for r in rows]
    return {"days": days, "latest": items[0] if items else None, "items": items}


def submit_readiness_checkin(db: Session, user: User, payload: ReadinessCheckinRequest) -> dict[str, Any]:
    """Compute transparent rule-weighted readiness via Health Engine v2 and persist check-in."""
    require_health_consent(db, user.id)
    result = calculate_readiness_score(
        payload.sleep_hours, payload.soreness_1_to_5, payload.stress_1_to_5, payload.resting_hr_delta
    )
    tz = resolve_user_tz(db, user.id)
    row = ReadinessCheckin(
        user_id=user.id,
        checkin_date=payload.checkin_date or datetime.now(tz).date(),
        sleep_hours=payload.sleep_hours,
        soreness_1_to_5=payload.soreness_1_to_5,
        stress_1_to_5=payload.stress_1_to_5,
        resting_hr_delta=payload.resting_hr_delta,
        score=result.score,
        band=result.band,
        recommendation=result.recommendation,
        inputs_json={"weights": result.weights, "inputs": result.inputs},
    )
    db.add(row)
    db.flush()
    emit_event(
        db,
        event_type="READINESS_CHECKED_IN",
        aggregate_type="readiness_checkin",
        aggregate_id=row.id,
        payload={"user_id": user.id, "score": result.score, "band": result.band},
    )
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "checkin_date": str(row.checkin_date),
        "score": result.score,
        "band": result.band,
        "weights": result.weights,
        "inputs": result.inputs,
        "recommendation": result.recommendation,
        "suggests_recovery_scale": result.band == "recover",
        "source_ids": result.source_ids,
        "formula_version": result.formula_version,
        "created_at": format_utc_iso(row.created_at),
    }


def log_recovery_session(db: Session, user: User, payload: RecoverySessionCreateRequest) -> dict[str, Any]:
    """Log a guided breathwork or mobility protocol and complete today's recovery mission."""
    require_health_consent(db, user.id)
    key = payload.protocol_key.strip().lower()
    spec = PROTOCOL_CATALOG.get(key)
    if spec is None:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_recovery_protocol",
            title="Unsupported Recovery Protocol",
            detail=f"Unknown recovery protocol_key: {payload.protocol_key!r}.",
        )
    duration = payload.duration_minutes if payload.duration_minutes is not None else int(spec["duration_minutes"])
    clean_note = payload.note.strip()[:280] if payload.note and payload.note.strip() else None
    row = RecoverySession(
        user_id=user.id, protocol_key=key, category=str(spec["category"]), duration_minutes=duration, note=clean_note
    )
    db.add(row)
    db.flush()
    sync_today_schedule_item(
        db,
        user,
        activity_type="recovery",
        new_status="done",
        details_patch={"recovery_session_id": row.id, "protocol_key": key, "duration_minutes": duration},
        commit=False,
    )
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="recovery_session",
        aggregate_id=row.id,
        payload={"user_id": user.id, "activity_type": "recovery", "protocol_key": key, "category": str(spec["category"]), "duration_minutes": duration},
    )
    db.commit()
    db.refresh(row)
    return {**serialize_recovery_session(row), "momentum_counted": True}


def activate_planned_recovery_day(db: Session, user: User, note: str | None = None) -> dict[str, Any]:
    """Activate an explicit Planned Recovery Day preserving Today Momentum without penalty."""
    require_health_consent(db, user.id)
    tz = resolve_user_tz(db, user.id)
    local_today = datetime.now(tz).date()
    clean_note = note.strip()[:280] if note and note.strip() else None

    rows = ensure_schedule_rows(db, user, local_today)
    rec_item = next((r for r in rows if r.activity_type == "recovery"), None)
    if rec_item is None:
        rec_item = DailyScheduleItem(
            user_id=user.id,
            schedule_date=local_today,
            scheduled_time="19:00",
            activity_type="recovery",
            title="Planned Recovery Day",
            status="done",
            details={"is_planned_recovery_day": True, "note": clean_note},
            updated_at=utcnow(),
        )
        db.add(rec_item)
        db.flush()
    else:
        rec_item.status, rec_item.title, rec_item.updated_at = "done", "Planned Recovery Day", utcnow()
        rec_item.details = {**(rec_item.details or {}), "is_planned_recovery_day": True, "note": clean_note}

    emit_event(
        db,
        event_type="PLANNED_RECOVERY_DAY_ACTIVATED",
        aggregate_type="daily_schedule_item",
        aggregate_id=rec_item.id,
        payload={"user_id": user.id, "schedule_date": str(local_today), "is_planned_recovery_day": True},
    )
    db.commit()
    return get_recovery_overview(db, user)
