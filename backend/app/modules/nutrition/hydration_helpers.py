"""Shared hydration target resolver, timezone helpers, and entry serialization."""

from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, format_utc_iso, validate_iana_timezone
from app.modules.fitness.models import ActivitySession
from app.modules.health.engine import (
    ConservativeProfile,
    HydrationTargetResult,
    calculate_hydration_target,
)
from app.modules.health.models import HealthMeasurement, HealthMetric
from app.modules.health.screening import screening_age_years
from app.modules.health.target_guardrails import evaluate_user_screening_profile
from app.modules.identity.models import User, UserProfile


def resolve_hydration_tz(tz_name: str | None) -> ZoneInfo:
    """Resolve IANA ZoneInfo safely with Asia/Kolkata default and UTC fallback."""
    try:
        return ZoneInfo(validate_iana_timezone(tz_name or "Asia/Kolkata"))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def resolve_hydration_target_for_user(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    clinician_limit_ml: int | None = None,
) -> tuple[HydrationTargetResult, int, ConservativeProfile, str]:
    """Unify hydration target computation onto calculate_hydration_target with renal/clinical caps."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=screening_age_years(profile),
        bmi=metric.bmi if metric else None,
        waist_to_height_ratio=metric.waist_to_height_ratio if metric else None,
    )
    hyd_res = calculate_hydration_target(
        weight_kg=meas.weight_kg if meas else None,
        hot_climate=hot_climate,
        exercise_minutes=exercise_minutes,
        conservative_profile=cons,
    )
    target_ml = clinician_limit_ml if clinician_limit_ml is not None else hyd_res.hydration_ml
    tz_name = profile.timezone if profile else "Asia/Kolkata"
    return hyd_res, target_ml, cons, tz_name


def serialize_hydration_entry(entry: ActivitySession) -> dict[str, Any]:
    """Serialize an ActivitySession hydration entry with BHI metadata."""
    factor = float(entry.hydration_factor or 1.0)
    return {
        "id": entry.id,
        "amount_ml": entry.hydration_ml,
        "beverage_type": entry.beverage_type or "water",
        "hydration_factor": factor,
        "effective_ml": round(entry.hydration_ml * factor),
        "electrolytes": dict(entry.electrolytes_json or {}),
        "note": entry.note,
        "evidence_id": entry.evidence_id,
        "verification_label": "Photo Captured" if entry.evidence_id else "Self Reported",
        "recorded_at": format_utc_iso(entry.recorded_at),
    }
