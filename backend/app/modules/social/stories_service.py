"""Ephemeral 24h Pulse Stories creation, mute/block-filtered listing, and deduplicated StoryViews."""

from datetime import timedelta
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.storage import storage
from app.modules.identity.models import User, UserProfile
from app.modules.social.models import Story
from app.modules.social.models_v2 import StoryView
from app.modules.social.social_helpers import (
    _get_blocked_ids,
    _get_chasing_ids,
    _get_friend_ids,
    _get_muted_ids,
)


def create_story(
    db: Session,
    user: User,
    *,
    title: str,
    card_payload: dict[str, Any] | None = None,
    visibility: str = "friends",
    media_key: str | None = None,
    stickers: list[str] | None = None,
) -> Story:
    """Create a 24h ephemeral Story with optional signed media key and stickers."""
    payload = dict(card_payload or {})
    if media_key:
        payload["media_key"] = media_key
        payload["media_url"] = storage.create_signed_url(bucket=storage.social_bucket, key=media_key)
    if stickers:
        payload["stickers"] = stickers
    story = Story(
        user_id=user.id,
        title=title,
        card_payload=payload,
        visibility=visibility,
        expires_at=utcnow() + timedelta(hours=24),
    )
    db.add(story)
    db.commit()
    db.refresh(story)
    return story


def list_stories(db: Session, user: User) -> list[dict[str, Any]]:
    """List active Stories excluding blocked and muted authors, with view counts."""
    now = utcnow()
    blocked, muted = _get_blocked_ids(db, user.id), _get_muted_ids(db, user.id)
    friend_ids = _get_friend_ids(db, user.id) | _get_chasing_ids(db, user.id) | {user.id}
    rows = db.scalars(select(Story).where(Story.expires_at > now).order_by(desc(Story.created_at))).all()
    out: list[dict[str, Any]] = []
    for s in rows:
        if s.user_id in blocked or s.user_id in muted:
            continue
        if s.visibility != "public" and s.user_id not in friend_ids:
            continue
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == s.user_id))
        view_count = db.scalar(select(func.count(StoryView.id)).where(StoryView.story_id == s.id)) or 0
        viewed = bool(
            db.scalar(select(StoryView.id).where(StoryView.story_id == s.id, StoryView.viewer_user_id == user.id))
        )
        out.append(
            {
                "id": s.id,
                "user_id": s.user_id,
                "author_name": prof.display_name if prof else "VITAL Member",
                "author_username": prof.username if prof else None,
                "title": s.title,
                "card_payload": s.card_payload,
                "view_count": int(view_count),
                "viewer_has_viewed": viewed,
                "expires_at": s.expires_at,
            }
        )
    return out


def record_story_view(db: Session, user: User, story_id: str) -> dict[str, Any]:
    """Record a deduplicated StoryView for an active visible Story."""
    story = db.get(Story, story_id)
    if not story:
        raise VitalAppError(status_code=404, error_code="story_not_found", title="Story Not Found", detail="Story not found")
    if story.user_id in _get_blocked_ids(db, user.id):
        raise VitalAppError(status_code=403, error_code="forbidden", title="Forbidden", detail="Cannot view blocked user's story")
    if not db.scalar(select(StoryView.id).where(StoryView.story_id == story_id, StoryView.viewer_user_id == user.id)):
        db.add(StoryView(story_id=story_id, viewer_user_id=user.id))
        db.commit()
    total = db.scalar(select(func.count(StoryView.id)).where(StoryView.story_id == story_id)) or 0
    return {"story_id": story_id, "viewed": True, "view_count": int(total)}


def list_story_views(db: Session, user: User, story_id: str) -> list[dict[str, Any]]:
    """Return private viewer list for a Story author only."""
    story = db.get(Story, story_id)
    if not story:
        raise VitalAppError(status_code=404, error_code="story_not_found", title="Story Not Found", detail="Story not found")
    if story.user_id != user.id:
        raise VitalAppError(status_code=403, error_code="forbidden", title="Forbidden", detail="Only story author may list story viewers")
    rows = db.scalars(select(StoryView).where(StoryView.story_id == story_id).order_by(desc(StoryView.viewed_at))).all()
    return [
        {
            "viewer_user_id": r.viewer_user_id,
            "display_name": (prof.display_name if (prof := db.scalar(select(UserProfile).where(UserProfile.user_id == r.viewer_user_id))) else "VITAL Member"),
            "viewed_at": format_utc_iso(r.viewed_at),
        }
        for r in rows
    ]
