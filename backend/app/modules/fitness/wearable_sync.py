"""Consent-gated, idempotent Wearable / OS Health Sync service."""

import hashlib
import json
from datetime import timedelta
from typing import Any, Final, assert_never

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event
from app.modules.fitness.activity_service import enrich_cardio_metrics_and_prs
from app.modules.fitness.analytics_helpers import resolve_user_tz
from app.modules.fitness.models import ActivitySession
from app.modules.fitness.models_recovery import SleepLog, WearableSyncEvent
from app.modules.fitness.schemas import WearableSyncItem, WearableSyncRequest
from app.modules.gamification.service import award_xp_server_side
from app.modules.gamification.xp_rules import VerificationTier
from app.modules.identity.consents import require_consent, require_health_consent
from app.modules.identity.models import User, UserConsent

SENSOR_CONSENT_TYPE: Final[str] = "sensor_health_sync"


def _hash_sync_item(item: WearableSyncItem) -> str:
    canonical = json.dumps(item.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _resolve_wearable_xp_code(act_type: str, item: WearableSyncItem) -> str | None:
    if act_type == "workout" and item.duration_minutes > 0:
        return "complete_workout"
    if act_type in {"running", "cycling", "walking"} and (item.duration_minutes > 0 or item.distance_km > 0 or item.steps > 0):
        return "movement_goal"
    if act_type == "hydration" and item.hydration_ml > 0:
        return "hydration_target"
    return None


def _ingest_sleep_item(db: Session, user_id: str, provider: str, item: WearableSyncItem) -> str:
    tz = resolve_user_tz(db, user_id)
    if item.bedtime_utc is not None and item.wake_time_utc is not None:
        bed = ensure_utc(item.bedtime_utc) or utcnow()
        wake = ensure_utc(item.wake_time_utc) or utcnow()
        if wake <= bed:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_sleep_window",
                title="Invalid Sleep Window",
                detail="wake_time_utc must be after bedtime_utc.",
            )
        dur = item.sleep_hours or round((wake - bed).total_seconds() / 3600.0, 2)
    else:
        dur = float(item.sleep_hours or 7.0)
        wake = ensure_utc(item.recorded_at) or utcnow()
        bed = wake - timedelta(hours=dur)

    log_date = item.log_date or wake.astimezone(tz).date()
    row = SleepLog(user_id=user_id, log_date=log_date, bedtime_utc=bed, wake_time_utc=wake, duration_hours=dur, quality_1_to_5=item.quality_1_to_5, source=provider)
    db.add(row)
    db.flush()
    emit_event(
        db, event_type="SLEEP_LOGGED", aggregate_type="sleep_log", aggregate_id=row.id,
        payload={"user_id": user_id, "log_date": str(log_date), "duration_hours": dur, "provider": provider, "verification_tier": VerificationTier.T1_SENSOR.value},
    )
    return row.id


def sync_wearable_events(db: Session, user: User, payload: WearableSyncRequest) -> dict[str, Any]:
    """Ingest Apple Health / Health Connect / bridge events idempotently with T1_SENSOR provenance."""
    if not is_enabled(db, "wearable_health_sync", default=True):
        raise VitalAppError(status_code=403, error_code="wearable_sync_disabled", title="Wearable Sync Disabled", detail="Wearable health sync is currently disabled.")
    require_health_consent(db, user.id)
    require_consent(db, user.id, SENSOR_CONSENT_TYPE)

    existing_ext = set(db.scalars(select(WearableSyncEvent.external_id).where(WearableSyncEvent.user_id == user.id, WearableSyncEvent.provider == payload.provider)).all())
    synced_events: list[dict[str, Any]] = []
    deduped_count = 0
    xp_awarded_total = 0

    for item in payload.items:
        if item.external_id in existing_ext:
            deduped_count += 1
            continue
        existing_ext.add(item.external_id)

        sync_row = WearableSyncEvent(user_id=user.id, provider=payload.provider, external_id=item.external_id, data_kind=item.data_kind, payload_hash=_hash_sync_item(item))
        db.add(sync_row)
        db.flush()

        xp_awarded = 0
        match item.data_kind:
            case "sleep":
                ingested_id = _ingest_sleep_item(db, user.id, payload.provider, item)
            case "workout" | "running" | "cycling" | "walking" | "hydration" | "steps":
                act_type = "walking" if item.data_kind == "steps" else item.data_kind
                gps = enrich_cardio_metrics_and_prs(db, user_id=user.id, activity_type=act_type, distance_km=item.distance_km, duration_minutes=item.duration_minutes, gps_summary=item.gps_summary)
                act = ActivitySession(
                    user_id=user.id, activity_type=act_type, duration_minutes=item.duration_minutes,
                    distance_km=item.distance_km, steps=item.steps, hydration_ml=item.hydration_ml,
                    gps_summary=gps, sensor_supported=True, sync_provider=payload.provider,
                    external_sync_id=item.external_id, note=item.note, recorded_at=ensure_utc(item.recorded_at) or utcnow(),
                )
                db.add(act)
                db.flush()
                ingested_id = act.id
                emit_event(
                    db, event_type="ACTIVITY_CAPTURED", aggregate_type="activity_session", aggregate_id=act.id,
                    payload={"user_id": user.id, "activity_type": act_type, "steps": act.steps, "hydration_ml": act.hydration_ml, "provider": payload.provider, "external_id": item.external_id, "verification_tier": VerificationTier.T1_SENSOR.value},
                )
                xp_code = _resolve_wearable_xp_code(act_type, item)
                if xp_code:
                    xp_res = award_xp_server_side(db, user_id=user.id, activity_code=xp_code, source_event_key=f"wearable:{payload.provider}:{item.external_id}", verification_tier=VerificationTier.T1_SENSOR, commit=False)
                    xp_awarded = int(xp_res.get("xp_amount", 0))
                    xp_awarded_total += xp_awarded
            case unreachable:
                assert_never(unreachable)

        synced_events.append({"sync_event_id": sync_row.id, "external_id": item.external_id, "data_kind": item.data_kind, "ingested_id": ingested_id, "xp_awarded": xp_awarded})

    db.commit()
    return {
        "provider": payload.provider,
        "synced_count": len(synced_events),
        "deduped_count": deduped_count,
        "xp_awarded_total": xp_awarded_total,
        "verification_tier": VerificationTier.T1_SENSOR.value,
        "events": synced_events,
    }


def list_wearable_sync_status(db: Session, user: User) -> dict[str, Any]:
    """Return sensor_health_sync consent status, feature flag state, and recent sync receipts."""
    consent = db.scalar(select(UserConsent).where(UserConsent.user_id == user.id, UserConsent.consent_type == SENSOR_CONSENT_TYPE))
    total_count = int(db.scalar(select(func.count(WearableSyncEvent.id)).where(WearableSyncEvent.user_id == user.id)) or 0)
    recent = list(db.scalars(select(WearableSyncEvent).where(WearableSyncEvent.user_id == user.id).order_by(WearableSyncEvent.synced_at.desc()).limit(20)).all())
    return {
        "feature_enabled": is_enabled(db, "wearable_health_sync", default=True),
        "consent_type": SENSOR_CONSENT_TYPE,
        "consent_granted": bool(consent and consent.granted),
        "synced_count": total_count,
        "recent_events": [
            {"id": ev.id, "provider": ev.provider, "external_id": ev.external_id, "data_kind": ev.data_kind, "synced_at": format_utc_iso(ev.synced_at)}
            for ev in recent
        ],
    }
