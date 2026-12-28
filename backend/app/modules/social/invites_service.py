"""Shareable SocialInvite creation and redemption with capped exploration XP."""

import secrets
from datetime import timedelta
from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.gamification.models import ChallengeMember
from app.modules.gamification.xp_ledger import award_t0_self_report_xp
from app.modules.identity.models import User
from app.modules.social.models import CommunityMember, Follow
from app.modules.social.models_v2 import SocialInvite
from app.modules.social.social_helpers import _get_blocked_ids


class InviteKind(StrEnum):
    """Supported shareable SocialInvite target types."""

    CREW = "crew"
    CHASER = "chaser"
    BATTLE = "battle"


def create_social_invite(
    db: Session,
    user: User,
    *,
    invite_type: str = "crew",
    target_id: str | None = None,
    max_uses: int = 25,
    expires_in_days: int = 14,
) -> dict[str, Any]:
    """Create a revocable, bounded SocialInvite code with deep link."""
    try:
        kind = InviteKind(invite_type.strip().lower())
    except ValueError as exc:
        raise VitalAppError(
            status_code=400,
            error_code="invalid_invite_type",
            title="Invalid Invite Type",
            detail="Unsupported invite_type.",
        ) from exc

    raw = secrets.token_urlsafe(6).upper().replace("-", "").replace("_", "")[:10]
    inv = SocialInvite(
        creator_user_id=user.id,
        invite_type=kind.value,
        target_id=target_id,
        code=raw,
        max_uses=max_uses,
        expires_at=utcnow() + timedelta(days=expires_in_days),
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return {
        "id": inv.id,
        "code": inv.code,
        "invite_type": inv.invite_type,
        "target_id": inv.target_id,
        "deep_link": f"vital://invite/{inv.code}",
        "max_uses": inv.max_uses,
        "uses_count": inv.uses_count,
        "expires_at": format_utc_iso(inv.expires_at),
    }


def accept_social_invite(db: Session, user: User, code: str) -> dict[str, Any]:
    """Redeem a SocialInvite code with expiry, max_uses, block, and capped XP checks."""
    inv = db.scalar(select(SocialInvite).where(SocialInvite.code == code.strip().upper()))
    if not inv:
        raise VitalAppError(
            status_code=404, error_code="invite_not_found", title="Invite Not Found", detail="Invite code not found."
        )
    exp = ensure_utc(inv.expires_at)
    if exp is not None and exp < utcnow():
        raise VitalAppError(
            status_code=400, error_code="invite_expired", title="Invite Expired", detail="Invite code has expired."
        )
    if inv.uses_count >= inv.max_uses:
        raise VitalAppError(
            status_code=400, error_code="invite_exhausted", title="Invite Exhausted", detail="Invite usage limit reached."
        )
    if inv.creator_user_id in _get_blocked_ids(db, user.id):
        raise VitalAppError(
            status_code=403, error_code="invite_blocked", title="Invite Unavailable", detail="Cannot accept invite from blocked user."
        )

    kind = InviteKind(inv.invite_type)
    match kind:
        case InviteKind.CREW:
            if inv.target_id and not db.scalar(
                select(CommunityMember.id).where(
                    CommunityMember.community_id == inv.target_id, CommunityMember.user_id == user.id
                )
            ):
                db.add(CommunityMember(community_id=inv.target_id, user_id=user.id))
        case InviteKind.CHASER:
            target_uid = inv.target_id or inv.creator_user_id
            if target_uid != user.id and not db.scalar(
                select(Follow.id).where(Follow.follower_id == user.id, Follow.followee_id == target_uid)
            ):
                db.add(Follow(follower_id=user.id, followee_id=target_uid, status="accepted"))
        case InviteKind.BATTLE:
            if inv.target_id and not db.scalar(
                select(ChallengeMember.id).where(
                    ChallengeMember.challenge_id == inv.target_id, ChallengeMember.user_id == user.id
                )
            ):
                db.add(ChallengeMember(challenge_id=inv.target_id, user_id=user.id, score=0.0))
        case unreachable:
            assert_never(unreachable)

    inv.uses_count += 1
    xp_res = award_t0_self_report_xp(
        db,
        user_id=user.id,
        activity_code="onboarding_first_win",
        source_event_key=f"social_invite:{user.id}",
        commit=False,
    )
    db.commit()
    return {
        "accepted": True,
        "invite_type": inv.invite_type,
        "target_id": inv.target_id,
        "xp_awarded": int(xp_res.get("xp_amount", 0)),
    }
