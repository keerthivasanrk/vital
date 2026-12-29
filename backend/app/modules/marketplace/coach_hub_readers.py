"""Consent-scoped client adherence readers and deterministic VITA Coach Assist synthesizer."""

from __future__ import annotations

from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.modules.coach.safety_output import audit_assistant_output, strip_prompt_injection
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import ReadinessCheckin, SleepLog
from app.modules.health.models import HealthMeasurement, HealthTarget
from app.modules.identity.models import UserProfile, UserSettings
from app.modules.nutrition.models import Meal


def _client_tz(profile: UserProfile | None) -> ZoneInfo:
    try:
        return ZoneInfo(profile.timezone if profile and profile.timezone else "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return ZoneInfo("UTC")


def _read_meals_scope(db: Session, client_id: str, *, tz: ZoneInfo, no_numbers_mode: bool) -> dict[str, Any]:
    week_start = datetime.combine(datetime.now(tz).date() - timedelta(days=6), time.min, tzinfo=tz)
    meals = db.scalars(
        select(Meal).where(Meal.user_id == client_id, Meal.logged_at >= week_start.astimezone(UTC))
    ).all()
    days_logged = {(ensure_utc(m.logged_at) or utcnow()).astimezone(tz).date().isoformat() for m in meals}
    target = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == client_id, HealthTarget.is_active.is_(True))
    )
    if no_numbers_mode:
        band = "steady" if len(days_logged) >= 4 else ("building" if days_logged else "starting")
        return {
            "meals_logged_7d": len(meals),
            "days_with_meals_7d": len(days_logged),
            "consistency_band": band,
            "no_numbers_mode": True,
            "disclaimer": "Non-diagnostic nutrition rhythm summary; numeric details hidden per client preference.",
        }
    day_div = max(1, len(days_logged))
    avg_kcal = round(sum(m.total_calories for m in meals) / day_div, 1) if meals else 0.0
    avg_prot = round(sum(m.total_protein_g for m in meals) / day_div, 1) if meals else 0.0
    prot_pct = round((avg_prot / target.protein_g) * 100.0, 1) if target and target.protein_g > 0 and meals else None
    return {
        "meals_logged_7d": len(meals),
        "days_with_meals_7d": len(days_logged),
        "avg_daily_calories": avg_kcal,
        "avg_daily_protein_g": avg_prot,
        "target_calories": target.calorie_target_kcal if target else None,
        "protein_adherence_pct": prot_pct,
        "no_numbers_mode": False,
        "disclaimer": "Wellness nutrition summary only; non-diagnostic.",
    }


def _read_workouts_scope(db: Session, client_id: str, *, tz: ZoneInfo) -> dict[str, Any]:
    local_today = datetime.now(tz).date()
    week_start, month_start = local_today - timedelta(days=6), local_today - timedelta(days=29)
    sessions_30d = db.scalars(
        select(WorkoutSession)
        .where(WorkoutSession.user_id == client_id, WorkoutSession.scheduled_date >= month_start)
        .order_by(desc(WorkoutSession.completed_at), desc(WorkoutSession.scheduled_date))
    ).all()
    completed_7d = [s for s in sessions_30d if s.status == "completed" and s.scheduled_date >= week_start]
    completed_30d = [s for s in sessions_30d if s.status == "completed"]
    scheduled_7d = [s for s in sessions_30d if s.scheduled_date >= week_start and s.status != "cancelled"]
    activities = db.scalars(
        select(ActivitySession).where(
            ActivitySession.user_id == client_id,
            ActivitySession.recorded_at >= utcnow() - timedelta(days=7),
            ActivitySession.activity_type.in_(("workout", "running", "cycling", "walking", "yoga")),
        )
    ).all()
    latest = completed_30d[0] if completed_30d else None
    return {
        "completed_sessions_7d": len(completed_7d),
        "completed_sessions_30d": len(completed_30d),
        "scheduled_sessions_7d": len(scheduled_7d),
        "activity_sessions_7d": len(activities),
        "total_active_minutes_7d": sum(int(a.duration_minutes) for a in activities),
        "latest_workout_title": latest.title if latest else None,
        "latest_completed_at": format_utc_iso(latest.completed_at) if latest else None,
    }


def _read_measurements_scope(
    db: Session, client_id: str, *, include_body_metrics: bool, settings: UserSettings | None
) -> dict[str, Any]:
    rows = db.scalars(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == client_id)
        .order_by(desc(HealthMeasurement.recorded_at))
        .limit(2)
    ).all()
    latest, prev = (rows[0] if rows else None), (rows[1] if len(rows) > 1 else None)
    hide_numbers = bool(
        not include_body_metrics or (settings and (settings.no_numbers_mode or settings.hide_weight_trends))
    )
    if hide_numbers:
        return {
            "numbers_hidden": True,
            "no_numbers_mode": bool(settings and settings.no_numbers_mode),
            "adherence_status": "logged" if latest else "not_logged",
            "latest_recorded_at": format_utc_iso(latest.recorded_at) if latest else None,
        }
    trend = "baseline"
    if latest and prev and latest.weight_kg is not None and prev.weight_kg is not None:
        diff = latest.weight_kg - prev.weight_kg
        trend = "steady" if abs(diff) < 0.3 else ("down" if diff < 0 else "up")
    return {
        "numbers_hidden": False,
        "no_numbers_mode": False,
        "latest_weight_kg": latest.weight_kg if latest else None,
        "weight_trend": trend,
        "activity_level": latest.activity_level if latest else None,
        "latest_recorded_at": format_utc_iso(latest.recorded_at) if latest else None,
    }


