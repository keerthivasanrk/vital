"""Climate-aware FLOW v2 hydration tracking, BHI beverage math, history, and Today mission sync."""

from collections.abc import Mapping
from datetime import UTC, datetime, time, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, user_local_day_bounds
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence
from app.modules.nutrition.hydration_beverages import (
    resolve_beverage_hydration,
    serialize_beverage_catalog,
)
from app.modules.nutrition.hydration_helpers import (
    resolve_hydration_target_for_user,
    resolve_hydration_tz,
    serialize_hydration_entry,
)
from app.modules.nutrition.hydration_presets import list_hydration_presets

__all__ = [
    "delete_hydration_entry",
    "get_hydration_history",
    "get_hydration_today",
    "log_hydration_entry",
    "resolve_hydration_target_for_user",
]


def get_hydration_today(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    clinician_limit_ml: int | None = None,
) -> dict[str, Any]:
    """Compute today's personalized FLOW v2 hydration target, BHI totals, electrolytes, and timeline."""
    hyd_res, target_ml, cons, tz_name = resolve_hydration_target_for_user(
        db, user, hot_climate=hot_climate, exercise_minutes=exercise_minutes, clinician_limit_ml=clinician_limit_ml
    )
    today, start_dt, end_dt = user_local_day_bounds(tz_name)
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
    effective_logged_ml = sum(round(e.hydration_ml * float(e.hydration_factor or 1.0)) for e in entries)
    total_na = sum(float((e.electrolytes_json or {}).get("sodium_mg", 0.0)) for e in entries)
    total_k = sum(float((e.electrolytes_json or {}).get("potassium_mg", 0.0)) for e in entries)
    basis = (
        "Clinician-specified limit applied."
        if clinician_limit_ml is not None
        else f"Personalized from body weight, activity, and {'warm climate + ' if hot_climate else ''}training duration."
    )
    return {
        "date": str(today),
        "target_ml": target_ml,
        "logged_ml": logged_ml,
        "effective_logged_ml": effective_logged_ml,
        "remaining_ml": max(0, target_ml - effective_logged_ml),
        "electrolytes_today": {"sodium_mg": round(total_na, 1), "potassium_mg": round(total_k, 1)},
        "basis": basis,
        "measurement_disclaimer": "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing.",
        "eah_caution_note": hyd_res.eah_caution_note,
        "hourly_clearance_cap_ml": hyd_res.hourly_clearance_cap_ml,
        "conservative_mode": cons.active,
        "conservative_notes": list(hyd_res.notes),
        "source_ids": list(dict.fromkeys([*hyd_res.source_ids, "maughan-bhi-2016"])),
        "beverage_catalog": serialize_beverage_catalog(),
        "presets": list_hydration_presets(db, user.id),
        "timeline": [serialize_hydration_entry(e) for e in entries],
    }


def log_hydration_entry(
    db: Session,
    user: User,
    *,
    amount_ml: int,
    evidence_id: str | None = None,
    beverage_type: str = "water",
    hydration_factor: float | None = None,
    electrolytes: Mapping[str, Any] | None = None,
    note: str | None = None,
) -> dict[str, Any]:
    """Log BHI-aware hydration (self-reported or evidence-backed) and sync Today's mission."""
    require_health_consent(db, user.id)
    if evidence_id is not None:
        validate_nutrition_evidence(
            db, user_id=user.id, evidence_id=evidence_id, expected_kind="hydration", require_accepted=True
        )

    resolved_type, factor, effective_ml, electrolytes_dict = resolve_beverage_hydration(
        amount_ml, beverage_type, custom_factor=hydration_factor, electrolytes_override=electrolytes
    )
    clean_note = note.strip()[:280] if note and note.strip() else None
    entry = ActivitySession(
        user_id=user.id,
        activity_type="hydration",
        hydration_ml=amount_ml,
        beverage_type=resolved_type,
        hydration_factor=factor,
        electrolytes_json=electrolytes_dict,
        note=clean_note,
        evidence_id=evidence_id,
    )
    db.add(entry)
    db.flush()

    sync_today_schedule_item(
        db,
        user,
        activity_type="hydration",
        new_status="done",
        details_patch={"hydration_session_id": entry.id, "amount_ml": amount_ml, "beverage_type": resolved_type, "effective_ml": effective_ml},
        commit=False,
    )
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=entry.id,
        payload={
            "user_id": user.id,
            "activity_type": "hydration",
            "hydration_ml": amount_ml,
            "beverage_type": resolved_type,
            "hydration_factor": factor,
            "effective_ml": effective_ml,
            "evidence_id": evidence_id,
        },
    )
    db.commit()
    db.refresh(entry)
    return serialize_hydration_entry(entry)


def delete_hydration_entry(db: Session, user: User, entry_id: str) -> dict[str, Any]:
    """Undo an owner-scoped hydration entry and return updated today summary."""
    require_health_consent(db, user.id)
    entry = db.get(ActivitySession, entry_id)
    if entry is None or entry.user_id != user.id or entry.activity_type != "hydration":
        raise VitalAppError(
            status_code=404,
            error_code="hydration_entry_not_found",
            title="Hydration Entry Not Found",
            detail="Hydration entry not found.",
        )

    db.delete(entry)
    emit_event(
        db,
        event_type="HYDRATION_ENTRY_DELETED",
        aggregate_type="activity_session",
        aggregate_id=entry_id,
        payload={"user_id": user.id, "hydration_ml": entry.hydration_ml},
    )
    db.commit()
    return get_hydration_today(db, user)


def get_hydration_history(db: Session, user: User, days: int = 7) -> dict[str, Any]:
    """Bucket hydration totals across the last `days` calendar dates in user local timezone."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz = resolve_hydration_tz(profile.timezone if profile else "Asia/Kolkata")
    local_today = datetime.now(tz).date()
    start_day = local_today - timedelta(days=days - 1)
    start_local_utc = datetime.combine(start_day, time.min, tzinfo=tz).astimezone(UTC)
    end_local_utc = datetime.combine(local_today, time.max, tzinfo=tz).astimezone(UTC)

    rows = db.scalars(
        select(ActivitySession)
        .where(
            ActivitySession.user_id == user.id,
            ActivitySession.activity_type == "hydration",
            ActivitySession.recorded_at >= start_local_utc,
            ActivitySession.recorded_at <= end_local_utc,
        )
        .order_by(ActivitySession.recorded_at.asc())
    ).all()

    by_day: dict[str, dict[str, Any]] = {
        (start_day + timedelta(days=offset)).isoformat(): {
            "date": (start_day + timedelta(days=offset)).isoformat(),
            "logged_ml": 0,
            "effective_ml": 0,
            "entries_count": 0,
        }
        for offset in range(days)
    }
    for entry in rows:
        utc_dt = ensure_utc(entry.recorded_at)
        if utc_dt is None:
            continue
        bucket = by_day.get(utc_dt.astimezone(tz).date().isoformat())
        if bucket is not None:
            bucket["logged_ml"] += int(entry.hydration_ml)
            bucket["effective_ml"] += round(entry.hydration_ml * float(entry.hydration_factor or 1.0))
            bucket["entries_count"] += 1

    return {"days": days, "timezone": tz.key, "history": list(by_day.values())}
