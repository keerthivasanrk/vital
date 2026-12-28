"""Social graph service: follows, private follow requests, chaser removal, mutes, blocks, and friendships."""

from typing import Any, Literal, assert_never

from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.gamification.models import UserXpBalance
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.models import Follow, Friendship, UserBlock
from app.modules.social.models_v2 import UserMute
from app.modules.social.social_helpers import _get_blocked_ids, _get_chasing_ids


def follow_user(db: Session, user: User, target_user_id: str) -> dict[str, Any]:
    """Chase a user immediately if public or create a pending follow request if private."""
    if target_user_id == user.id:
        raise VitalAppError(status_code=400, error_code="cannot_chase_self", title="Invalid Follow", detail="Cannot chase yourself")
    target = db.get(User, target_user_id)
    if not target or not target.is_active or target.deleted_at is not None:
        raise VitalAppError(status_code=404, error_code="user_not_found", title="User Not Found", detail="User not found")
    if target_user_id in _get_blocked_ids(db, user.id):
        raise VitalAppError(status_code=403, error_code="user_blocked", title="Follow Blocked", detail="Cannot chase a blocked user")

    is_private = bool(db.scalar(select(UserSettings.is_private_account).where(UserSettings.user_id == target_user_id)))
    desired_status = "pending" if is_private else "accepted"
    existing = db.scalar(select(Follow).where(Follow.follower_id == user.id, Follow.followee_id == target_user_id))
    if existing:
        if existing.status == "rejected":
            existing.status = desired_status
            db.commit()
        return {"target_user_id": target_user_id, "chasing": existing.status == "accepted", "status": existing.status}

    db.add(Follow(follower_id=user.id, followee_id=target_user_id, status=desired_status))
    db.commit()
    return {"target_user_id": target_user_id, "chasing": desired_status == "accepted", "status": desired_status}


def unfollow_user(db: Session, user: User, target_user_id: str) -> dict[str, Any]:
    """Stop chasing a user."""
    existing = db.scalar(select(Follow).where(Follow.follower_id == user.id, Follow.followee_id == target_user_id))
    if existing:
        db.delete(existing)
        db.commit()
    return {"target_user_id": target_user_id, "chasing": False}


def list_follow_requests(db: Session, user: User) -> list[dict[str, Any]]:
    """List pending incoming Chaser follow requests for a private account."""
    rows = db.scalars(
        select(Follow).where(Follow.followee_id == user.id, Follow.status == "pending").order_by(desc(Follow.created_at))
    ).all()
    out: list[dict[str, Any]] = []
    for f in rows:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == f.follower_id))
        out.append(
            {
                "id": f.id,
                "follower_user_id": f.follower_id,
                "display_name": prof.display_name if prof else "VITAL Member",
                "username": prof.username if prof else None,
                "status": f.status,
                "created_at": format_utc_iso(f.created_at),
            }
        )
    return out


def respond_follow_request(
    db: Session, user: User, request_id: str, action: Literal["accept", "reject"]
) -> dict[str, Any]:
    """Accept or reject a pending incoming Chaser request."""
    row = db.scalar(select(Follow).where(Follow.id == request_id, Follow.followee_id == user.id))
    if row is None:
        row = db.scalar(
            select(Follow).where(Follow.follower_id == request_id, Follow.followee_id == user.id, Follow.status == "pending")
        )
    if row is None:
        raise VitalAppError(status_code=404, error_code="follow_request_not_found", title="Not Found", detail="Follow request not found")
    match action:
        case "accept":
            row.status = "accepted"
        case "reject":
            row.status = "rejected"
        case unreachable:
            assert_never(unreachable)
    db.commit()
    return {"id": row.id, "follower_user_id": row.follower_id, "status": row.status}


def remove_chaser(db: Session, user: User, follower_user_id: str) -> dict[str, Any]:
    """Quietly remove an accepted follower without blocking."""
    row = db.scalar(select(Follow).where(Follow.follower_id == follower_user_id, Follow.followee_id == user.id))
    if row:
        db.delete(row)
        db.commit()
    return {"removed_user_id": follower_user_id, "removed": row is not None}


def mute_user(db: Session, user: User, target_user_id: str) -> dict[str, Any]:
    """Silently mute a user's posts and stories without notifying them."""
    if target_user_id == user.id:
        raise VitalAppError(status_code=400, error_code="cannot_mute_self", title="Invalid Mute", detail="Cannot mute yourself")
    target = db.get(User, target_user_id)
    if not target or not target.is_active:
        raise VitalAppError(status_code=404, error_code="user_not_found", title="User Not Found", detail="User not found")
    if not db.scalar(select(UserMute.id).where(UserMute.muter_user_id == user.id, UserMute.muted_user_id == target_user_id)):
        db.add(UserMute(muter_user_id=user.id, muted_user_id=target_user_id))
        db.commit()
    return {"muted_user_id": target_user_id, "muted": True}


