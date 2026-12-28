"""Battle invitation listing and accept/decline response handling."""

from enum import StrEnum
from typing import Any, Literal, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.gamification.models import Challenge, ChallengeInvite, ChallengeMember
from app.modules.identity.models import User, UserProfile
from app.modules.social.social_helpers import _get_blocked_ids


class InviteAction(StrEnum):
    """Supported actions for responding to a Battle invite."""

    ACCEPT = "accept"
    DECLINE = "decline"


def list_challenge_invites(db: Session, user: User) -> list[dict[str, Any]]:
    """List incoming Battle invitations for `user`."""
    rows = db.scalars(
        select(ChallengeInvite)
        .where(ChallengeInvite.invitee_user_id == user.id)
        .order_by(desc(ChallengeInvite.created_at))
    ).all()
    out: list[dict[str, Any]] = []
    for inv in rows:
        ch = db.get(Challenge, inv.challenge_id)
        if not ch:
            continue
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == inv.inviter_user_id))
        out.append({
            "id": inv.id,
            "challenge_id": ch.id,
            "challenge_title": ch.title,
            "category": ch.category,
            "visibility": ch.visibility,
            "handicap_mode": ch.handicap_mode,
            "invite_code": ch.invite_code,
            "inviter_user_id": inv.inviter_user_id,
            "inviter_name": prof.display_name if prof else "VITAL Member",
            "status": inv.status,
            "created_at": format_utc_iso(inv.created_at),
            "responded_at": format_utc_iso(inv.responded_at),
        })
    return out


def respond_challenge_invite(
    db: Session, user: User, invite_id: str, action: Literal["accept", "decline"]
) -> dict[str, Any]:
    """Accept or decline an incoming Battle invite."""
    inv = db.get(ChallengeInvite, invite_id)
    if not inv:
        raise VitalAppError(
            status_code=404,
            error_code="challenge_invite_not_found",
            title="Invite Not Found",
            detail="Battle invite not found.",
        )
    if inv.invitee_user_id != user.id:
        raise VitalAppError(
            status_code=403,
            error_code="forbidden",
            title="Forbidden",
            detail="Cannot respond to another user's Battle invite.",
        )
    match InviteAction(action):
        case InviteAction.ACCEPT:
            ch = db.get(Challenge, inv.challenge_id)
            if not ch or not ch.is_active:
                raise VitalAppError(
                    status_code=404,
                    error_code="challenge_not_found",
                    title="Challenge Not Found",
                    detail="Active challenge not found.",
                )
            blocked = _get_blocked_ids(db, user.id)
            if inv.inviter_user_id in blocked or ch.creator_user_id in blocked:
                raise VitalAppError(
                    status_code=403,
                    error_code="challenge_forbidden",
                    title="Battle Unavailable",
                    detail="Cannot accept a Battle invite involving a blocked user.",
                )
            inv.status, inv.responded_at = "accepted", utcnow()
            if not db.scalar(
                select(ChallengeMember.id).where(
                    ChallengeMember.challenge_id == ch.id, ChallengeMember.user_id == user.id
                )
            ):
                db.add(ChallengeMember(challenge_id=ch.id, user_id=user.id, score=0.0))
        case InviteAction.DECLINE:
            inv.status, inv.responded_at = "declined", utcnow()
        case unreachable:
            assert_never(unreachable)
    db.commit()
    return {
        "id": inv.id,
        "challenge_id": inv.challenge_id,
        "status": inv.status,
        "joined": inv.status == "accepted",
        "responded_at": format_utc_iso(inv.responded_at),
    }
