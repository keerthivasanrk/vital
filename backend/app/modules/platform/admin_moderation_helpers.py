"""Target preview masking, SLA deadline math, and target content restoration helpers for Admin Moderation."""

import re
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any, Final, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.identity.models import RefreshToken, User, UserProfile
from app.modules.social.models import Comment, InboxMessage, Post, Story

_EMAIL_RE: Final[re.Pattern[str]] = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE: Final[re.Pattern[str]] = re.compile(r"\+?\d[\d\s\-()]{6,}\d")


class ModerationTarget(StrEnum):
    """Supported moderation report and appeal target entity types."""

    POST = "post"
    CLIP = "clip"
    STORY = "story"
    COMMENT = "comment"
    MESSAGE = "message"
    USER = "user"


class ModerationAction(StrEnum):
    """Moderator resolution actions across posts, clips, stories, comments, messages, and users."""

    HIDE_CONTENT = "hide_content"
    WARN_USER = "warn_user"
    SUSPEND_USER = "suspend_user"
    ESCALATE_CSAM = "escalate_csam"
    DISMISS = "dismiss"


class AppealDecision(StrEnum):
    """Outcomes for moderator review of a user ModerationAppeal."""

    UPHELD = "upheld"
    OVERTURNED = "overturned"


def mask_preview_text(raw: str | None, max_len: int = 120) -> str:
    """Redact accidental email/phone PII from moderator previews and bound length."""
    if not raw:
        return ""
    masked = _PHONE_RE.sub("[redacted-phone]", _EMAIL_RE.sub("[redacted-email]", raw))
    return masked if len(masked) <= max_len else f"{masked[: max_len - 3]}..."


def compute_sla_metrics(
    due_at: datetime | None, created_at: datetime, resolved_at: datetime | None, status_val: str
) -> tuple[str | None, int, bool]:
    """Return (sla_due_at_iso, sla_remaining_minutes, sla_breached)."""
    due = ensure_utc(due_at) or ((ensure_utc(created_at) or utcnow()) + timedelta(days=15))
    now = utcnow()
    if status_val in {"open", "pending"}:
        rem = max(0, int((due - now).total_seconds() // 60))
        return format_utc_iso(due), rem, now > due
    res_utc = ensure_utc(resolved_at)
    return format_utc_iso(due), 0, bool(res_utc is not None and res_utc > due)


def build_target_preview(db: Session, target_type: str, target_id: str) -> dict[str, Any]:
    """Build a privacy-preserving, compact moderation preview for any of the 6 target types."""
    try:
        kind = ModerationTarget(target_type)
    except ValueError:
        return {"target_type": target_type, "exists": False}

    match kind:
        case ModerationTarget.POST | ModerationTarget.CLIP:
            post = db.get(Post, target_id)
            return (
                {"target_type": target_type, "exists": True, "author_user_id": post.user_id, "snippet": mask_preview_text(post.caption), "is_hidden": post.is_hidden, "visibility": post.visibility}
                if post else {"target_type": target_type, "exists": False}
            )
        case ModerationTarget.STORY:
            story = db.get(Story, target_id)
            exp = ensure_utc(story.expires_at) if story else None
            return (
                {"target_type": "story", "exists": True, "author_user_id": story.user_id, "snippet": mask_preview_text(story.title), "visibility": story.visibility, "expired": bool(exp is not None and exp < utcnow())}
                if story else {"target_type": "story", "exists": False}
            )
        case ModerationTarget.COMMENT:
            c = db.get(Comment, target_id)
            return (
                {"target_type": "comment", "exists": True, "author_user_id": c.user_id, "post_id": c.post_id, "snippet": mask_preview_text(c.content)}
                if c else {"target_type": "comment", "exists": False}
            )
        case ModerationTarget.MESSAGE:
            msg = db.get(InboxMessage, target_id)
            return (
                {"target_type": "message", "exists": True, "sender_user_id": msg.sender_user_id, "snippet": mask_preview_text(msg.content, max_len=60), "redacted_for_privacy": True}
                if msg else {"target_type": "message", "exists": False}
            )
        case ModerationTarget.USER:
            u = db.get(User, target_id)
            if not u:
                return {"target_type": "user", "exists": False}
            prof = db.scalar(select(UserProfile).where(UserProfile.user_id == u.id))
            return {"target_type": "user", "exists": True, "user_id": u.id, "display_name": prof.display_name if prof else "VITAL Member", "username": prof.username if prof else None, "is_active": u.is_active}
        case unreachable:
            assert_never(unreachable)


def suspend_target_user(db: Session, user_id: str) -> None:
    """Deactivate a non-admin user account and revoke active refresh tokens."""
    u = db.get(User, user_id)
    if u is None:
        return
    if u.role == "admin":
        raise VitalAppError(
            status_code=403,
            error_code="cannot_suspend_admin",
            title="Cannot Suspend Admin",
            detail="Admin accounts cannot be suspended via the moderation queue.",
        )
    u.is_active = False
    now = utcnow()
    for tok in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))).all():
        tok.revoked_at = now


