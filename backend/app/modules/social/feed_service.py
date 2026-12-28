"""Pulse Social feed, post creation/hydration, wellbeing filtering, and deletion."""

from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.core.storage import storage
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.clip_provider import get_clip_media_provider
from app.modules.social.feed_ranking import (
    ViewerFeedContext,
    attach_media_rows,
    compute_wellbeing_rank_score,
    rank_and_diversify_posts,
    serialize_post,
)
from app.modules.social.feed_ranking import (
    serialize_created_post as _serialize_created,
)
from app.modules.social.models import Comment, CommunityMember, Post, Reaction, SavedPost
from app.modules.social.moderation_filter import TELE_MANAS_HELPLINE, classify_text_content
from app.modules.social.seed_cold_start import ensure_cold_start_seeded, seed_communities
from app.modules.social.social_helpers import (
    _can_view_post,
    _get_blocked_ids,
    _get_chasing_ids,
    _get_friend_ids,
    _get_muted_ids,
    _is_coach_user,
    _resolve_default_visibility,
)


def create_post(
    db: Session,
    user: User,
    *,
    post_type: str,
    caption: str,
    visibility: str | None = "default",
    community_id: str | None = None,
    achievement_card: dict[str, Any] | None = None,
    clip_metadata: dict[str, Any] | None = None,
    macros_visible: bool | None = None,
    blur_preview: bool | None = None,
    media_keys: list[dict[str, Any]] | None = None,
    is_sample: bool = False,
) -> Post:
    """Create a Pulse post/clip with privacy defaults, wellbeing filtering, and PostMedia rows."""
    mod = classify_text_content(caption)
    if mod.csam_critical or mod.prohibited_substance_sale:
        raise VitalAppError(
            status_code=422,
            error_code="content_policy_violation",
            title="Content Policy Violation",
            detail="Post violates VITAL community safety rules and cannot be published.",
        )

    resolved_vis = _resolve_default_visibility(db, user.id, post_type, visibility)
    should_hide = bool(mod.self_harm_or_ed and is_enabled(db, "social_moderation_auto_filter", default=True))
    post = Post(
        user_id=user.id,
        post_type=post_type,
        caption=caption,
        visibility=resolved_vis,
        community_id=community_id,
        achievement_card=achievement_card,
        clip_metadata=clip_metadata,
        is_hidden=should_hide,
        macros_visible=bool(macros_visible) if macros_visible is not None else False,
        blur_preview=bool(blur_preview) if blur_preview is not None else False,
        is_sample=is_sample,
        wellbeing_score=max(0.0, round(1.0 - mod.wellbeing_penalty, 3)),
    )
    db.add(post)
    db.flush()
    attach_media_rows(db, post.id, post_type, media_keys)

    if should_hide:
        record_audit(
            db, actor_user_id=user.id, action="POST_AUTO_HIDDEN_SAFETY", target_type="post",
            target_id=post.id, details={"flags": list(mod.flags), "helpline": TELE_MANAS_HELPLINE},
        )
    emit_event(
        db, event_type="POST_CREATED", aggregate_type="post", aggregate_id=post.id,
        payload={"user_id": user.id, "post_type": post_type, "visibility": resolved_vis, "auto_hidden": should_hide},
    )
    db.commit()
    db.refresh(post)
    return post


def serialize_created_post(db: Session, post: Post) -> dict[str, Any]:
    """Serialize a newly created post with signed media and self-harm support notice."""
    return _serialize_created(db, post, helpline_notice=TELE_MANAS_HELPLINE)


def get_post_detail(db: Session, user: User, post_id: str) -> dict[str, Any]:
    """Fetch a single visible post respecting blocks, mutes, and private visibility."""
    post = db.get(Post, post_id)
    blocked_ids, muted_ids = _get_blocked_ids(db, user.id), _get_muted_ids(db, user.id)
    if not post or post.is_hidden or post.user_id in blocked_ids or post.user_id in muted_ids:
        raise VitalAppError(status_code=404, error_code="post_not_found", title="Post Not Found", detail="Post not found")
    friend_ids, chasing_ids = _get_friend_ids(db, user.id), _get_chasing_ids(db, user.id)
    is_priv = bool(db.scalar(select(UserSettings.is_private_account).where(UserSettings.user_id == post.user_id)))
    priv_set = {post.user_id} if is_priv else set()
    if not _can_view_post(
        post, user.id, friend_ids=friend_ids, chasing_ids=chasing_ids,
        blocked_ids=blocked_ids, muted_ids=muted_ids, private_author_ids=priv_set,
    ):
        raise VitalAppError(status_code=403, error_code="private_post", title="Private Post", detail="Private post")
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == post.user_id))
    rc = db.scalar(select(func.count(Reaction.id)).where(Reaction.post_id == post.id)) or 0
    cc = db.scalar(select(func.count(Comment.id)).where(Comment.post_id == post.id)) or 0
    ur = db.scalar(select(Reaction.reaction_type).where(Reaction.post_id == post.id, Reaction.user_id == user.id))
    is_saved = bool(db.scalar(select(SavedPost.id).where(SavedPost.user_id == user.id, SavedPost.post_id == post.id)))
    return serialize_post(
        db, post, viewer_id=user.id, author_profile=prof, author_is_coach=_is_coach_user(db, post.user_id),
        reactions_count=rc, comments_count=cc, user_reaction=ur, is_saved=is_saved,
    )


