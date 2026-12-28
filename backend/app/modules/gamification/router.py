"""API routes for Gamification: profile, XP ledger, achievements, streaks, leaderboards, and battles."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.errors import VitalAppError
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user, get_optional_current_user
from app.modules.gamification import service
from app.modules.gamification.models import Achievement, UserAchievement, XpLedger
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
    visibility: Literal["private", "friends", "public", "crew"] = "private"
    handicap_mode: Literal["improvement", "raw"] = "improvement"
    invitee_user_ids: list[str] = Field(default_factory=list)


class ChallengeJoinRequest(BaseModel):
    invite_code: str | None = Field(default=None, max_length=24)


class JoinByCodeRequest(BaseModel):
    invite_code: str = Field(min_length=3, max_length=24)


class ChallengeInviteRespondRequest(BaseModel):
    action: Literal["accept", "decline"]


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
                "id": r.id, "activity_code": r.activity_code, "source_event_key": r.source_event_key,
                "xp_amount": r.xp_amount, "evidence_id": r.evidence_id, "created_at": format_utc_iso(r.created_at),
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
        raise VitalAppError(status_code=400, error_code="evidence_required", title="Verified Evidence Required", detail="Verified evidence_id is required to award activity XP.")
    ev = db.get(ActivityEvidence, payload.evidence_id)
    if not ev:
        raise VitalAppError(status_code=400, error_code="evidence_not_found", title="Evidence Not Found", detail="Referenced activity evidence was not found.")
    if ev.user_id != user.id:
        raise VitalAppError(status_code=403, error_code="evidence_forbidden", title="Evidence Access Denied", detail="Activity evidence does not belong to the authenticated user.")
    if ev.status != "evidence_accepted":
        raise VitalAppError(status_code=400, error_code="evidence_not_accepted", title="Evidence Not Accepted", detail="Activity evidence must be accepted before XP can be awarded.")
    allowed_codes = EVIDENCE_ALLOWED_ACTIVITY_CODES.get(ev.activity_type, set())
    if payload.activity_code not in allowed_codes:
        raise VitalAppError(status_code=400, error_code="activity_code_mismatch", title="Activity Code Mismatch", detail=f"Evidence activity_type '{ev.activity_type}' cannot be used for activity_code '{payload.activity_code}'.")

    return execute_idempotent(
        db, user_id=user.id, scope="gamification:award_activity", idempotency_key=idempotency_key, payload=payload,
        fn=lambda: service.award_xp_server_side(db, user_id=user.id, activity_code=payload.activity_code, source_event_key=payload.source_event_key, evidence_id=ev.id),
    )


@gamification_router.get("/achievements")
def list_achievements(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    service.seed_gamification_catalog(db)
    all_ach = db.scalars(select(Achievement)).all()
    unlocked_ids = {ua.achievement_id for ua in db.scalars(select(UserAchievement).where(UserAchievement.user_id == user.id)).all()}
    return [
        {"id": a.id, "code": a.code, "category": a.category, "name": a.name, "description": a.description, "xp_bonus": a.xp_bonus, "unlocked": a.id in unlocked_ids}
        for a in all_ach
    ]


@gamification_router.get("/leaderboards")
def leaderboards(
    category: str = Query(default="consistency"),
    verified_only: bool = Query(default=False),
    scope: Literal["global", "friends", "city"] = Query(default="global"),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_category_leaderboard(db, category=category, verified_only=verified_only, scope=scope, viewer=user)


@gamification_router.post("/challenges", status_code=status.HTTP_201_CREATED)
def create_challenge(
    payload: ChallengeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ch = service.create_battle(
        db, user, title=payload.title, category=payload.category, challenge_type=payload.challenge_type,
        duration_days=payload.duration_days, visibility=payload.visibility, handicap_mode=payload.handicap_mode,
        invitee_user_ids=payload.invitee_user_ids,
    )
    return {
        "id": ch.id, "title": ch.title, "category": ch.category, "challenge_type": ch.challenge_type,
        "visibility": ch.visibility, "handicap_mode": ch.handicap_mode, "invite_code": ch.invite_code,
        "is_active": ch.is_active, "start_date": str(ch.start_date), "end_date": str(ch.end_date),
    }


@gamification_router.get("/challenges")
def list_challenges(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    return service.list_visible_challenges(db, user)


@gamification_router.post("/challenges/join-by-code")
def join_challenge_by_code(
    payload: JoinByCodeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.join_challenge_by_id_or_code(db, user, invite_code=payload.invite_code)


@gamification_router.get("/challenges/invites")
def get_challenge_invites(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_challenge_invites(db, user)}


@gamification_router.post("/challenges/invites/{invite_id}/respond")
def respond_to_challenge_invite(
    invite_id: str,
    payload: ChallengeInviteRespondRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.respond_challenge_invite(db, user, invite_id, payload.action)


@gamification_router.get("/challenges/{challenge_id}/standings")
def battle_standings(
    challenge_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_battle_standings(db, user, challenge_id)


@gamification_router.post("/challenges/{challenge_id}/finalize")
def finalize_battle(
    challenge_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.finalize_challenge(db, user, challenge_id)


@gamification_router.post("/challenges/{challenge_id}/join")
def join_challenge(
    challenge_id: str,
    payload: ChallengeJoinRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.join_challenge_by_id_or_code(
        db, user, challenge_id=challenge_id, invite_code=payload.invite_code if payload else None
    )
