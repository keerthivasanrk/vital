"""PAR-Q+ health screening and Conservative Mode persistence."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.outbox import emit_event
from app.modules.health.calculations import recalculate_for_user
from app.modules.health.engine import evaluate_conservative_mode
from app.modules.health.models import HealthMetric, UserHealthScreening
from app.modules.health.schemas import HealthScreeningRequest
from app.modules.health.target_guardrails import evaluate_user_screening_profile
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.identity.service import (
    calculate_age_years,
    register_onboarding_stage_handler,
)


def screening_age_years(profile: UserProfile | None) -> int:
    """Resolve adult age from user profile DOB or conservative adult fallback."""
    if profile and profile.date_of_birth:
        return calculate_age_years(profile.date_of_birth, timezone_name=profile.timezone)
    return 25


def get_user_screening(db: Session, user: User) -> dict[str, Any]:
    """Return persisted PAR-Q+ / medical screening state and evaluated Conservative Mode."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    latest_metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    row, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=screening_age_years(profile),
        bmi=latest_metric.bmi if latest_metric else None,
        waist_to_height_ratio=latest_metric.waist_to_height_ratio if latest_metric else None,
    )
    return {
        "user_id": user.id,
        "parq_responses": dict(row.parq_responses) if row else {},
        "parq_flagged": row.parq_flagged if row else False,
        "conditions": list(row.conditions) if row else [],
        "medications": list(row.medications) if row else [],
        "pregnancy_or_breastfeeding": row.pregnancy_or_breastfeeding if row else False,
        "injuries": list(row.injuries) if row else [],
        "ed_safeguard_flag": row.ed_safeguard_flag if row else False,
        "conservative_mode": cons.active,
        "conservative_reasons": cons.triggers,
        "needs_clinical_review": cons.needs_clinical_review,
        "block_deficit": cons.block_deficit,
        "max_deficit_kcal": cons.max_deficit_kcal,
        "max_protein_per_kg": cons.max_protein_per_kg,
        "suggest_no_numbers": cons.suggest_no_numbers,
        "no_numbers_mode": bool(settings and settings.no_numbers_mode),
        "notices": cons.notices,
        "source_ids": cons.source_ids,
        "updated_at": format_utc_iso(row.updated_at) if row else None,
    }


def upsert_health_screening(
    db: Session, user: User, payload: HealthScreeningRequest
) -> dict[str, Any]:
    """Store PAR-Q+ screening, compute Conservative Mode, and recalculate health targets."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    latest_metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    parq_flagged = bool(payload.parq_flagged or any(payload.parq_responses.values()))
    cons = evaluate_conservative_mode(
        parq_flagged=parq_flagged,
        parq_responses=payload.parq_responses,
        conditions=payload.conditions,
        medications=payload.medications,
        pregnancy_or_breastfeeding=payload.pregnancy_or_breastfeeding,
        injuries=payload.injuries,
        ed_safeguard_flag=payload.ed_safeguard_flag,
        age_years=screening_age_years(profile),
        bmi=latest_metric.bmi if latest_metric else None,
        waist_to_height_ratio=latest_metric.waist_to_height_ratio if latest_metric else None,
    )

    row = db.scalar(
        select(UserHealthScreening).where(UserHealthScreening.user_id == user.id)
    )
    if row is None:
        row = UserHealthScreening(user_id=user.id)
        db.add(row)
    row.parq_responses = dict(payload.parq_responses)
    row.parq_flagged = parq_flagged
    row.conditions = list(payload.conditions)
    row.medications = list(payload.medications)
    row.pregnancy_or_breastfeeding = payload.pregnancy_or_breastfeeding
    row.injuries = list(payload.injuries)
    row.ed_safeguard_flag = payload.ed_safeguard_flag
    row.conservative_mode = cons.active
    row.conservative_reasons = cons.triggers
    row.needs_clinical_review = cons.needs_clinical_review
    db.flush()

    if payload.apply_no_numbers_suggestion is not None and settings is not None:
        settings.no_numbers_mode = payload.apply_no_numbers_suggestion

    emit_event(
        db,
        event_type="HEALTH_SCREENING_UPDATED",
        aggregate_type="user_health_screening",
        aggregate_id=row.id,
        payload={
            "user_id": user.id,
            "conservative_mode": cons.active,
            "triggers": cons.triggers,
        },
    )
    db.commit()
    recalculate_for_user(db, user, commit=True)
    return get_user_screening(db, user)


def _handle_onboarding_stage_8(db: Session, user: User, data: dict[str, object]) -> None:
    payload_data = dict(data)
    if (
        "apply_no_numbers_suggestion" not in payload_data
        and "no_numbers_mode" in payload_data
    ):
        payload_data["apply_no_numbers_suggestion"] = payload_data["no_numbers_mode"]
    req = HealthScreeningRequest.model_validate(payload_data)
    upsert_health_screening(db, user, req)


register_onboarding_stage_handler(8, _handle_onboarding_stage_8)
