"""Fitness, hydration preset, sleep, readiness, recovery, and wearable sections for DPDP export."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.fitness.models import (
    DailyScheduleItem,
    PersonalRecord,
    WorkoutPlan,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.models_recovery import (
    HydrationPreset,
    ReadinessCheckin,
    RecoverySession,
    SleepLog,
    WearableSyncEvent,
)


def build_fitness_recovery_export_sections(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize Phase 4 recovery, wearable, and extended fitness tables for DPDP export."""
    presets = db.scalars(
        select(HydrationPreset).where(HydrationPreset.user_id == user_id)
    ).all()
    sleep_logs = db.scalars(select(SleepLog).where(SleepLog.user_id == user_id)).all()
    checkins = db.scalars(
        select(ReadinessCheckin).where(ReadinessCheckin.user_id == user_id)
    ).all()
    recovery = db.scalars(
        select(RecoverySession).where(RecoverySession.user_id == user_id)
    ).all()
    wearable = db.scalars(
        select(WearableSyncEvent).where(WearableSyncEvent.user_id == user_id)
    ).all()
    workout_plans = db.scalars(
        select(WorkoutPlan).where(WorkoutPlan.user_id == user_id)
    ).all()
    workout_sets = db.scalars(
        select(WorkoutSet)
        .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
        .where(WorkoutSession.user_id == user_id)
    ).all()
    personal_records = db.scalars(
        select(PersonalRecord).where(PersonalRecord.user_id == user_id)
    ).all()
    schedule_items = db.scalars(
        select(DailyScheduleItem).where(DailyScheduleItem.user_id == user_id)
    ).all()

    return {
        "hydration_presets": [
            {
                "id": p.id,
                "label": p.label,
                "volume_ml": p.volume_ml,
                "beverage_type": p.beverage_type,
                "is_default": p.is_default,
                "updated_at": format_utc_iso(p.updated_at),
            }
            for p in presets
        ],
        "sleep_logs": [
            {
                "id": s.id,
                "log_date": str(s.log_date),
                "bedtime_utc": format_utc_iso(s.bedtime_utc),
                "wake_time_utc": format_utc_iso(s.wake_time_utc),
                "duration_hours": s.duration_hours,
                "quality_1_to_5": s.quality_1_to_5,
                "source": s.source,
                "created_at": format_utc_iso(s.created_at),
            }
            for s in sleep_logs
        ],
        "readiness_checkins": [
            {
                "id": rc.id,
                "checkin_date": str(rc.checkin_date),
                "sleep_hours": rc.sleep_hours,
                "soreness_1_to_5": rc.soreness_1_to_5,
                "stress_1_to_5": rc.stress_1_to_5,
                "resting_hr_delta": rc.resting_hr_delta,
                "score": rc.score,
                "band": rc.band,
                "recommendation": rc.recommendation,
                "inputs_json": rc.inputs_json,
                "created_at": format_utc_iso(rc.created_at),
            }
            for rc in checkins
        ],
        "recovery_sessions": [
            {
                "id": rs.id,
                "protocol_key": rs.protocol_key,
                "category": rs.category,
                "duration_minutes": rs.duration_minutes,
                "completed_at": format_utc_iso(rs.completed_at),
                "note": rs.note,
            }
            for rs in recovery
        ],
        "wearable_sync_events": [
            {
                "id": w.id,
                "provider": w.provider,
                "external_id": w.external_id,
                "data_kind": w.data_kind,
                "payload_hash": w.payload_hash,
                "synced_at": format_utc_iso(w.synced_at),
            }
            for w in wearable
        ],
        "workout_plans": [
            {
                "id": wp.id,
                "title": wp.title,
                "primary_objective": wp.primary_objective,
                "training_style": wp.training_style,
                "weekly_days": wp.weekly_days,
                "session_minutes": wp.session_minutes,
                "plan_structure": wp.plan_structure,
                "is_active": wp.is_active,
                "created_at": format_utc_iso(wp.created_at),
            }
            for wp in workout_plans
        ],
        "workout_sets": [
            {
                "id": ws.id,
                "session_id": ws.session_id,
                "exercise_id": ws.exercise_id,
                "exercise_name": ws.exercise_name,
                "set_number": ws.set_number,
                "reps": ws.reps,
                "weight_kg": ws.weight_kg,
                "duration_seconds": ws.duration_seconds,
                "completed": ws.completed,
                "rpe": ws.rpe,
                "rir": ws.rir,
                "is_pr": ws.is_pr,
            }
            for ws in workout_sets
        ],
        "personal_records": [
            {
                "id": pr.id,
                "exercise_name": pr.exercise_name,
                "record_type": pr.record_type,
                "value": pr.value,
                "previous_value": pr.previous_value,
                "achieved_at": format_utc_iso(pr.achieved_at),
            }
            for pr in personal_records
        ],
        "daily_schedule_items": [
            {
                "id": item.id,
                "schedule_date": str(item.schedule_date),
                "scheduled_time": item.scheduled_time,
                "activity_type": item.activity_type,
                "title": item.title,
                "status": item.status,
                "details": item.details,
                "updated_at": format_utc_iso(item.updated_at),
            }
            for item in schedule_items
        ],
    }
