"""Consistency active-day counting and honest verification tier detection for Battles & Leaderboards."""

from datetime import UTC, date, datetime
from typing import Final
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import RecoverySession, SleepLog, WearableSyncEvent
from app.modules.gamification.models import XpLedger
from app.modules.nutrition.models import Meal
from app.modules.verification.models import ActivityEvidence

_TIER_PRIORITY: Final[dict[str, int]] = {
    "logged": 0,
    "sensor_verified": 1,
    "camera_verified": 2,
    "pose_verified": 3,
}


def is_pose_evidence(ev: ActivityEvidence) -> bool:
    """Return True if an accepted non-demo ActivityEvidence carries pose verification metadata."""
    prov = (ev.provider_name or "").lower()
    return (
        "pose" in prov
        or "movenet" in prov
        or bool((ev.sensor_metadata or {}).get("pose_verified"))
        or bool((ev.quality_metrics or {}).get("pose_verified"))
    )


def pick_higher_tier(current: str | None, candidate: str) -> str:
    """Return whichever verification tier carries stronger provenance."""
    if current is None:
        return candidate
    if _TIER_PRIORITY.get(candidate, 0) >= _TIER_PRIORITY.get(current, 0):
        return candidate
    return current


def local_date_for(dt: datetime, tz: ZoneInfo) -> date:
    """Convert a naive or tz-aware UTC timestamp into a local calendar date."""
    utc_dt = ensure_utc(dt) or datetime.now(UTC)
    return utc_dt.astimezone(tz).date()


def measure_consistency_window(
    db: Session, user_id: str, start_d: date, end_d: date, tz: ZoneInfo
) -> float:
    """Score consistency via active healthy days plus verified action depth."""
    active_days: set[date] = set()
    actions = 0
    for ws in db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.status == "completed",
            WorkoutSession.scheduled_date >= start_d,
            WorkoutSession.scheduled_date <= end_d,
        )
    ).all():
        active_days.add(ws.scheduled_date)
        actions += 1
    for act in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all():
        d = local_date_for(act.recorded_at, tz)
        if start_d <= d <= end_d and (act.steps > 0 or act.hydration_ml > 0 or act.duration_minutes > 0):
            active_days.add(d)
            actions += 1
    for meal in db.scalars(select(Meal).where(Meal.user_id == user_id)).all():
        d = local_date_for(meal.logged_at, tz)
        if start_d <= d <= end_d:
            active_days.add(d)
            actions += 1
    for rec in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all():
        d = local_date_for(rec.completed_at, tz)
        if start_d <= d <= end_d:
            active_days.add(d)
            actions += 1
    for sl in db.scalars(
        select(SleepLog).where(
            SleepLog.user_id == user_id, SleepLog.log_date >= start_d, SleepLog.log_date <= end_d
        )
    ).all():
        active_days.add(sl.log_date)
        actions += 1
    for xp in db.scalars(
        select(XpLedger).where(XpLedger.user_id == user_id, XpLedger.activity_code != "weekly_challenge")
    ).all():
        d = local_date_for(xp.created_at, tz)
        if start_d <= d <= end_d:
            active_days.add(d)
            actions += 1
    return float(len(active_days) * 10 + actions)


def resolve_battle_verification_tier(
    db: Session, user_id: str, start_d: date, end_d: date, tz: ZoneInfo
) -> str:
    """Resolve highest honest verification badge in a Battle window (pose/camera/sensor/logged)."""
    has_pose, has_camera, has_sensor = False, False, False
    for ev in db.scalars(
        select(ActivityEvidence).where(
            ActivityEvidence.user_id == user_id, ActivityEvidence.status == "evidence_accepted"
        )
    ).all():
        if ev.is_demo or not (start_d <= local_date_for(ev.created_at, tz) <= end_d):
            continue
        if ev.sensor_supported:
            has_sensor = True
        if is_pose_evidence(ev):
            has_pose = True
        else:
            has_camera = True
    for act in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all():
        if not (start_d <= local_date_for(act.recorded_at, tz) <= end_d):
            continue
        if bool((act.gps_summary or {}).get("pose_verified")):
            has_pose = True
        if act.sensor_supported:
            has_sensor = True
    for sync_ev in db.scalars(select(WearableSyncEvent).where(WearableSyncEvent.user_id == user_id)).all():
        if start_d <= local_date_for(sync_ev.synced_at, tz) <= end_d:
            has_sensor = True
    if has_pose:
        return "pose_verified"
    if has_camera:
        return "camera_verified"
    if has_sensor:
        return "sensor_verified"
    return "logged"
