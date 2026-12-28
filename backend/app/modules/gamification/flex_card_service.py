"""Privacy-safe Skia Flex Card export ledger honoring hide_body_weight and No-Numbers Mode."""

from datetime import timedelta
from enum import StrEnum
from typing import Any, assert_never
from zoneinfo import ZoneInfo

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, user_local_day_bounds, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event
from app.modules.fitness.models import PersonalRecord
from app.modules.gamification.battle_tiers import resolve_battle_verification_tier
from app.modules.gamification.models import Challenge, ChallengeMember, Streak, UserXpBalance
from app.modules.gamification.models_v2 import FlexCardExport, LeagueStanding
from app.modules.identity.models import User, UserProfile, UserSettings


class FlexCardKind(StrEnum):
    """Supported privacy-safe Flex Card milestone kinds."""

    PR = "pr"
    RHYTHM = "rhythm"
    LEVEL = "level"
    LEAGUE = "league"
    BATTLE = "battle"


def _resolve_verification_badge(db: Session, user_id: str, tz_name: str) -> str:
    local_today, _, _ = user_local_day_bounds(tz_name)
    tz = ZoneInfo(validate_iana_timezone(tz_name))
    tier = resolve_battle_verification_tier(db, user_id, local_today - timedelta(days=14), local_today, tz)
    if tier in {"pose_verified", "camera_verified"}:
        return "T2_camera_attested"
    if tier == "sensor_verified":
        return "T1_sensor"
    return "T0_self_report"


def _build_default_copy(
    db: Session, user_id: str, kind: FlexCardKind, no_numbers: bool
) -> tuple[str, str]:
    match kind:
        case FlexCardKind.PR:
            pr = db.scalar(
                select(PersonalRecord).where(PersonalRecord.user_id == user_id).order_by(desc(PersonalRecord.achieved_at))
            )
            if pr is None or no_numbers:
                return "Personal Milestone", "New personal best unlocked"
            return f"{pr.exercise_name} Milestone", f"{pr.value:g} ({pr.record_type.replace('_', ' ')})"
        case FlexCardKind.RHYTHM:
            st = db.scalar(select(Streak).where(Streak.user_id == user_id, Streak.category == "consistency"))
            days = st.current_count if st else 1
            return "Steady Rhythm", ("Consistent wellness rhythm" if no_numbers else f"{days}-day healthy Rhythm")
        case FlexCardKind.LEVEL:
            bal = db.get(UserXpBalance, user_id)
            lvl, label = (bal.level, bal.title) if bal else (1, "Beginner")
            return f"{label} Rank", (f"{label} progression milestone" if no_numbers else f"Level {lvl} · {label}")
        case FlexCardKind.LEAGUE:
            ls = db.scalar(
                select(LeagueStanding).where(LeagueStanding.user_id == user_id).order_by(desc(LeagueStanding.updated_at))
            )
            div = ls.division if ls else "Open"
            return f"{div} League", f"Active in {div} Division"
        case FlexCardKind.BATTLE:
            ch = db.scalar(
                select(Challenge)
                .join(ChallengeMember, ChallengeMember.challenge_id == Challenge.id)
                .where(ChallengeMember.user_id == user_id)
                .order_by(desc(Challenge.start_date))
            )
            return (ch.title if ch else "7-Day Fair Battle"), "Category-fair accountability challenge"
        case unreachable:
            assert_never(unreachable)


def _serialize_card(row: FlexCardExport, *, no_numbers: bool) -> dict[str, Any]:
    return {
        "id": row.id,
        "template_key": row.template_key,
        "card_kind": row.card_kind,
        "title": row.title,
        "metric_summary": row.metric_summary,
        "hide_body_weight": row.hide_body_weight,
        "no_numbers_mode": no_numbers,
        "verification_tier": row.verification_tier,
        "skia_render_spec": {
            "theme": row.template_key,
            "badge": row.verification_tier,
            "privacy_mask_weight": row.hide_body_weight,
        },
        "created_at": format_utc_iso(row.created_at),
    }


def create_flex_card(
    db: Session,
    user: User,
    *,
    card_kind: str,
    template_key: str = "aura_dark",
    title: str | None = None,
    metric_summary: str | None = None,
    hide_body_weight: bool = True,
) -> dict[str, Any]:
    """Create and persist a privacy-safe Skia Flex Card export."""
    if not is_enabled(db, "flex_card_skia", default=True):
        raise VitalAppError(
            status_code=503,
            error_code="flex_cards_disabled",
            title="Flex Cards Disabled",
            detail="Skia Flex Cards are currently disabled.",
        )

    normalized = "rhythm" if card_kind.strip().lower() == "rhythm_milestone" else card_kind.strip().lower()
    try:
        parsed_kind = FlexCardKind(normalized)
    except ValueError as exc:
        raise VitalAppError(
            status_code=422,
            error_code="unsupported_flex_card_kind",
            title="Unsupported Flex Card Kind",
            detail="card_kind must be one of: pr, rhythm, level, league, battle.",
        ) from exc

    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    no_numbers = bool(settings and settings.no_numbers_mode)
    effective_hide_weight = bool(
        hide_body_weight or no_numbers or (settings and settings.hide_weight_trends)
    )

    default_title, default_summary = _build_default_copy(db, user.id, parsed_kind, no_numbers)
    clean_title = (title.strip()[:160] if title and title.strip() else default_title)
    clean_summary = (
        default_summary
        if no_numbers
        else (metric_summary.strip()[:200] if metric_summary and metric_summary.strip() else default_summary)
    )
    badge = _resolve_verification_badge(db, user.id, prof.timezone if prof else "Asia/Kolkata")

    row = FlexCardExport(
        user_id=user.id,
        template_key=template_key.strip()[:48] or "aura_dark",
        card_kind=parsed_kind.value,
        title=clean_title,
        metric_summary=clean_summary,
        hide_body_weight=effective_hide_weight,
        verification_tier=badge,
    )
    db.add(row)
    db.flush()
    emit_event(
        db,
        event_type="FLEX_CARD_EXPORTED",
        aggregate_type="flex_card_export",
        aggregate_id=row.id,
        payload={"user_id": user.id, "card_kind": row.card_kind, "verification_tier": badge},
    )
    db.commit()
    db.refresh(row)
    return _serialize_card(row, no_numbers=no_numbers)


def list_flex_cards(db: Session, user: User, limit: int = 20) -> dict[str, Any]:
    """List user's exported Flex Cards newest-first."""
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    no_numbers = bool(settings and settings.no_numbers_mode)
    rows = db.scalars(
        select(FlexCardExport)
        .where(FlexCardExport.user_id == user.id)
        .order_by(desc(FlexCardExport.created_at))
        .limit(limit)
    ).all()
    return {"items": [_serialize_card(r, no_numbers=no_numbers) for r in rows]}
