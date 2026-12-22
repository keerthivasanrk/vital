"""API routes for Gamification: profile, XP ledger, achievements, streaks, leaderboards, and battles."""

from typing import Any

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.errors import VitalAppError
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.gamification import service
from app.modules.gamification.models import (
    Achievement,
    Challenge,
    ChallengeMember,
    UserAchievement,
    XpLedger,
)
from app.modules.gamification.onboarding_win import onboarding_router
from app.modules.gamification.xp_rules import EVIDENCE_ALLOWED_ACTIVITY_CODES
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence

__all__ = ["gamification_router", "onboarding_router"]

gamification_router = APIRouter(prefix="/gamification", tags=["gamification"])


class ChallengeCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    category: str = "consistency"
    challenge_type: str = "friend_battle_7d"
    duration_days: int = Field(default=7, ge=1, le=90)


class AwardActivityRequest(BaseModel):
    activity_code: str
    source_event_key: str = Field(min_length=3, max_length=128)
    evidence_id: str | None = None


@gamification_router.get("/profile")
def gamification_profile(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_gamification_profile(db, user)


@gamification_router.get("/xp")
def xp_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.scalars(
        select(XpLedger).where(XpLedger.user_id == user.id).order_by(desc(XpLedger.created_at))
    ).all()
    return {
        "entries": [
            {
                "id": r.id,
                "activity_code": r.activity_code,
                "source_event_key": r.source_event_key,
                "xp_amount": r.xp_amount,
                "evidence_id": r.evidence_id,
                "created_at": format_utc_iso(r.created_at),
            }
            for r in rows
        ]
    }


@gamification_router.post("/award-activity")
def award_activity(
    payload: AwardActivityRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not payload.evidence_id or not payload.evidence_id.strip():
        raise VitalAppError(
            status_code=400,
            error_code="evidence_required",
            title="Verified Evidence Required",
            detail="Verified evidence_id is required to award activity XP.",
        )

    ev = db.get(ActivityEvidence, payload.evidence_id)
    if not ev:
        raise VitalAppError(
            status_code=400,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Referenced activity evidence was not found.",
        )
    if ev.user_id != user.id:
        raise VitalAppError(
            status_code=403,
            error_code="evidence_forbidden",
            title="Evidence Access Denied",
            detail="Activity evidence does not belong to the authenticated user.",
        )
    if ev.status != "evidence_accepted":
        raise VitalAppError(
            status_code=400,
            error_code="evidence_not_accepted",
            title="Evidence Not Accepted",
            detail="Activity evidence must be accepted before XP can be awarded.",
        )

    allowed_codes = EVIDENCE_ALLOWED_ACTIVITY_CODES.get(ev.activity_type, set())
    if payload.activity_code not in allowed_codes:
        raise VitalAppError(
            status_code=400,
            error_code="activity_code_mismatch",
            title="Activity Code Mismatch",
            detail=(
                f"Evidence activity_type '{ev.activity_type}' cannot be used for "
                f"activity_code '{payload.activity_code}'."
            ),
        )

    return execute_idempotent(
        db,
        user_id=user.id,
        scope="gamification:award_activity",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: service.award_xp_server_side(
            db,
            user_id=user.id,
            activity_code=payload.activity_code,
            source_event_key=payload.source_event_key,
            evidence_id=ev.id,
        ),
    )


@gamification_router.get("/achievements")
def list_achievements(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    service.seed_gamification_catalog(db)
    all_ach = db.scalars(select(Achievement)).all()
    unlocked_ids = {
        ua.achievement_id
        for ua in db.scalars(select(UserAchievement).where(UserAchievement.user_id == user.id)).all()
    }
    return [
        {
            "id": a.id,
            "code": a.code,
            "category": a.category,
            "name": a.name,
            "description": a.description,
            "xp_bonus": a.xp_bonus,
            "unlocked": a.id in unlocked_ids,
        }
        for a in all_ach
    ]


@gamification_router.get("/leaderboards")
def leaderboards(
    category: str = Query(default="consistency"),
    verified_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_category_leaderboard(db, category=category, verified_only=verified_only)


@gamification_router.post("/challenges", status_code=status.HTTP_201_CREATED)
def create_challenge(
    payload: ChallengeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ch = service.create_challenge(
        db,
        user,
        title=payload.title,
        category=payload.category,
        challenge_type=payload.challenge_type,
        duration_days=payload.duration_days,
    )
    return {
        "id": ch.id,
        "title": ch.title,
        "category": ch.category,
        "challenge_type": ch.challenge_type,
        "start_date": str(ch.start_date),
        "end_date": str(ch.end_date),
    }


@gamification_router.get("/challenges")
def list_challenges(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(select(Challenge).where(Challenge.is_active.is_(True))).all()
    out: list[dict[str, Any]] = []
    for c in rows:
        members = db.scalars(
            select(ChallengeMember)
            .where(ChallengeMember.challenge_id == c.id)
            .order_by(desc(ChallengeMember.score))
        ).all()
        out.append(
            {
                "id": c.id,
                "title": c.title,
                "category": c.category,
                "challenge_type": c.challenge_type,
                "start_date": str(c.start_date),
                "end_date": str(c.end_date),
                "participants": [{"user_id": m.user_id, "score": m.score} for m in members],
            }
        )
    return out


@gamification_router.post("/challenges/{challenge_id}/join")
def join_challenge(
    challenge_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.join_challenge(db, user, challenge_id)
