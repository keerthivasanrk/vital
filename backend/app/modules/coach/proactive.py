"""Calm, capped, quiet-hour-aware proactive insights engine for VITA v2."""

from datetime import datetime, time
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, utcnow, validate_iana_timezone
from app.modules.fitness.progression_engine import compute_training_analytics
from app.modules.fitness.recovery_service import get_recovery_overview
from app.modules.gamification.service import get_gamification_profile
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.nutrition.service import (
    get_daily_nutrition_summary,
    get_hydration_today,
    get_nutrition_history,
)
from app.modules.platform.notification_scheduler import _is_in_quiet_hours, _parse_hhmm


def _day_block_for_hour(hour: int) -> str:
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 17:
        return "afternoon"
    return "evening"


def _build_candidates(
    db: Session, user: User, *, day_block: str, local_date: str, no_numbers: bool
) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []

    rec = get_recovery_overview(db, user)
    readiness = rec.get("today_readiness")
    analytics = compute_training_analytics(db, user.id, days=7)
    weekly_sets = sum((analytics.get("weekly_set_volume") or {}).values())
    if (readiness and (readiness.get("band") == "recover" or int(readiness.get("score", 100)) < 45)) or (
        weekly_sets >= 60 and not rec.get("is_planned_recovery_day")
    ):
        score_hint = "" if (no_numbers or not readiness) else f" (Readiness {readiness['score']}/100)"
        candidates.append(
            {
                "id": f"insight:{local_date}:{day_block}:recovery",
                "category": "recovery",
                "title": "Gentle Recovery Check-In",
                "message": f"Your body signals recovery priority today{score_hint}. A light mobility flow or Planned Recovery Day keeps 100% Momentum.",
                "day_block": day_block,
                "local_date": local_date,
                "suggested_action": {"action_type": "activate_recovery_day", "label": "Take Planned Recovery Day"},
                "source_ids": ["aasm-sleep-2015", "acsm-progression-2009"],
            }
        )

    nutr_today = get_daily_nutrition_summary(db, user)
    hist = get_nutrition_history(db, user, days=3)
    target_p = float((nutr_today.get("targets") or {}).get("protein_g") or 0)
    rem_p = float((nutr_today.get("remaining") or {}).get("protein_g") or 0)
    logged_days = [r for r in hist.get("history", []) if int(r.get("meals", 0)) > 0]
    avg_p = sum(float(r.get("protein_g", 0)) for r in logged_days) / len(logged_days) if logged_days else 0.0
    if target_p > 0 and ((logged_days and avg_p < 0.85 * target_p) or rem_p >= 15.0):
        detail = (
            "Consider a protein-rich Indian dish like moong dal chilla, paneer bhurji, or curd in your next meal."
            if no_numbers
            else f"About {round(rem_p)} g protein remains toward today's {round(target_p)} g target (3-day avg {round(avg_p)} g)."
        )
        candidates.append(
            {
                "id": f"insight:{local_date}:{day_block}:nutrition",
                "category": "nutrition",
                "title": "Steady Protein Support",
                "message": detail,
                "day_block": day_block,
                "local_date": local_date,
                "suggested_action": {"action_type": "open_fuel_next_meal", "label": "See Meal Options"},
                "source_ids": ["issn-protein-2017", "icmr-nin-dgi-2024"],
            }
        )

    hyd = get_hydration_today(db, user)
    rem_ml = int(hyd.get("remaining_ml") or 0)
    tgt_ml = int(hyd.get("target_ml") or 2500)
    if int(hyd.get("logged_ml") or 0) < int(0.75 * tgt_ml) and rem_ml >= 300:
        hyd_msg = (
            "Steady sips across the day support energy and focus without rushing."
            if no_numbers
            else f"{rem_ml} mL remains toward today's {tgt_ml} mL fluid baseline—sip steadily under 800 mL/hr."
        )
        candidates.append(
            {
                "id": f"insight:{local_date}:{day_block}:hydration",
                "category": "hydration",
                "title": "Calm Hydration Pacing",
                "message": hyd_msg,
                "day_block": day_block,
                "local_date": local_date,
                "suggested_action": {"action_type": "log_hydration", "amount_ml": 250},
                "source_ids": ["efsa-water-2010", "maughan-bhi-2016"],
            }
        )

    gamif = get_gamification_profile(db, user)
    candidates.append(
        {
            "id": f"insight:{local_date}:{day_block}:consistency",
            "category": "consistency",
            "title": "Steady Rhythm Check",
            "message": f"You are Level {gamif['level']} ({gamif['title']}). One small healthy choice today keeps your Rhythm moving.",
            "day_block": day_block,
            "local_date": local_date,
            "suggested_action": {"action_type": "view_daily_schedule", "label": "View Today"},
            "source_ids": ["bct-mhealth-2023"],
        }
    )
    return candidates


def get_proactive_insights(
    db: Session,
    user: User,
    *,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Return <= 1 non-muted proactive insight for the current day block outside quiet hours."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))

    tz_raw = profile.timezone if profile else "Asia/Kolkata"
    try:
        user_tz = ZoneInfo(validate_iana_timezone(tz_raw))
    except InvalidTimezoneError:
        user_tz = ZoneInfo("UTC")

    now_local = (now_utc or utcnow()).astimezone(user_tz)
    day_block = _day_block_for_hour(now_local.hour)
    local_date = now_local.date().isoformat()

    q_start = _parse_hhmm(prefs.quiet_hours_start if prefs else "22:30", time(22, 30))
    q_end = _parse_hhmm(prefs.quiet_hours_end if prefs else "07:00", time(7, 0))
    muted_list = [str(c).strip().lower() for c in (prefs.muted_insight_categories or []) if str(c).strip()] if prefs else []
    quiet_active = _is_in_quiet_hours(now_local.time(), q_start, q_end)

    if quiet_active:
        return {
            "items": [],
            "muted_categories": muted_list,
            "quiet_hours_active": True,
            "day_block": day_block,
            "local_date": local_date,
        }

    muted_set = set(muted_list)
    no_numbers = bool(settings and settings.no_numbers_mode)
    candidates = _build_candidates(db, user, day_block=day_block, local_date=local_date, no_numbers=no_numbers)
    eligible = [c for c in candidates if c["category"] not in muted_set]
    return {
        "items": eligible[:1],
        "muted_categories": muted_list,
        "quiet_hours_active": False,
        "day_block": day_block,
        "local_date": local_date,
    }