def unmute_user(db: Session, user: User, target_user_id: str) -> dict[str, Any]:
    """Remove a silent mute."""
    row = db.scalar(select(UserMute).where(UserMute.muter_user_id == user.id, UserMute.muted_user_id == target_user_id))
    if row:
        db.delete(row)
        db.commit()
    return {"muted_user_id": target_user_id, "muted": False}


def list_muted_users(db: Session, user: User) -> list[dict[str, Any]]:
    """List accounts muted by the caller."""
    rows = db.scalars(select(UserMute).where(UserMute.muter_user_id == user.id).order_by(desc(UserMute.created_at))).all()
    return [
        {
            "user_id": r.muted_user_id,
            "display_name": (prof.display_name if (prof := db.scalar(select(UserProfile).where(UserProfile.user_id == r.muted_user_id))) else "VITAL Member"),
            "username": prof.username if prof else None,
            "muted_at": format_utc_iso(r.created_at),
        }
        for r in rows
    ]


def block_user(db: Session, user: User, target_user_id: str) -> dict[str, Any]:
    """Block a user and remove follow and friendship links bidirectionally."""
    if target_user_id == user.id:
        raise VitalAppError(status_code=400, error_code="cannot_block_self", title="Invalid Block", detail="Cannot block yourself")
    if not db.scalar(select(UserBlock.id).where(UserBlock.blocker_user_id == user.id, UserBlock.blocked_user_id == target_user_id)):
        db.add(UserBlock(blocker_user_id=user.id, blocked_user_id=target_user_id))
    for f in db.scalars(
        select(Follow).where(
            or_((Follow.follower_id == user.id) & (Follow.followee_id == target_user_id), (Follow.follower_id == target_user_id) & (Follow.followee_id == user.id))
        )
    ).all():
        db.delete(f)
    for fr in db.scalars(
        select(Friendship).where(
            or_((Friendship.requester_id == user.id) & (Friendship.addressee_id == target_user_id), (Friendship.requester_id == target_user_id) & (Friendship.addressee_id == user.id))
        )
    ).all():
        db.delete(fr)
    db.commit()
    return {"blocked_user_id": target_user_id, "blocked": True}


def list_chasers_or_chasing(db: Session, viewer: User, target_user_id: str, kind: str) -> list[dict[str, Any]]:
    """List accepted chasers or chasing accounts for a user."""
    my_chasing = _get_chasing_ids(db, viewer.id)
    user_ids = (
        [f.follower_id for f in db.scalars(select(Follow).where(Follow.followee_id == target_user_id, Follow.status == "accepted")).all()]
        if kind == "chasers"
        else [f.followee_id for f in db.scalars(select(Follow).where(Follow.follower_id == target_user_id, Follow.status == "accepted")).all()]
    )
    out: list[dict[str, Any]] = []
    for uid in user_ids:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == uid))
        bal = db.get(UserXpBalance, uid)
        out.append({"user_id": uid, "display_name": prof.display_name if prof else "VITAL Member", "username": prof.username if prof else None, "level": bal.level if bal else 1, "is_chasing": uid in my_chasing})
    return out


def request_or_accept_friendship(db: Session, user: User, target_user_id: str, action: str) -> dict[str, Any]:
    """Send or accept a mutual friend request."""
    if target_user_id == user.id:
        raise VitalAppError(status_code=400, error_code="cannot_friend_self", title="Invalid Friendship", detail="Cannot friend yourself")
    if action == "request":
        existing = db.scalar(
            select(Friendship).where(
                or_((Friendship.requester_id == user.id) & (Friendship.addressee_id == target_user_id), (Friendship.requester_id == target_user_id) & (Friendship.addressee_id == user.id))
            )
        )
        if existing:
            return {"id": existing.id, "status": existing.status}
        fr = Friendship(requester_id=user.id, addressee_id=target_user_id, status="pending")
        db.add(fr)
        db.flush()
        emit_event(db, event_type="FRIEND_REQUESTED", aggregate_type="friendship", aggregate_id=fr.id, payload={"requester_id": user.id, "addressee_id": target_user_id})
        db.commit()
        return {"id": fr.id, "status": fr.status}
    if action == "accept":
        fr = db.scalar(select(Friendship).where(Friendship.requester_id == target_user_id, Friendship.addressee_id == user.id))
        if not fr:
            raise VitalAppError(status_code=404, error_code="friend_request_not_found", title="Not Found", detail="Pending friend request not found")
        fr.status = "accepted"
        db.commit()
        return {"id": fr.id, "status": fr.status}
    raise VitalAppError(status_code=400, error_code="unsupported_friendship_action", title="Invalid Action", detail="Unsupported friendship action")