def _collect_feed_entries(
    db: Session, user: User, *, tab: str, saved_only: bool, community_id: str | None,
    ctx: ViewerFeedContext, blocked_ids: set[str], muted_ids: set[str],
) -> list[tuple[Post, float, dict[str, Any]]]:
    posts = db.scalars(select(Post).where(Post.is_hidden.is_(False)).order_by(desc(Post.created_at)).limit(150)).all()
    author_ids = {p.user_id for p in posts}
    private_authors = (
        set(db.scalars(select(UserSettings.user_id).where(UserSettings.user_id.in_(author_ids), UserSettings.is_private_account.is_(True))).all())
        if author_ids else set()
    )
    media_provider, now_utc = get_clip_media_provider(db), utcnow()
    entries: list[tuple[Post, float, dict[str, Any]]] = []
    for p in posts:
        if (tab == "clips" and p.post_type != "clip") or (saved_only and p.id not in ctx.saved_post_ids):
            continue
        if tab == "following" and p.user_id not in (set(ctx.chasing_ids) | set(ctx.friend_ids) | {user.id}):
            continue
        if community_id and p.community_id != community_id:
            continue
        if not _can_view_post(
            p, user.id, friend_ids=set(ctx.friend_ids), chasing_ids=set(ctx.chasing_ids),
            blocked_ids=blocked_ids, muted_ids=muted_ids, private_author_ids=private_authors,
        ):
            continue
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == p.user_id))
        rc = db.scalar(select(func.count(Reaction.id)).where(Reaction.post_id == p.id)) or 0
        cc = db.scalar(select(func.count(Comment.id)).where(Comment.post_id == p.id)) or 0
        ur = db.scalar(select(Reaction.reaction_type).where(Reaction.post_id == p.id, Reaction.user_id == user.id))
        score = compute_wellbeing_rank_score(p, ctx=ctx, reactions_count=rc, comments_count=cc, now_utc=now_utc)
        item = serialize_post(
            db, p, viewer_id=user.id, author_profile=prof, author_is_coach=_is_coach_user(db, p.user_id),
            reactions_count=rc, comments_count=cc, user_reaction=ur, is_saved=(p.id in ctx.saved_post_ids),
            media_provider=media_provider, rank_score=score,
        )
        entries.append((p, score, item))
    return entries


def get_feed(
    db: Session, user: User, *, tab: str = "for_you", limit: int = 30, offset: int = 0,
    saved_only: bool = False, community_id: str | None = None,
) -> list[dict[str, Any]]:
    """Return ranked, muted/blocked-filtered Pulse feed; auto-seed cold start if For-You is empty."""
    seed_communities(db)
    blocked_ids, muted_ids = _get_blocked_ids(db, user.id), _get_muted_ids(db, user.id)
    ctx = ViewerFeedContext(
        viewer_id=user.id,
        friend_ids=frozenset(_get_friend_ids(db, user.id)),
        chasing_ids=frozenset(_get_chasing_ids(db, user.id)),
        community_ids=frozenset(db.scalars(select(CommunityMember.community_id).where(CommunityMember.user_id == user.id)).all()),
        saved_post_ids=frozenset(db.scalars(select(SavedPost.post_id).where(SavedPost.user_id == user.id)).all()),
        auto_filter_enabled=is_enabled(db, "social_moderation_auto_filter", default=True),
    )
    entries = _collect_feed_entries(
        db, user, tab=tab, saved_only=saved_only, community_id=community_id, ctx=ctx, blocked_ids=blocked_ids, muted_ids=muted_ids
    )
    if not entries and tab == "for_you" and not saved_only and not community_id and not ctx.friend_ids and not ctx.chasing_ids:
        ensure_cold_start_seeded(db)
        entries = _collect_feed_entries(
            db, user, tab=tab, saved_only=saved_only, community_id=community_id, ctx=ctx, blocked_ids=blocked_ids, muted_ids=muted_ids
        )
    return rank_and_diversify_posts(entries, apply_diversity=(tab == "for_you"))[offset : offset + limit]


def delete_own_post(db: Session, user: User, post_id: str) -> dict[str, Any]:
    """Delete an author's own post (or moderator) and purge attached local media objects."""
    post = db.get(Post, post_id)
    if not post:
        raise VitalAppError(status_code=404, error_code="post_not_found", title="Post Not Found", detail="Post not found")
    if post.user_id != user.id and user.role not in {"admin", "moderator"}:
        raise VitalAppError(status_code=403, error_code="forbidden", title="Forbidden", detail="Cannot delete another user's post")
    for media in post.media:
        if media.storage_bucket != "mux":
            storage.delete_object(bucket=media.storage_bucket, key=media.storage_key)
    db.delete(post)
    db.commit()
    return {"deleted": True, "post_id": post_id}
