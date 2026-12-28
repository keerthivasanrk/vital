"""Server-derived XP ledger append, daily caps, and verification tiers."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.gamification.catalog import seed_gamification_catalog, update_flexible_streak
from app.modules.gamification.models import Challenge, ChallengeMember, UserXpBalance, XpLedger
from app.modules.gamification.trophy_evaluator import evaluate_user_trophies
from app.modules.gamification.xp_rules import (
    DAILY_XP_CAPS_BY_CODE,
    T0_DAILY_XP_CAPS_BY_CODE,
    T0_SELF_REPORT_XP_VALUES,
    XP_ACTIVITY_VALUES,
    VerificationTier,
    compute_level_and_title,
)
from app.modules.identity.models import UserProfile
from app.modules.verification.models import ActivityEvidence

_TIER_RULE = (
    "T0 self-report earns capped base XP (non-battle); "
    "verified sensor/camera unlocks higher Battle-eligible XP."
)


def _get_or_init_balance(db: Session, user_id: str) -> UserXpBalance:
    balance = db.get(UserXpBalance, user_id)
    if balance is None:
        balance = UserXpBalance(user_id=user_id, total_xp=0, level=1, title="Beginner")
        db.add(balance)
        db.flush()
    return balance


def _resolve_tier_and_cap(
    *, activity_code: str, evidence: ActivityEvidence | None, verification_tier: VerificationTier | None
) -> tuple[VerificationTier, int, int, bool]:
    if verification_tier == VerificationTier.T0_SELF_REPORT or (
        verification_tier is None and evidence is None
    ):
        return (
            VerificationTier.T0_SELF_REPORT,
            T0_SELF_REPORT_XP_VALUES.get(activity_code, 5),
            T0_DAILY_XP_CAPS_BY_CODE.get(activity_code, 10),
            False,
        )
    base = XP_ACTIVITY_VALUES.get(activity_code, 0)
    cap = DAILY_XP_CAPS_BY_CODE.get(activity_code, base)
    if evidence is not None:
        if evidence.is_demo:
            return VerificationTier.T2_CAMERA_DEMO, base, cap, False
        return VerificationTier.T2_CAMERA_ATTESTED, base, cap, True
    return VerificationTier.T1_SENSOR, base, cap, True


def _xp_response(
    *,
    awarded: bool,
    xp_amount: int,
    balance: UserXpBalance,
    tier: VerificationTier,
    daily_cap: int,
    battle_eligible: bool,
    reason: str | None = None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "awarded": awarded,
        "xp_amount": xp_amount,
        "total_xp": balance.total_xp,
        "level": balance.level,
        "title": balance.title,
        "verification_tier": tier.value,
        "battle_eligible": battle_eligible,
        "leaderboard_verified": tier == VerificationTier.T2_CAMERA_ATTESTED,
        "daily_xp_cap": daily_cap,
        "xp_tier_rule": _TIER_RULE,
    }
    if reason is not None:
        out["reason"] = reason
    return out


def _apply_xp_ledger_entry(
    db: Session,
    *,
    user_id: str,
    activity_code: str,
    source_event_key: str,
    evidence_id: str | None,
    tier: VerificationTier,
    base_xp: int,
    daily_cap: int,
    battle_eligible: bool,
    commit: bool = True,
) -> dict[str, Any]:
    seed_gamification_catalog(db)
    existing = db.scalar(
        select(XpLedger).where(XpLedger.user_id == user_id, XpLedger.source_event_key == source_event_key)
    )
    if not existing and evidence_id:
        existing = db.scalar(
            select(XpLedger).where(XpLedger.user_id == user_id, XpLedger.evidence_id == evidence_id)
        )

    balance = _get_or_init_balance(db, user_id)
    if existing:
        return _xp_response(
            awarded=False, xp_amount=0, balance=balance, tier=tier,
            daily_cap=daily_cap, battle_eligible=battle_eligible, reason="duplicate_source_event_key",
        )

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    _, start_utc, end_utc = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    used_today = int(
        db.scalar(
            select(func.coalesce(func.sum(XpLedger.xp_amount), 0)).where(
                XpLedger.user_id == user_id,
                XpLedger.activity_code == activity_code,
                XpLedger.created_at >= start_utc,
                XpLedger.created_at <= end_utc,
            )
        )
        or 0
    )
    xp_to_grant = min(base_xp, max(0, daily_cap - used_today))
    if xp_to_grant <= 0:
        return _xp_response(
            awarded=False, xp_amount=0, balance=balance, tier=tier,
            daily_cap=daily_cap, battle_eligible=battle_eligible, reason="daily_xp_cap_reached",
        )

    ledger_row = XpLedger(
        user_id=user_id, activity_code=activity_code, source_event_key=source_event_key,
        xp_amount=xp_to_grant, evidence_id=evidence_id,
    )
    db.add(ledger_row)
    db.flush()
    balance.total_xp += xp_to_grant
    balance.level, balance.title = compute_level_and_title(balance.total_xp)

    if battle_eligible:
        for mem in db.scalars(
            select(ChallengeMember)
            .join(Challenge, ChallengeMember.challenge_id == Challenge.id)
            .where(ChallengeMember.user_id == user_id, Challenge.is_active.is_(True))
        ).all():
            mem.score += xp_to_grant

    streak_cat = (
        "workout" if activity_code == "complete_workout" else "meal_logging"
        if activity_code == "meal_logging" else "hydration"
        if activity_code == "hydration_target" else "movement"
    )
    update_flexible_streak(db, user_id=user_id, category=streak_cat)
    emit_event(
        db,
        event_type="XP_AWARDED",
        aggregate_type="xp_ledger",
        aggregate_id=ledger_row.id,
        payload={
            "user_id": user_id, "activity_code": activity_code, "xp_amount": xp_to_grant,
            "total_xp": balance.total_xp, "level": balance.level,
            "verification_tier": tier.value, "battle_eligible": battle_eligible,
        },
    )
    if activity_code not in {"trophy_unlock", "daily_drop", "onboarding_first_win"}:
        evaluate_user_trophies(db, user_id, commit=False)
    if commit:
        db.commit()
    return _xp_response(
        awarded=True, xp_amount=xp_to_grant, balance=balance, tier=tier,
        daily_cap=daily_cap, battle_eligible=battle_eligible,
    )


def award_xp_server_side(
    db: Session,
    *,
    user_id: str,
    activity_code: str,
    source_event_key: str,
    evidence_id: str | None = None,
    verification_tier: VerificationTier | None = None,
    commit: bool = True,
) -> dict[str, Any]:
    """Append an immutable XP entry enforcing source dedup, daily caps, and verification tiers."""
    if activity_code not in XP_ACTIVITY_VALUES:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_xp_activity_code",
            title="Unsupported Activity Code",
            detail=f"Unsupported XP activity_code: {activity_code}",
        )
    evidence = db.get(ActivityEvidence, evidence_id) if evidence_id else None
    tier, base_xp, daily_cap, battle_eligible = _resolve_tier_and_cap(
        activity_code=activity_code, evidence=evidence, verification_tier=verification_tier,
    )
    return _apply_xp_ledger_entry(
        db, user_id=user_id, activity_code=activity_code, source_event_key=source_event_key,
        evidence_id=evidence_id, tier=tier, base_xp=base_xp, daily_cap=daily_cap,
        battle_eligible=battle_eligible, commit=commit,
    )


def award_t0_self_report_xp(
    db: Session, *, user_id: str, activity_code: str, source_event_key: str, commit: bool = False
) -> dict[str, Any]:
    """Award capped T0 self-report XP (never battle-eligible or leaderboard-verified)."""
    return award_xp_server_side(
        db, user_id=user_id, activity_code=activity_code, source_event_key=source_event_key,
        evidence_id=None, verification_tier=VerificationTier.T0_SELF_REPORT, commit=commit,
    )
