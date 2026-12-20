"""API routes for Pulse Social Feed, Clips, Stories, Chasers/Chasing, Inbox, Communities, and Reports."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db, utcnow
from app.core.permissions import get_current_user
from app.modules.identity.models import User, UserProfile
from app.modules.social import service
from app.modules.social.models import Community, CommunityMember, Post, Story

social_router = APIRouter(prefix="/social", tags=["social"])


class PostCreateRequest(BaseModel):
    post_type: Literal["flex", "workout", "meal", "milestone", "transformation", "clip", "general"] = "flex"
    caption: str = Field(min_length=1, max_length=2000)
    visibility: Literal["public", "friends", "private"] = "friends"
    community_id: str | None = None
    achievement_card: dict[str, Any] | None = None
    clip_metadata: dict[str, Any] | None = None


class StoryCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    card_payload: dict[str, Any] = Field(default_factory=dict)
    visibility: Literal["public", "friends", "private"] = "friends"


class ReactionRequest(BaseModel):
    reaction_type: str = "like"


class CommentRequest(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class FriendshipActionRequest(BaseModel):
    target_user_id: str
    action: Literal["request", "accept"] = "request"


class ReportCreateRequest(BaseModel):
    target_type: Literal["post", "comment", "user"]
    target_id: str
    reason: str = Field(min_length=3, max_length=500)


class ConversationCreateRequest(BaseModel):
    participant_user_ids: list[str] = Field(min_length=1)
    title: str | None = None


class InboxMessageCreateRequest(BaseModel):
    message_type: Literal["text", "shared_workout", "shared_meal", "shared_post", "shared_challenge", "shared_achievement"] = "text"
    content: str = Field(default="", max_length=2000)
    attachment: dict[str, Any] | None = None


@social_router.get("/feed")
def feed(
    tab: Literal["for_you", "following", "clips"] = Query(default="for_you"),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return {"items": service.get_feed(db, user, tab=tab, limit=limit, offset=offset), "tab": tab}


@social_router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(
    payload: PostCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = service.create_post(
        db,
        user,
        post_type=payload.post_type,
        caption=payload.caption,
        visibility=payload.visibility,
        community_id=payload.community_id,
        achievement_card=payload.achievement_card,
        clip_metadata=payload.clip_metadata,
    )
    return {
        "id": post.id,
        "post_type": post.post_type,
        "caption": post.caption,
        "visibility": post.visibility,
        "achievement_card": post.achievement_card,
        "clip_metadata": post.clip_metadata,
        "created_at": post.created_at,
    }


@social_router.get("/posts/{post_id}")
def get_post(post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    post = db.get(Post, post_id)
    if not post or post.is_hidden:
        raise HTTPException(status_code=404, detail="Post not found")
    if post.visibility == "private" and post.user_id != user.id:
        raise HTTPException(status_code=403, detail="Private post")
    return {
        "id": post.id,
        "user_id": post.user_id,
        "post_type": post.post_type,
        "caption": post.caption,
        "visibility": post.visibility,
        "achievement_card": post.achievement_card,
        "clip_metadata": post.clip_metadata,
        "created_at": post.created_at,
    }


@social_router.post("/posts/{post_id}/reaction")
def add_reaction(
    post_id: str,
    payload: ReactionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.react_to_post(db, user, post_id, payload.reaction_type)


@social_router.post("/posts/{post_id}/save")
def save_post(post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.toggle_save_post(db, user, post_id)


@social_router.get("/posts/{post_id}/comments")
def list_comments(post_id: str, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"items": service.list_post_comments(db, post_id)}


@social_router.post("/posts/{post_id}/comment", status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: str,
    payload: CommentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = service.comment_on_post(db, user, post_id, payload.content)
    return {"id": c.id, "post_id": c.post_id, "content": c.content, "created_at": c.created_at}


@social_router.post("/stories", status_code=status.HTTP_201_CREATED)
def create_story(
    payload: StoryCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = service.create_story(
        db, user, title=payload.title, card_payload=payload.card_payload, visibility=payload.visibility
    )
    return {"id": s.id, "title": s.title, "expires_at": s.expires_at}


@social_router.get("/stories")
def list_stories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = utcnow()
    friend_ids = service._get_friend_ids(db, user.id) | service._get_chasing_ids(db, user.id) | {user.id}
    rows = db.scalars(
        select(Story).where(Story.expires_at > now).order_by(desc(Story.created_at))
    ).all()
    out = []
    for s in rows:
        if s.visibility == "public" or s.user_id in friend_ids:
            prof = db.scalar(select(UserProfile).where(UserProfile.user_id == s.user_id))
            out.append(
                {
                    "id": s.id,
                    "user_id": s.user_id,
                    "author_name": prof.display_name if prof else "VITAL Member",
                    "author_username": prof.username if prof else None,
                    "title": s.title,
                    "card_payload": s.card_payload,
                    "expires_at": s.expires_at,
                }
            )
    return out


@social_router.post("/follow/{target_user_id}")
def follow_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service.follow_user(db, user, target_user_id)


@social_router.delete("/follow/{target_user_id}")
def unfollow_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service.unfollow_user(db, user, target_user_id)


@social_router.get("/users/discover")
def discover_users(
    q: str = Query(default="", max_length=80),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return {"items": service.discover_users(db, user, query=q)}


@social_router.get("/users/{target_user_id}/profile")
def social_profile(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service.get_social_user_profile(db, user, target_user_id)


@social_router.get("/users/{target_user_id}/chasers")
def user_chasers(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return {"items": service.list_chasers_or_chasing(db, user, target_user_id, "chasers")}


@social_router.get("/users/{target_user_id}/chasing")
def user_chasing(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return {"items": service.list_chasers_or_chasing(db, user, target_user_id, "chasing")}


@social_router.post("/blocks/{target_user_id}")
def block_user(
    target_user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service.block_user(db, user, target_user_id)


@social_router.post("/friendships")
def handle_friendship(
    payload: FriendshipActionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.request_or_accept_friendship(db, user, payload.target_user_id, payload.action)


@social_router.get("/friends")
def list_friends(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = service._get_friend_ids(db, user.id)
    out = []
    for fid in ids:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == fid))
        out.append({"user_id": fid, "display_name": prof.display_name if prof else "VITAL Member"})
    return {"friends": out}


@social_router.get("/communities")
def list_communities(db: Session = Depends(get_db)):
    service.seed_communities(db)
    rows = db.scalars(select(Community)).all()
    return [
        {"id": c.id, "name": c.name, "category": c.category, "description": c.description}
        for c in rows
    ]


@social_router.post("/communities/{community_id}/join")
def join_community(
    community_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comm = db.get(Community, community_id)
    if not comm:
        raise HTTPException(status_code=404, detail="Community not found")
    existing = db.scalar(
        select(CommunityMember).where(
            CommunityMember.community_id == community_id, CommunityMember.user_id == user.id
        )
    )
    if not existing:
        db.add(CommunityMember(community_id=community_id, user_id=user.id))
        db.commit()
    return {"community_id": community_id, "joined": True}


@social_router.post("/reports", status_code=status.HTTP_201_CREATED)
def report_content(
    payload: ReportCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = service.create_report(
        db, user, target_type=payload.target_type, target_id=payload.target_id, reason=payload.reason
    )
    return {"id": r.id, "status": r.status}


@social_router.get("/inbox/conversations")
def list_inbox(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"items": service.list_conversations(db, user)}


@social_router.post("/inbox/conversations", status_code=status.HTTP_201_CREATED)
def start_conversation(
    payload: ConversationCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.create_or_get_conversation(
        db, user, participant_user_ids=payload.participant_user_ids, title=payload.title
    )


@social_router.get("/inbox/conversations/{conv_id}/messages")
def get_messages(conv_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"items": service.list_messages(db, user, conv_id)}


@social_router.post("/inbox/conversations/{conv_id}/messages", status_code=status.HTTP_201_CREATED)
def post_message(
    conv_id: str,
    payload: InboxMessageCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.send_message(
        db,
        user,
        conv_id,
        message_type=payload.message_type,
        content=payload.content,
        attachment=payload.attachment,
    )
