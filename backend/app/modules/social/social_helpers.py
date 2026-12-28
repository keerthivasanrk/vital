"""Shared social graph lookups, visibility checks, coach badges, and link safety helpers."""

import re
from typing import Any, Final
from urllib.parse import urlparse

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.modules.identity.models import User, UserSettings
from app.modules.social.models import Follow, Friendship, Post, UserBlock
from app.modules.social.models_v2 import UserMute

_TRUSTED_HOSTS: Final[frozenset[str]] = frozenset({"vital.in", "vital.health", "vital.example"})
_SHORTENER_HOSTS: Final[frozenset[str]] = frozenset(
    {
        "bit.ly",
        "tinyurl.com",
        "t.co",
        "goo.gl",
        "rb.gy",
        "is.gd",
        "shorturl.at",
        "cutt.ly",
        "ow.ly",
        "tiny.cc",
    }
)
_SUSPICIOUS_HOSTS: Final[frozenset[str]] = frozenset({"t.me", "telegram.me", "wa.me"})
_SUSPICIOUS_TLDS: Final[tuple[str, ...]] = (".xyz", ".top", ".click", ".tk", ".zip", ".ru")
_URL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b((?:https?://|www\.)[^\s<>\"'()]+|\b(?:bit\.ly|tinyurl\.com|t\.co|t\.me|wa\.me)/[^\s<>\"'()]+)"
)
_IPV4_RE: Final[re.Pattern[str]] = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
_COACH_ROLES: Final[frozenset[str]] = frozenset({"coach", "verified_coach"})


def _get_friend_ids(db: Session, user_id: str) -> set[str]:
    """Return IDs of users with an accepted mutual friendship."""
    rows = db.scalars(
        select(Friendship).where(
            Friendship.status == "accepted",
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
    ).all()
    return {r.addressee_id if r.requester_id == user_id else r.requester_id for r in rows}


def _get_chasing_ids(db: Session, user_id: str) -> set[str]:
    """Return IDs of users that `user_id` is actively chasing (accepted follows only)."""
    return set(
        db.scalars(
            select(Follow.followee_id).where(
                Follow.follower_id == user_id, Follow.status == "accepted"
            )
        ).all()
    )


def _get_chaser_ids(db: Session, user_id: str) -> set[str]:
    """Return IDs of accepted chasers following `user_id`."""
    return set(
        db.scalars(
            select(Follow.follower_id).where(
                Follow.followee_id == user_id, Follow.status == "accepted"
            )
        ).all()
    )


def _get_blocked_ids(db: Session, user_id: str) -> set[str]:
    """Return IDs of users with a bidirectional block involving `user_id`."""
    rows = db.scalars(
        select(UserBlock).where(
            or_(UserBlock.blocker_user_id == user_id, UserBlock.blocked_user_id == user_id)
        )
    ).all()
    return {r.blocked_user_id if r.blocker_user_id == user_id else r.blocker_user_id for r in rows}


def _get_muted_ids(db: Session, user_id: str) -> set[str]:
    """Return IDs of users silently muted by `user_id`."""
    return set(
        db.scalars(select(UserMute.muted_user_id).where(UserMute.muter_user_id == user_id)).all()
    )


def _is_coach_user(db: Session, user_id: str) -> bool:
    """Return True if the user holds an active verified coach role."""
    role = db.scalar(select(User.role).where(User.id == user_id, User.is_active.is_(True)))
    return role in _COACH_ROLES


def _resolve_default_visibility(
    db: Session, user_id: str, post_type: str, requested_visibility: str | None
) -> str:
    """Resolve post visibility honoring sensitive defaults and UserSettings."""
    cleaned = (requested_visibility or "").strip().lower()
    if cleaned in {"public", "friends", "private"}:
        return cleaned
    if post_type in {"progress_photo", "transformation"}:
        return "private"
    default_vis = db.scalar(
        select(UserSettings.default_post_visibility).where(UserSettings.user_id == user_id)
    )
    if default_vis in {"public", "friends", "private"}:
        return default_vis
    return "friends"


def _can_view_post(
    post: Post,
    viewer_id: str,
    *,
    friend_ids: set[str],
    chasing_ids: set[str],
    blocked_ids: set[str],
    muted_ids: set[str],
    private_author_ids: set[str] | None = None,
) -> bool:
    """Determine whether `viewer_id` may view `post` under block, mute, and privacy rules."""
    if post.is_hidden or post.user_id in blocked_ids or post.user_id in muted_ids:
        return False
    if post.user_id == viewer_id:
        return True
    if post.visibility == "private":
        return False
    is_private_author = bool(private_author_ids and post.user_id in private_author_ids)
    is_connected = post.user_id in friend_ids or post.user_id in chasing_ids
    if is_private_author and not is_connected:
        return False
    if post.visibility == "public":
        return True
    if post.visibility == "friends":
        return is_connected
    return False


def _is_trusted_host(host: str) -> bool:
    return any(host == t or host.endswith(f".{t}") for t in _TRUSTED_HOSTS)


def _classify_link_reason(raw_url: str) -> tuple[str, str] | None:
    candidate = raw_url.rstrip(".,!?;:")
    if candidate.lower().startswith("vital://"):
        return None
    normalized = candidate if "://" in candidate else f"https://{candidate}"
    parsed = urlparse(normalized)
    host = (parsed.hostname or "").lower()
    if not host or _is_trusted_host(host):
        return None
    if parsed.username or parsed.password or "@" in candidate:
        return host, "obfuscated_url"
    if host in _SHORTENER_HOSTS:
        return host, "url_shortener"
    if host in _SUSPICIOUS_HOSTS or _IPV4_RE.match(host) or host.endswith(_SUSPICIOUS_TLDS):
        return host, "suspicious_domain"
    return host, "external_unverified_url"


def _collect_attachment_strings(value: Any) -> list[str]:
    found: list[str] = []
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        for item in value.values():
            found.extend(_collect_attachment_strings(item))
        return found
    if isinstance(value, (list, tuple)):
        for item in value:
            found.extend(_collect_attachment_strings(item))
    return found


def extract_suspicious_links(
    text: str, attachment: dict[str, Any] | None = None
) -> list[dict[str, str]]:
    """Extract untrusted external URLs, shorteners, and suspicious domains from message payloads."""
    haystacks = [text]
    if attachment is not None:
        haystacks.extend(_collect_attachment_strings(attachment))
    results: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    for chunk in haystacks:
        for match in _URL_RE.finditer(chunk):
            raw_url = match.group(1).rstrip(".,!?;:")
            if raw_url in seen_urls:
                continue
            classified = _classify_link_reason(raw_url)
            if classified is None:
                continue
            host, reason = classified
            seen_urls.add(raw_url)
            results.append({"url": raw_url, "domain": host, "reason": reason})
    return results
