"""Activity session logging, cardio pace/distance PRs, and local-timezone activity history."""

from datetime import UTC, datetime, time, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.analytics_helpers import resolve_user_tz
from app.modules.fitness.models import ActivitySession
from app.modules.fitness.schemas import ActivityLogRequest
from app.modules.fitness.session_helpers import upsert_personal_record
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence


def enrich_cardio_metrics_and_prs(
    db: Session,
    *,
    user_id: str,
    activity_type: str,
    distance_km: float,
    duration_minutes: int,
    gps_summary: dict[str, Any],
) -> dict[str, Any]:
    """Compute pace/speed for running/cycling/walking and upsert distance & fastest-pace PRs."""
    summary = dict(gps_summary or {})
    if activity_type in {"running", "cycling", "walking"} and distance_km > 0 and duration_minutes > 0:
        pace_sec_per_km = round((duration_minutes * 60.0) / distance_km, 1)
        speed_kmh = round(distance_km / (duration_minutes / 60.0), 2)
        summary["pace_sec_per_km"] = pace_sec_per_km
        summary["speed_kmh"] = speed_kmh
        upsert_personal_record(
            db,
            user_id=user_id,
            exercise_name=activity_type,
            record_type="distance_km",
            value=round(distance_km, 2),
        )
        upsert_personal_record(
            db,
            user_id=user_id,
            exercise_name=activity_type,
            record_type="fastest_pace_sec_per_km",
            value=pace_sec_per_km,
            lower_is_better=True,
        )
    return summary


def serialize_activity(act: ActivitySession, *, tz_key: str | None = None) -> dict[str, Any]:
    """Serialize an ActivitySession row with pace and sync provenance."""
    gps = dict(act.gps_summary or {})
    pace = gps.get("pace_sec_per_km")
    if pace is None and act.distance_km > 0 and act.duration_minutes > 0:
        pace = round((act.duration_minutes * 60.0) / act.distance_km, 1)
    return {
        "id": act.id,
        "activity_type": act.activity_type,
        "duration_minutes": act.duration_minutes,
        "distance_km": act.distance_km,
        "steps": act.steps,
        "hydration_ml": act.hydration_ml,
        "gps_summary": gps,
        "pace_sec_per_km": pace,
        "sensor_supported": act.sensor_supported,
        "sync_provider": act.sync_provider,
        "external_sync_id": act.external_sync_id,
        "evidence_id": act.evidence_id,
        "note": act.note,
        "recorded_at": format_utc_iso(act.recorded_at),
    }


def log_activity(db: Session, user: User, payload: ActivityLogRequest) -> ActivitySession:
    """Log walking/running/cycling/hydration/yoga/sleep/cooking with pace PRs and evidence check."""
    require_health_consent(db, user.id)
    if payload.evidence_id is not None:
        ev = db.get(ActivityEvidence, payload.evidence_id)
        if not ev:
            raise VitalAppError(
                status_code=404,
                error_code="evidence_not_found",
                title="Evidence Not Found",
                detail="Referenced activity evidence was not found.",
            )
        if ev.user_id != user.id:
            raise VitalAppError(
                status_code=403,
                error_code="evidence_forbidden",
                title="Evidence Access Denied",
                detail="Activity evidence belongs to another user.",
            )
        if ev.status != "evidence_accepted":
            raise VitalAppError(
                status_code=400,
                error_code="evidence_not_accepted",
                title="Evidence Not Accepted",
                detail="Activity evidence must be accepted before linking.",
            )

    gps_summary = enrich_cardio_metrics_and_prs(
        db,
        user_id=user.id,
        activity_type=payload.activity_type,
        distance_km=payload.distance_km,
        duration_minutes=payload.duration_minutes,
        gps_summary=payload.gps_summary,
    )
    act = ActivitySession(
        user_id=user.id,
        activity_type=payload.activity_type,
        duration_minutes=payload.duration_minutes,
        distance_km=payload.distance_km,
        steps=payload.steps,
        hydration_ml=payload.hydration_ml,
        gps_summary=gps_summary,
        sensor_supported=payload.sensor_supported,
        evidence_id=payload.evidence_id,
    )
    db.add(act)
    db.flush()
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=act.id,
        payload={
            "user_id": user.id,
            "activity_type": act.activity_type,
            "hydration_ml": act.hydration_ml,
            "steps": act.steps,
            "distance_km": act.distance_km,
            "pace_sec_per_km": gps_summary.get("pace_sec_per_km"),
        },
    )
    db.commit()
    db.refresh(act)
    return act


def get_activity_history(
    db: Session, user: User, *, days: int = 14, activity_type: str | None = None
) -> dict[str, Any]:
    """Return user's activity sessions over the last `days` local days with optional type filter."""
    tz = resolve_user_tz(db, user.id)
    local_today = datetime.now(tz).date()
    start_day = local_today - timedelta(days=days - 1)
    start_utc = datetime.combine(start_day, time.min, tzinfo=tz).astimezone(UTC)
    end_utc = datetime.combine(local_today, time.max, tzinfo=tz).astimezone(UTC)

    stmt = select(ActivitySession).where(
        ActivitySession.user_id == user.id,
        ActivitySession.recorded_at >= start_utc,
        ActivitySession.recorded_at <= end_utc,
    )
    normalized_type = activity_type.strip().lower() if activity_type and activity_type.strip() else None
    if normalized_type:
        stmt = stmt.where(ActivitySession.activity_type == normalized_type)

    rows = list(db.scalars(stmt.order_by(ActivitySession.recorded_at.desc())).all())
    items = []
    for row in rows:
        item = serialize_activity(row)
        rec_utc = ensure_utc(row.recorded_at)
        item["local_date"] = str(rec_utc.astimezone(tz).date()) if rec_utc is not None else None
        items.append(item)

    return {
        "days": days,
        "activity_type": normalized_type,
        "timezone": tz.key,
        "summary": {
            "count": len(items),
            "total_duration_minutes": sum(r.duration_minutes for r in rows),
            "total_distance_km": round(sum(r.distance_km for r in rows), 2),
            "total_steps": sum(r.steps for r in rows),
        },
        "items": items,
    }
