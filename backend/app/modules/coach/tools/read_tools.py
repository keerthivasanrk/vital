"""Read-only deterministic VITA v2 tools grounded in Health, Nutrition, Fitness, and RAG."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.modules.coach.memories import list_memories
from app.modules.coach.rag.retriever import retrieve_guidelines
from app.modules.fitness.models import WorkoutPlan
from app.modules.fitness.recovery_service import (
    get_recovery_overview,
    list_readiness_checkins,
    list_sleep_logs,
)
from app.modules.fitness.service import (
    get_or_generate_daily_schedule,
    get_today_workout_session,
    list_weekly_sessions,
)
from app.modules.fitness.session_helpers import serialize_workout_session_summary
from app.modules.health.service import get_aura_plan
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.nutrition.search import search_foods_ranked
from app.modules.nutrition.service import (
    get_daily_nutrition_summary,
    get_hydration_history,
    get_hydration_today,
    get_nutrition_history,
    parse_meal_text_for_user,
)


def tool_get_profile_and_targets(db: Session, user: User) -> dict[str, Any]:
    """Read user profile preferences, Aura Plan targets, Conservative Mode, and approved memories."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    aura = get_aura_plan(db, user)
    memories = list_memories(db, user)

    return {
        "profile": {
            "display_name": profile.display_name if profile else "Athlete",
            "country": profile.country if profile else "IN",
            "timezone": profile.timezone if profile else "Asia/Kolkata",
            "biological_sex": profile.biological_sex if profile else None,
            "no_numbers_mode": bool(settings and settings.no_numbers_mode),
            "hide_weight_trends": bool(settings and settings.hide_weight_trends),
            "dietary_pattern": prefs.dietary_pattern if prefs else None,
            "dietary_restrictions": list(prefs.dietary_restrictions or []) if prefs else [],
            "vita_tone": prefs.vita_tone if prefs else "gentle",
            "vita_language": prefs.vita_language if prefs else "en",
            "muted_insight_categories": list(prefs.muted_insight_categories or []) if prefs else [],
            "daily_reminder_cap": prefs.daily_reminder_cap if prefs else 4,
            "quiet_hours_start": prefs.quiet_hours_start if prefs else "22:30",
            "quiet_hours_end": prefs.quiet_hours_end if prefs else "07:00",
        },
        "active_target": aura["active_target"],
        "calorie_range": aura["calorie_range"],
        "metrics": aura["metrics"],
        "conservative_mode": aura["conservative_mode"],
        "conservative_reasons": aura["conservative_reasons"],
        "needs_clinical_review": aura["needs_clinical_review"],
        "approved_memories": memories,
    }


def tool_get_today_summary(db: Session, user: User) -> dict[str, Any]:
    """Read local-date Nutrition, Hydration, Workout, Recovery, and Today's Mission schedule."""
    nutr = get_daily_nutrition_summary(db, user)
    if nutr.get("no_numbers_mode"):
        nutr = {
            **nutr,
            "calories": None,
            "protein_g": None,
            "carbs_g": None,
            "fat_g": None,
            "consumed": None,
            "targets": None,
            "remaining": None,
        }
    hyd = get_hydration_today(db, user)
    today_wo = get_today_workout_session(db, user)
    rec = get_recovery_overview(db, user)
    schedule = get_or_generate_daily_schedule(db, user)
    return {
        "date": hyd["date"],
        "no_numbers_mode": bool(nutr.get("no_numbers_mode")),
        "nutrition": nutr,
        "hydration": {
            "target_ml": hyd["target_ml"],
            "logged_ml": hyd["logged_ml"],
            "effective_logged_ml": hyd["effective_logged_ml"],
            "remaining_ml": hyd["remaining_ml"],
            "hourly_clearance_cap_ml": hyd["hourly_clearance_cap_ml"],
            "eah_caution_note": hyd["eah_caution_note"],
        },
        "today_workout": serialize_workout_session_summary(today_wo) if today_wo else None,
        "recovery": {
            "today_readiness": rec["today_readiness"],
            "is_planned_recovery_day": rec["is_planned_recovery_day"],
            "recovery_grace_days_remaining": rec["recovery_grace_days_remaining"],
        },
        "schedule": schedule,
    }


