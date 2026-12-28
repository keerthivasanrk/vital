"""Social graph routes: follows, follow requests, chasers, mutes, discovery, showcases, blocks, and friends."""

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User, UserProfile
from app.modules.social import service
from app.modules.social.schemas import FollowRespondRequest, FriendshipActionRequest

social_graph_router = APIRouter(tags=["social"])


@social_graph_router.post("/follow/{target_user_id}")
def follow_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.follow_user(db, user, target_user_id)


@social_graph_router.delete("/follow/{target_user_id}")
def unfollow_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.unfollow_user(db, user, target_user_id)


@social_graph_router.get("/follow-requests")
def follow_requests(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_follow_requests(db, user)}


@social_graph_router.post("/follow-requests/{request_id}/respond")
def respond_follow_request(
    request_id: str,
    payload: FollowRespondRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.respond_follow_request(db, user, request_id, payload.action)


@social_graph_router.delete("/chasers/{follower_user_id}")
def remove_chaser(
    follower_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.remove_chaser(db, user, follower_user_id)


@social_graph_router.post("/mutes/{target_user_id}")
def mute_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.mute_user(db, user, target_user_id)


@social_graph_router.delete("/mutes/{target_user_id}")
def unmute_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.unmute_user(db, user, target_user_id)


@social_graph_router.get("/mutes")
def list_mutes(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_muted_users(db, user)}


@social_graph_router.get("/users/discover")
def discover_users(
    q: str = Query(default="", max_length=80),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {"items": service.discover_users(db, user, query=q)}


@social_graph_router.get("/users/suggestions")
def user_suggestions(
    limit: int = Query(default=15, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {"items": service.suggest_chasers(db, user, limit=limit)}


@social_graph_router.get("/users/{target_user_id}/profile")
def social_profile(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_social_user_profile(db, user, target_user_id)


@social_graph_router.get("/users/{target_user_id}/showcase")
def user_showcase(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_user_showcase(db, user, target_user_id)


@social_graph_router.get("/users/{target_user_id}/chasers")
def user_chasers(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_chasers_or_chasing(db, user, target_user_id, "chasers")}


@social_graph_router.get("/users/{target_user_id}/chasing")
def user_chasing(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_chasers_or_chasing(db, user, target_user_id, "chasing")}


@social_graph_router.post("/blocks/{target_user_id}")
def block_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.block_user(db, user, target_user_id)


@social_graph_router.post("/friendships")
def handle_friendship(
    payload: FriendshipActionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.request_or_accept_friendship(db, user, payload.target_user_id, payload.action)


@social_graph_router.get("/friends")
def list_friends(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    ids = service._get_friend_ids(db, user.id)
    out = [
        {
            "user_id": fid,
            "display_name": prof.display_name if (prof := db.scalar(select(UserProfile).where(UserProfile.user_id == fid))) else "VITAL Member",
        }
        for fid in ids
    ]
    return {"friends": out}
