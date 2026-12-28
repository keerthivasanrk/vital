"""Pulse post interactions: reactions, comments, and saved posts."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.identity.models import User, UserProfile
from app.modules.social.models import Comment, Post, Reaction, SavedPost


def react_to_post(db: Session, user: User, post_id: str, reaction_type: str) -> dict[str, str]:
    """Upsert a supportive reaction/cheer on a visible post."""
    post = db.get(Post, post_id)
    if not post or post.is_hidden:
        raise VitalAppError(status_code=404, error_code="post_not_found", title="Post Not Found", detail="Post not found")
    existing = db.scalar(select(Reaction).where(Reaction.post_id == post_id, Reaction.user_id == user.id))
    if existing:
        existing.reaction_type = reaction_type
    else:
        db.add(Reaction(post_id=post_id, user_id=user.id, reaction_type=reaction_type))
    db.commit()
    return {"post_id": post_id, "reaction_type": reaction_type}


def remove_reaction(db: Session, user: User, post_id: str) -> dict[str, Any]:
    """Remove the caller's reaction from a post."""
    existing = db.scalar(select(Reaction).where(Reaction.post_id == post_id, Reaction.user_id == user.id))
    if existing:
        db.delete(existing)
        db.commit()
    return {"post_id": post_id, "removed": existing is not None}


def comment_on_post(db: Session, user: User, post_id: str, content: str) -> Comment:
    """Create a comment on a visible post."""
    post = db.get(Post, post_id)
    if not post or post.is_hidden:
        raise VitalAppError(status_code=404, error_code="post_not_found", title="Post Not Found", detail="Post not found")
    comment = Comment(post_id=post_id, user_id=user.id, content=content)
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


def list_post_comments(db: Session, post_id: str) -> list[dict[str, Any]]:
    """List chronological comments for a post."""
    rows = db.scalars(select(Comment).where(Comment.post_id == post_id).order_by(Comment.created_at.asc())).all()
    out: list[dict[str, Any]] = []
    for c in rows:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == c.user_id))
        out.append(
            {
                "id": c.id,
                "user_id": c.user_id,
                "author_name": prof.display_name if prof else "VITAL Member",
                "content": c.content,
                "created_at": c.created_at,
            }
        )
    return out


def delete_own_comment(db: Session, user: User, post_id: str, comment_id: str) -> dict[str, Any]:
    """Delete a comment owned by the caller or a moderator."""
    comment = db.get(Comment, comment_id)
    if not comment or comment.post_id != post_id:
        raise VitalAppError(status_code=404, error_code="comment_not_found", title="Comment Not Found", detail="Comment not found")
    if comment.user_id != user.id and user.role not in {"admin", "moderator"}:
        raise VitalAppError(status_code=403, error_code="forbidden", title="Forbidden", detail="Cannot delete another user's comment")
    db.delete(comment)
    db.commit()
    return {"deleted": True, "comment_id": comment_id}


def toggle_save_post(db: Session, user: User, post_id: str) -> dict[str, Any]:
    """Toggle saved bookmark state for a post."""
    existing = db.scalar(select(SavedPost).where(SavedPost.user_id == user.id, SavedPost.post_id == post_id))
    if existing:
        db.delete(existing)
        db.commit()
        return {"post_id": post_id, "saved": False}
    db.add(SavedPost(user_id=user.id, post_id=post_id))
    db.commit()
    return {"post_id": post_id, "saved": True}
