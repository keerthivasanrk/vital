"""Wellbeing Feed Ranking v1 scoring, macro-privacy filtering, and media URL hydration."""

import math
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Final

from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso
from app.core.storage import storage
from app.modules.identity.models import UserProfile
from app.modules.social.clip_provider import ClipMediaProvider, get_clip_media_provider
from app.modules.social.models import Post, PostMedia

_SENSITIVE_MACRO_KEYS: Final[frozenset[str]] = frozenset(
    {"calories", "kcal", "protein_g", "carbs_g", "fat_g", "macros", "total_calories"}
)


@dataclass(frozen=True, slots=True)
class ViewerFeedContext:
    """Preloaded social affinity sets for deterministic feed ranking."""

    viewer_id: str
    friend_ids: frozenset[str]
    chasing_ids: frozenset[str]
    community_ids: frozenset[str]
    saved_post_ids: frozenset[str]
    auto_filter_enabled: bool = True


def _sanitize_card_macros(
    card: dict[str, Any] | None, *, post_type: str, macros_visible: bool, is_author: bool
) -> dict[str, Any] | None:
    if card is None:
        return None
    if post_type != "meal" or macros_visible or is_author:
        return card
    return {k: v for k, v in card.items() if k.lower() not in _SENSITIVE_MACRO_KEYS}


def hydrate_post_media(
    db: Session, post: Post, *, provider: ClipMediaProvider | None = None
) -> list[dict[str, Any]]:
    """Resolve signed playback, thumbnail, and caption VTT URLs for PostMedia rows."""
    if not post.media:
        return []
    active_provider = provider or get_clip_media_provider(db)
    return [active_provider.resolve_media_urls(m) for m in post.media]


def compute_wellbeing_rank_score(
    post: Post,
    *,
    ctx: ViewerFeedContext,
    reactions_count: int,
    comments_count: int,
    now_utc: datetime,
    prior_author_count: int = 0,
) -> float:
    """Compute Wellbeing Ranking v1 combining recency, affinity, cheers, diversity, and wellbeing penalty."""
    created = ensure_utc(post.created_at) or now_utc
    age_hours = max(0.0, (now_utc - created).total_seconds() / 3600.0)
    recency = 10.0 / (1.0 + age_hours / 12.0)

    affinity = 0.0
    if post.user_id in ctx.friend_ids:
        affinity += 4.0
    if post.user_id in ctx.chasing_ids:
        affinity += 2.5
    if post.community_id and post.community_id in ctx.community_ids:
        affinity += 1.5
    if post.achievement_card:
        affinity += 1.0
    if post.is_sample and not ctx.friend_ids and not ctx.chasing_ids:
        affinity += 0.5

    cheer_score = min(3.0, math.log1p(max(0, reactions_count + comments_count)) * 1.2)
    diversity_penalty = prior_author_count * 1.8

    wellbeing_penalty = 0.0
    if ctx.auto_filter_enabled:
        wb = float(post.wellbeing_score)
        if wb < 1.0:
            wellbeing_penalty = (1.0 - max(-1.0, wb)) * 12.0

    return round(recency + affinity + cheer_score - diversity_penalty - wellbeing_penalty, 4)


def serialize_post(
    db: Session,
    post: Post,
    *,
    viewer_id: str,
    author_profile: UserProfile | None,
    author_is_coach: bool,
    reactions_count: int,
    comments_count: int,
    user_reaction: str | None,
    is_saved: bool,
    media_provider: ClipMediaProvider | None = None,
    rank_score: float = 0.0,
) -> dict[str, Any]:
    """Serialize a Post with signed media URLs, macro privacy, blur preview, and sample badges."""
    is_author = post.user_id == viewer_id
    safe_card = _sanitize_card_macros(
        post.achievement_card,
        post_type=post.post_type,
        macros_visible=post.macros_visible,
        is_author=is_author,
    )
    media_items = hydrate_post_media(db, post, provider=media_provider)
    return {
        "id": post.id,
        "user_id": post.user_id,
        "author_name": author_profile.display_name if author_profile else "VITAL Member",
        "author_username": author_profile.username if author_profile else None,
        "is_coach": author_is_coach,
        "post_type": post.post_type,
        "caption": post.caption,
        "visibility": post.visibility,
        "community_id": post.community_id,
        "achievement_card": safe_card,
        "clip_metadata": post.clip_metadata,
        "macros_visible": post.macros_visible,
        "blur_preview": post.blur_preview,
        "is_sample": post.is_sample,
        "wellbeing_score": post.wellbeing_score,
        "media": media_items,
        "reactions_count": reactions_count,
        "comments_count": comments_count,
        "user_reaction": user_reaction,
        "is_saved": is_saved,
        "rank_score": rank_score,
        "created_at": format_utc_iso(post.created_at),
    }


def rank_and_diversify_posts(
    entries: list[tuple[Post, float, dict[str, Any]]], *, apply_diversity: bool
) -> list[dict[str, Any]]:
    """Order ranked entries, optionally applying diminishing returns for repeated creators."""
    if not apply_diversity:
        entries.sort(key=lambda item: (item[1], item[0].created_at), reverse=True)
        return [item[2] for item in entries]

    remaining = list(entries)
    author_counts: dict[str, int] = {}
    ordered: list[dict[str, Any]] = []
    while remaining:
        best_idx = 0
        best_score = -1e9
        for idx, (post, base_score, _) in enumerate(remaining):
            adjusted = base_score - (author_counts.get(post.user_id, 0) * 1.8)
            if adjusted > best_score:
                best_score = adjusted
                best_idx = idx
        chosen_post, _, serialized = remaining.pop(best_idx)
        author_counts[chosen_post.user_id] = author_counts.get(chosen_post.user_id, 0) + 1
        serialized["rank_score"] = round(best_score, 4)
        ordered.append(serialized)
    return ordered


def serialize_created_post(
    db: Session, post: Post, *, helpline_notice: str | None = None
) -> dict[str, Any]:
    """Serialize a newly created post with signed media and any self-harm support notice."""
    payload: dict[str, Any] = {
        "id": post.id,
        "post_type": post.post_type,
        "caption": post.caption,
        "visibility": post.visibility,
        "macros_visible": post.macros_visible,
        "blur_preview": post.blur_preview,
        "is_sample": post.is_sample,
        "is_hidden": post.is_hidden,
        "wellbeing_score": post.wellbeing_score,
        "achievement_card": post.achievement_card,
        "clip_metadata": post.clip_metadata,
        "media": hydrate_post_media(db, post),
        "created_at": format_utc_iso(post.created_at),
    }
    if post.is_hidden and helpline_notice:
        payload["safety_notice"] = {"helpline": helpline_notice, "tele_manas_number": "14416"}
    return payload


def attach_media_rows(
    db: Session, post_id: str, post_type: str, media_keys: list[dict[str, Any]] | None
) -> None:
    """Persist PostMedia rows linked to a newly created post."""
    for item in media_keys or []:
        key = str(item.get("storage_key") or "").strip()
        if not key:
            continue
        db.add(
            PostMedia(
                post_id=post_id,
                media_type=str(item.get("media_type") or ("video" if post_type == "clip" else "image")),
                storage_bucket=str(item.get("storage_bucket") or storage.social_bucket),
                storage_key=key,
                thumbnail_key=item.get("thumbnail_key"),
                caption_vtt_key=item.get("caption_vtt_key"),
                provider_asset_id=item.get("provider_asset_id"),
                duration_seconds=item.get("duration_seconds"),
                status=str(item.get("status") or "ready"),
            )
        )