def resolve_target_owner_and_hide(
    db: Session, *, target_type: str, target_id: str, hide_content: bool, require_post_present: bool = False
) -> str | None:
    """Resolve target owner user_id and optionally hide/remove the target content."""
    kind = ModerationTarget(target_type)
    match kind:
        case ModerationTarget.POST | ModerationTarget.CLIP:
            post = db.get(Post, target_id)
            if not post:
                if require_post_present:
                    raise VitalAppError(status_code=404, error_code="post_not_found", title="Post Not Found", detail="Reported post not found.")
                return None
            if hide_content:
                post.is_hidden = True
            return post.user_id
        case ModerationTarget.STORY:
            story = db.get(Story, target_id)
            if not story:
                return None
            if hide_content:
                payload = dict(story.card_payload or {})
                payload.setdefault("_prev_visibility", story.visibility)
                story.card_payload, story.visibility, story.expires_at = payload, "private", utcnow() - timedelta(seconds=1)
            return story.user_id
        case ModerationTarget.COMMENT:
            comment = db.get(Comment, target_id)
            if not comment:
                return None
            if hide_content:
                comment.content = "[Removed by moderation]"
            return comment.user_id
        case ModerationTarget.MESSAGE:
            msg = db.get(InboxMessage, target_id)
            if not msg:
                return None
            if hide_content:
                msg.content, msg.attachment = "[Removed by moderation]", {"moderated_hidden": True}
            return msg.sender_user_id
        case ModerationTarget.USER:
            u = db.get(User, target_id)
            if not u:
                return None
            if hide_content:
                suspend_target_user(db, u.id)
            return u.id
        case unreachable:
            assert_never(unreachable)


def restore_overturned_target(db: Session, *, target_type: str, target_id: str, appellant_user_id: str) -> None:
    """Restore content or account status when a moderation appeal is overturned."""
    try:
        kind = ModerationTarget(target_type)
    except ValueError:
        return
    match kind:
        case ModerationTarget.POST | ModerationTarget.CLIP:
            if (post := db.get(Post, target_id)) is not None:
                post.is_hidden = False
        case ModerationTarget.STORY:
            if (story := db.get(Story, target_id)) is not None:
                prev_vis = (story.card_payload or {}).get("_prev_visibility")
                story.visibility = prev_vis if isinstance(prev_vis, str) else "friends"
                if (ensure_utc(story.expires_at) or utcnow()) < utcnow():
                    story.expires_at = utcnow() + timedelta(hours=12)
        case ModerationTarget.USER:
            if (u := db.get(User, target_id)) is not None and u.deleted_at is None and u.role != "admin":
                u.is_active = True
        case ModerationTarget.COMMENT | ModerationTarget.MESSAGE:
            pass
        case unreachable:
            assert_never(unreachable)
    appellant = db.get(User, appellant_user_id)
    if appellant is not None and appellant.deleted_at is None and appellant.role != "admin" and not appellant.is_active:
        appellant.is_active = True


def build_moderation_notice(action: ModerationAction, target_type: str, report_id: str, note: str) -> tuple[str, str]:
    """Return calm, non-shaming user notification copy explaining action and appeal channel."""
    appeal_hint = f"If you think this was in error, you can submit an appeal in Pulse -> Moderation & Appeals (Report ID: {report_id})."
    match action:
        case ModerationAction.HIDE_CONTENT:
            return "Content visibility update", f"Your {target_type} was hidden after a community safety review ({note}). {appeal_hint}"
        case ModerationAction.WARN_USER:
            return "Community wellbeing reminder", f"A gentle safety reminder regarding your {target_type}: {note}. {appeal_hint}"
        case ModerationAction.SUSPEND_USER:
            return "Account access paused", f"Your account access has been paused following a safety review ({note}). {appeal_hint}"
        case ModerationAction.ESCALATE_CSAM:
            return "Urgent safety escalation notice", f"Content was removed and escalated under child safety policy ({note}). {appeal_hint}"
        case ModerationAction.DISMISS:
            return "", ""
        case unreachable:
            assert_never(unreachable)
