"""API routes for Pulse Feed, Posts, Reactions, Comments, and Stories."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.social import service
from app.modules.social.router_graph import social_graph_router
from app.modules.social.schemas import (
    CommentRequest,
    PostCreateRequest,
    ReactionRequest,
    StoryCreateRequest,
)

social_router = APIRouter(prefix="/social", tags=["social"])
social_router.include_router(social_graph_router)


@social_router.get("/feed")
def feed(
    tab: Literal["for_you", "following", "clips"] = Query(default="for_you"),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    saved_only: bool = Query(default=False),
    community_id: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {
        "items": service.get_feed(
            db, user, tab=tab, limit=limit, offset=offset, saved_only=saved_only, community_id=community_id
        ),
        "tab": tab,
    }


@social_router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(
    payload: PostCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    media_keys = [m.model_dump() for m in payload.media_keys] if payload.media_keys else None
    post = service.create_post(
        db,
        user,
        post_type=payload.post_type,
        caption=payload.caption,
        visibility=payload.visibility,
        community_id=payload.community_id,
        achievement_card=payload.achievement_card,
        clip_metadata=payload.clip_metadata,
        macros_visible=payload.macros_visible,
        blur_preview=payload.blur_preview,
        media_keys=media_keys,
    )
    return service.serialize_created_post(db, post)


@social_router.get("/posts/{post_id}")
def get_post(
    post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_post_detail(db, user, post_id)


@social_router.delete("/posts/{post_id}")
def delete_post(
    post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.delete_own_post(db, user, post_id)


@social_router.post("/posts/{post_id}/reaction")
def add_reaction(
    post_id: str,
    payload: ReactionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return service.react_to_post(db, user, post_id, payload.reaction_type)


@social_router.delete("/posts/{post_id}/reaction")
def delete_reaction(
    post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.remove_reaction(db, user, post_id)


@social_router.post("/posts/{post_id}/save")
def save_post(
    post_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.toggle_save_post(db, user, post_id)


@social_router.get("/posts/{post_id}/comments")
def list_comments(
    post_id: str, _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_post_comments(db, post_id)}


@social_router.post("/posts/{post_id}/comment", status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: str,
    payload: CommentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    c = service.comment_on_post(db, user, post_id, payload.content)
    return {"id": c.id, "post_id": c.post_id, "content": c.content, "created_at": c.created_at}


@social_router.delete("/posts/{post_id}/comments/{comment_id}")
def delete_comment(
    post_id: str,
    comment_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.delete_own_comment(db, user, post_id, comment_id)


@social_router.post("/stories", status_code=status.HTTP_201_CREATED)
def create_story(
    payload: StoryCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    s = service.create_story(
        db,
        user,
        title=payload.title,
        card_payload=payload.card_payload,
        visibility=payload.visibility,
        media_key=payload.media_key,
        stickers=payload.stickers,
    )
    return {"id": s.id, "title": s.title, "card_payload": s.card_payload, "expires_at": s.expires_at}


@social_router.get("/stories")
def list_stories(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    return service.list_stories(db, user)


@social_router.post("/stories/{story_id}/view")
def view_story(
    story_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.record_story_view(db, user, story_id)


@social_router.get("/stories/{story_id}/views")
def story_views(
    story_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_story_views(db, user, story_id)}