def _read_checkins_scope(db: Session, client_id: str, *, tz: ZoneInfo) -> dict[str, Any]:
    start_day = datetime.now(tz).date() - timedelta(days=6)
    latest_ready = db.scalar(
        select(ReadinessCheckin)
        .where(ReadinessCheckin.user_id == client_id)
        .order_by(desc(ReadinessCheckin.checkin_date), desc(ReadinessCheckin.created_at))
    )
    sleeps = db.scalars(
        select(SleepLog).where(SleepLog.user_id == client_id, SleepLog.log_date >= start_day)
    ).all()
    avg_sleep = round(sum(s.duration_hours for s in sleeps) / len(sleeps), 1) if sleeps else None
    return {
        "latest_readiness": (
            {
                "checkin_date": str(latest_ready.checkin_date),
                "score": latest_ready.score,
                "band": latest_ready.band,
                "sleep_hours": latest_ready.sleep_hours,
                "soreness_1_to_5": latest_ready.soreness_1_to_5,
                "stress_1_to_5": latest_ready.stress_1_to_5,
                "recommendation": latest_ready.recommendation,
            }
            if latest_ready
            else None
        ),
        "sleep_logs_7d": len(sleeps),
        "sleep_avg_hours_7d": avg_sleep,
    }


def build_consented_sections(
    db: Session,
    client_id: str,
    *,
    granted_scopes: list[str],
    include_body_metrics: bool,
    profile: UserProfile | None,
    settings: UserSettings | None,
) -> dict[str, Any]:
    """Read ONLY data sections authorized by active ConsentGrant scopes."""
    tz = _client_tz(profile)
    no_numbers = bool(settings and settings.no_numbers_mode)
    sections: dict[str, Any] = {}
    if "workouts" in granted_scopes:
        sections["workouts"] = _read_workouts_scope(db, client_id, tz=tz)
    if "meals" in granted_scopes:
        sections["meals"] = _read_meals_scope(db, client_id, tz=tz, no_numbers_mode=no_numbers)
    if "measurements" in granted_scopes:
        sections["measurements"] = _read_measurements_scope(
            db, client_id, include_body_metrics=include_body_metrics, settings=settings
        )
    if "checkins" in granted_scopes:
        sections["checkins"] = _read_checkins_scope(db, client_id, tz=tz)
    return sections


def synthesize_vita_assist_draft(
    *,
    client_name: str,
    granted_scopes: list[str],
    sections: dict[str, Any],
    no_numbers_mode: bool,
    focus_area: str,
    coach_prompt: str | None,
) -> tuple[str, list[str]]:
    """Deterministically draft a non-diagnostic VITA Coach Assist note over consented scopes only."""
    highlights: list[str] = []
    adjustments: list[str] = []
    if "workouts" in sections:
        cnt = sections["workouts"]["completed_sessions_7d"]
        highlights.append(f"{client_name} completed {cnt} workout session(s) in the last 7 days.")
        adjustments.append(
            "Celebrate consistency and reinforce progressive form cues."
            if cnt >= 2
            else "Offer an Express 20-minute home session to reduce friction this week."
        )
    if "meals" in sections:
        m = sections["meals"]
        if no_numbers_mode:
            highlights.append(f"Meal logging rhythm is {m['consistency_band']} across {m['days_with_meals_7d']} day(s).")
        else:
            highlights.append(
                f"Logged {m['meals_logged_7d']} meal(s) across {m['days_with_meals_7d']} day(s) averaging {m['avg_daily_protein_g']} g protein/day."
            )
        adjustments.append("Suggest one practical protein-forward thali or curd swap aligned to preferences.")
    if "checkins" in sections:
        ready = sections["checkins"]["latest_readiness"]
        if ready:
            highlights.append(f"Latest readiness is '{ready['band']}' (soreness {ready['soreness_1_to_5']}/5, sleep {ready['sleep_hours']} h).")
            if ready["band"] == "recover":
                adjustments.append("Recommend a Planned Recovery Day or gentle mobility flow instead of heavy intensity.")
        elif sections["checkins"]["sleep_avg_hours_7d"] is not None:
            highlights.append(f"7-day average sleep is {sections['checkins']['sleep_avg_hours_7d']} h.")
    if "measurements" in sections:
        highlights.append(f"Check-in measurements status: {sections['measurements']['adherence_status']}.")
    if coach_prompt:
        clean_prompt = strip_prompt_injection(coach_prompt)
        if clean_prompt:
            adjustments.append(f"Coach focus ({focus_area}): {clean_prompt[:140]}")
    raw_draft = " ".join(highlights) if highlights else f"Supportive check-in ready for {client_name} ({', '.join(granted_scopes)})."
    return audit_assistant_output(raw_draft, tool_numbers=sections, is_no_numbers=no_numbers_mode).reply_text, adjustments
