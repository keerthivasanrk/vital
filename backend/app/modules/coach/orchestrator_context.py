"""Session resolution, grounded turn context assembly, and persistence helpers."""

from dataclasses import dataclass
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, utcnow
from app.core.errors import VitalAppError
from app.modules.coach.llm.metering import record_invocation_log
from app.modules.coach.llm.types import LlmResult
from app.modules.coach.memories import list_memories
from app.modules.coach.models import CoachMessage, CoachSession
from app.modules.fitness.service import get_today_workout_session
from app.modules.health.engine import (
    CALORIE_FLOOR_DEFAULT,
    CALORIE_FLOOR_FEMALE,
    CALORIE_FLOOR_MALE,
)
from app.modules.health.models import UserHealthScreening
from app.modules.health.service import get_health_overview
from app.modules.identity.models import User, UserConsent, UserPreference, UserProfile, UserSettings
from app.modules.nutrition.service import get_daily_nutrition_summary


@dataclass(frozen=True, slots=True)
class TurnContext:
    """Validated user consent, safety, preferences, session, and grounded context."""

    session: CoachSession
    grounded: dict[str, Any]
    ai_enabled: bool
    tone: str
    language: str
    is_no_numbers: bool
    is_conservative: bool
    min_floor: int


def _resolve_session(
    db: Session,
    user: User,
    *,
    session_id: str | None,
    title_seed: str,
    tone: str,
    language: str,
) -> CoachSession:
    if session_id:
        existing = db.get(CoachSession, session_id)
        if existing is None or existing.user_id != user.id:
            raise VitalAppError(
                status_code=404,
                error_code="coach_session_not_found",
                title="Coach Session Not Found",
                detail="Coach session not found.",
            )
        existing.tone = tone
        existing.locale = language
        existing.updated_at = utcnow()
        return existing

    latest = db.scalar(
        select(CoachSession)
        .where(CoachSession.user_id == user.id)
        .order_by(desc(CoachSession.created_at))
    )
    if latest is not None:
        latest.tone = tone
        latest.locale = language
        latest.updated_at = utcnow()
        return latest

    created = CoachSession(
        user_id=user.id,
        title=title_seed[:80] or "VITA Session",
        locale=language,
        tone=tone,
    )
    db.add(created)
    db.flush()
    return created


def load_turn_context(
    db: Session,
    user: User,
    *,
    session_id: str | None,
    title_seed: str,
    language_override: str | None,
) -> TurnContext:
    """Load DPDP flags, user preferences, safety flags, session, and local-date context."""
    ai_consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user.id,
            UserConsent.consent_type == "ai_personalization",
        )
    )
    ai_enabled = bool(ai_consent and ai_consent.granted)

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    user_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    screening = db.scalar(
        select(UserHealthScreening).where(UserHealthScreening.user_id == user.id)
    )

    tone = prefs.vita_tone if prefs else "gentle"
    language = language_override or (prefs.vita_language if prefs else "en")
    is_no_numbers = bool(user_settings and user_settings.no_numbers_mode)
    is_conservative = bool(screening and screening.conservative_mode)
    sex = (profile.biological_sex or "").lower() if profile else ""
    min_floor = (
        CALORIE_FLOOR_MALE
        if sex == "male"
        else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
    )

    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    nutr = get_daily_nutrition_summary(db, user)
    overview = get_health_overview(db, user)
    today_wo = get_today_workout_session(db, user)
    memories = list_memories(db, user)

    grounded: dict[str, Any] = {
        "local_date": str(local_today),
        "remaining_calories": None if is_no_numbers else nutr["remaining"]["calories"],
        "remaining_protein_g": None if is_no_numbers else nutr["remaining"]["protein_g"],
        "active_goal": (
            overview.get("active_goal", {}).get("primary_objective")
            if overview.get("active_goal")
            else None
        ),
        "today_workout_status": today_wo.status if today_wo else None,
        "today_workout_plan_id": today_wo.plan_id if today_wo else None,
        "memories_count": len(memories),
        "no_numbers_mode": is_no_numbers,
        "conservative_mode": is_conservative,
    }
    session = _resolve_session(
        db,
        user,
        session_id=session_id,
        title_seed=title_seed,
        tone=tone,
        language=language,
    )
    return TurnContext(
        session=session,
        grounded=grounded,
        ai_enabled=ai_enabled,
        tone=tone,
        language=language,
        is_no_numbers=is_no_numbers,
        is_conservative=is_conservative,
        min_floor=min_floor,
    )


def persist_turn_messages_and_log(
    db: Session,
    user: User,
    *,
    ctx: TurnContext,
    user_message: str,
    assistant_reply: str,
    rich_cards: list[dict[str, Any]],
    citations: list[dict[str, Any]],
    tool_traces: list[dict[str, Any]],
    safety_flags: list[str],
    llm_res: LlmResult,
    grounded_ok: bool,
) -> None:
    """Persist user + assistant CoachMessage rows and VitaAiInvocationLog atomically."""
    db.add(
        CoachMessage(
            session_id=ctx.session.id,
            user_id=user.id,
            role="user",
            content=user_message,
            grounded_context=ctx.grounded,
        )
    )
    db.add(
        CoachMessage(
            session_id=ctx.session.id,
            user_id=user.id,
            role="assistant",
            content=assistant_reply,
            grounded_context=ctx.grounded,
            rich_cards=rich_cards,
            citations=citations,
            tool_traces=tool_traces,
            safety_flags=safety_flags,
        )
    )
    record_invocation_log(
        db,
        user.id,
        llm_res,
        safety_escalated=False,
        grounded_ok=grounded_ok,
    )
    db.commit()