def tool_get_trends(db: Session, user: User, *, days: int = 7) -> dict[str, Any]:
    """Read multi-day nutrition, hydration, sleep, and readiness trends in user local timezone."""
    safe_days = max(1, min(30, int(days)))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    no_numbers = bool(settings and settings.no_numbers_mode)

    nutr_hist = get_nutrition_history(db, user, days=safe_days)
    if no_numbers:
        nutr_hist = {
            **nutr_hist,
            "no_numbers_mode": True,
            "history": [
                {"date": row["date"], "meals": row["meals"], "latest_logged_at": row["latest_logged_at"]}
                for row in nutr_hist.get("history", [])
            ],
        }
    hyd_hist = get_hydration_history(db, user, days=safe_days)
    sleep = list_sleep_logs(db, user, days=safe_days)
    readiness = list_readiness_checkins(db, user, days=safe_days)
    return {
        "days": safe_days,
        "no_numbers_mode": no_numbers,
        "nutrition_history": nutr_hist,
        "hydration_history": hyd_hist,
        "sleep_summary": sleep["summary"],
        "sleep_logs": sleep["items"],
        "readiness_latest": readiness["latest"],
        "readiness_history": readiness["items"],
    }


def tool_search_foods(
    db: Session,
    user: User,
    *,
    query: str = "",
    dietary_filter: str | None = None,
    jain_safe: bool = False,
    fasting_only: bool = False,
    limit: int = 10,
) -> dict[str, Any]:
    """Search commercially licensed foods respecting Jain/dietary preferences."""
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    restrictions = {r.lower() for r in (prefs.dietary_restrictions or [])} if prefs else set()
    pattern = (prefs.dietary_pattern or "").lower() if prefs and prefs.dietary_pattern else ""
    enforce_jain = jain_safe or pattern == "jain" or "jain" in restrictions
    eff_filter = dietary_filter or (pattern if pattern else None)

    items = search_foods_ranked(
        db,
        query=query,
        dietary_filter=eff_filter,
        jain_safe=enforce_jain,
        fasting_only=fasting_only,
        limit=max(1, min(30, int(limit))),
        viewer_user_id=user.id,
    )
    return {"query": query, "count": len(items), "items": items}


def tool_estimate_meal(
    db: Session, user: User, *, text: str, language: str = "en-IN"
) -> dict[str, Any]:
    """Parse natural-language meal text deterministically without mutating logged meals."""
    return parse_meal_text_for_user(db, user, text=text, language=language)


def tool_get_workout_plan(db: Session, user: User) -> dict[str, Any]:
    """Read active WorkoutPlan, today's WorkoutSession, and upcoming weekly sessions."""
    active_plan = db.scalar(
        select(WorkoutPlan)
        .where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))
        .order_by(desc(WorkoutPlan.created_at))
    )
    today_wo = get_today_workout_session(db, user)
    weekly = list_weekly_sessions(db, user)
    return {
        "active_plan": (
            {
                "id": active_plan.id,
                "title": active_plan.title,
                "primary_objective": active_plan.primary_objective,
                "training_style": active_plan.training_style,
                "weekly_days": active_plan.weekly_days,
                "session_minutes": active_plan.session_minutes,
                "plan_structure": active_plan.plan_structure,
            }
            if active_plan
            else None
        ),
        "today_session": serialize_workout_session_summary(today_wo) if today_wo else None,
        "weekly_sessions": weekly["sessions"],
    }


def tool_retrieve_guidelines(
    db: Session,
    user: User | str | None = None,
    *,
    query: str = "",
    top_k: int = 3,
    commercial_only: bool = True,
) -> dict[str, Any]:
    """Retrieve curated, license-safe scientific guideline citations for SourceCard UI."""
    resolved_query = user if isinstance(user, str) and not query else query
    citations = retrieve_guidelines(
        db, resolved_query, top_k=top_k, commercial_only=commercial_only
    )
    return {"query": resolved_query, "count": len(citations), "citations": citations}
