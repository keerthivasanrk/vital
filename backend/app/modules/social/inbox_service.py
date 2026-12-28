"""Consent-first Inbox service: conversations, Message Requests, link warnings, and messages."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.chat_transport import chat_manager
from app.modules.social.inbox_actions import (
    _normalize_participant_status,
    react_to_message,
    respond_to_conversation_request,
    toggle_mute_conversation,
)
from app.modules.social.models import Community, InboxConversation, InboxMessage, InboxParticipant
from app.modules.social.models_v2 import InboxMessageReaction
from app.modules.social.social_helpers import (
    _get_blocked_ids,
    _get_chaser_ids,
    _get_chasing_ids,
    _get_friend_ids,
    _is_coach_user,
    extract_suspicious_links,
)

__all__ = [
    "create_or_get_conversation",
    "list_conversations",
    "list_messages",
    "react_to_message",
    "respond_to_conversation_request",
    "send_message",
    "toggle_mute_conversation",
]


def _resolve_recipient_status(
    db: Session,
    recipient_id: str,
    *,
    friend_ids: set[str],
    chasing_ids: set[str],
    chaser_ids: set[str],
) -> str:
    policy = (
        db.scalar(select(UserSettings.allow_messages_from).where(UserSettings.user_id == recipient_id))
        or "chasers"
    )
    if policy == "none":
        raise VitalAppError(
            status_code=403,
            error_code="messaging_disabled",
            title="Messaging Disabled",
            detail="This user has disabled incoming direct messages.",
        )
    if policy == "everyone":
        return "accepted"
    if policy == "friends":
        return "accepted" if recipient_id in friend_ids else "pending"
    if policy == "chasers":
        is_connected = recipient_id in friend_ids or recipient_id in chasing_ids or recipient_id in chaser_ids
        return "accepted" if is_connected else "pending"
    return "pending"


def create_or_get_conversation(
    db: Session,
    user: User,
    *,
    participant_user_ids: list[str],
    title: str | None = None,
    community_id: str | None = None,
) -> dict[str, Any]:
    """Create or reuse a DM/group/Crew thread honoring blocks and allow_messages_from."""
    clean_ids = sorted({uid for uid in participant_user_ids if uid != user.id})
    if not clean_ids:
        raise VitalAppError(status_code=400, error_code="recipient_required", title="Recipient Required", detail="At least one recipient is required")
    if any(uid in _get_blocked_ids(db, user.id) for uid in clean_ids):
        raise VitalAppError(status_code=403, error_code="user_blocked", title="Forbidden", detail="Cannot message a blocked user")

    friend_ids = _get_friend_ids(db, user.id)
    chasing_ids = _get_chasing_ids(db, user.id)
    chaser_ids = _get_chaser_ids(db, user.id)
    recipient_statuses = {
        uid: _resolve_recipient_status(db, uid, friend_ids=friend_ids, chasing_ids=chasing_ids, chaser_ids=chaser_ids)
        for uid in clean_ids
    }

    resolved_title = title
    if community_id and not resolved_title:
        comm = db.get(Community, community_id)
        resolved_title = f"{comm.name} Crew Thread" if comm else "Crew Thread"
    is_group = len(clean_ids) > 1 or bool(resolved_title) or bool(community_id)

    if not is_group:
        other_id = clean_ids[0]
        my_convs = db.scalars(select(InboxParticipant.conversation_id).where(InboxParticipant.user_id == user.id)).all()
        for cid in my_convs:
            conv = db.get(InboxConversation, cid)
            if conv and not conv.is_group:
                parts = db.scalars(select(InboxParticipant).where(InboxParticipant.conversation_id == cid)).all()
                if {p.user_id for p in parts} == {user.id, other_id}:
                    my_part = next(p for p in parts if p.user_id == user.id)
                    other_part = next(p for p in parts if p.user_id == other_id)
                    my_status, _ = _normalize_participant_status(my_part.status)
                    other_status, _ = _normalize_participant_status(other_part.status)
                    return {"id": conv.id, "is_group": False, "title": conv.title, "participant_status": my_status, "recipient_status": other_status}

    conv = InboxConversation(title=resolved_title, is_group=is_group, created_by_user_id=user.id)
    db.add(conv)
    db.flush()
    db.add(InboxParticipant(conversation_id=conv.id, user_id=user.id, status="accepted"))
    for uid in clean_ids:
        db.add(InboxParticipant(conversation_id=conv.id, user_id=uid, status=recipient_statuses[uid]))
    db.commit()
    return {
        "id": conv.id,
        "is_group": conv.is_group,
        "title": conv.title,
        "participant_status": "accepted",
        "recipient_status": recipient_statuses[clean_ids[0]] if not is_group else "accepted",
    }


def list_conversations(db: Session, user: User) -> list[dict[str, Any]]:
    """List user's accepted and pending message-request conversations."""
    part_rows = db.scalars(select(InboxParticipant).where(InboxParticipant.user_id == user.id)).all()
    out: list[dict[str, Any]] = []
    for pr in part_rows:
        p_status, is_muted = _normalize_participant_status(pr.status)
        if p_status == "declined":
            continue
        conv = db.get(InboxConversation, pr.conversation_id)
        if not conv:
            continue
        other_parts = db.scalars(select(InboxParticipant).where(InboxParticipant.conversation_id == conv.id, InboxParticipant.user_id != user.id)).all()
        peer_names: list[str] = []
        has_coach = False
        for op in other_parts:
            prof = db.scalar(select(UserProfile).where(UserProfile.user_id == op.user_id))
            peer_names.append(prof.display_name if prof else "VITAL Athlete")
            if _is_coach_user(db, op.user_id):
                has_coach = True
        last_msg = db.scalar(select(InboxMessage).where(InboxMessage.conversation_id == conv.id).order_by(desc(InboxMessage.created_at)))
        links = extract_suspicious_links(last_msg.content, last_msg.attachment) if last_msg else []
        warning = "suspicious_link" if links else ("message_request" if p_status == "pending" else None)
        out.append({
            "id": conv.id,
            "title": conv.title or ", ".join(peer_names) or "Direct Message",
            "is_group": conv.is_group,
            "status": p_status,
            "participant_status": p_status,
            "is_muted": is_muted,
            "unread_hint": bool(last_msg and last_msg.sender_user_id != user.id),
            "has_coach_badge": has_coach,
            "last_message": last_msg.content if last_msg else None,
            "last_message_preview": (last_msg.content[:80] if last_msg and last_msg.content else (last_msg.message_type if last_msg else None)),
            "last_message_type": last_msg.message_type if last_msg else None,
            "warning": warning,
            "updated_at": last_msg.created_at if last_msg else conv.created_at,
        })
    out.sort(key=lambda c: c["updated_at"], reverse=True)
    return out


def list_messages(db: Session, user: User, conv_id: str) -> list[dict[str, Any]]:
    """List messages in a conversation with reactions and suspicious-link warning flags."""
    part = db.scalar(select(InboxParticipant).where(InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id))
    if not part or part.status == "declined":
        raise VitalAppError(status_code=403, error_code="not_participant", title="Forbidden", detail="Not a participant in this conversation")
    rows = db.scalars(select(InboxMessage).where(InboxMessage.conversation_id == conv_id).order_by(InboxMessage.created_at.asc())).all()
    out: list[dict[str, Any]] = []
    for m in rows:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == m.sender_user_id))
        links = extract_suspicious_links(m.content, m.attachment)
        reacts = db.scalars(select(InboxMessageReaction).where(InboxMessageReaction.message_id == m.id)).all()
        out.append({
            "id": m.id,
            "sender_user_id": m.sender_user_id,
            "sender_name": prof.display_name if prof else "VITAL Member",
            "sender_is_coach": _is_coach_user(db, m.sender_user_id),
            "message_type": m.message_type,
            "content": m.content,
            "attachment": m.attachment,
            "link_warning": bool(links),
            "suspicious_links": links,
            "reactions": [{"user_id": r.user_id, "reaction": r.reaction} for r in reacts],
            "created_at": m.created_at,
        })
    return out


def send_message(
    db: Session, user: User, conv_id: str, *, message_type: str = "text", content: str = "", attachment: dict[str, Any] | None = None
) -> dict[str, Any]:
    """Send an Inbox message, flag external links, and broadcast over /ws/chat if connected."""
    part = db.scalar(select(InboxParticipant).where(InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id))
    if not part or part.status == "declined":
        raise VitalAppError(status_code=403, error_code="not_participant", title="Forbidden", detail="Not a participant in this conversation")
    norm_status, _ = _normalize_participant_status(part.status)
    if norm_status == "pending":
        raise VitalAppError(status_code=403, error_code="request_pending_acceptance", title="Accept Request First", detail="Accept this message request before replying.")

    other_ids = [
        p.user_id for p in db.scalars(select(InboxParticipant).where(InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id != user.id)).all()
    ]
    if any(uid in _get_blocked_ids(db, user.id) for uid in other_ids):
        raise VitalAppError(status_code=403, error_code="user_blocked", title="Forbidden", detail="Cannot message a blocked user")

    links = extract_suspicious_links(content, attachment)
    stored_attachment = dict(attachment) if attachment is not None else None
    if links:
        stored_attachment = dict(stored_attachment or {})
        stored_attachment["link_warning"] = True
        stored_attachment["suspicious_links"] = links

    msg = InboxMessage(conversation_id=conv_id, sender_user_id=user.id, message_type=message_type, content=content, attachment=stored_attachment)
    db.add(msg)
    conv = db.get(InboxConversation, conv_id)
    if conv:
        conv.updated_at = utcnow()
    db.commit()
    db.refresh(msg)
    payload = {
        "id": msg.id,
        "conversation_id": conv_id,
        "sender_user_id": user.id,
        "message_type": msg.message_type,
        "content": msg.content,
        "attachment": msg.attachment,
        "link_warning": bool(links),
        "suspicious_links": links,
        "created_at": msg.created_at,
    }
    chat_manager.dispatch_message_sync(conv_id, {**payload, "created_at": msg.created_at.isoformat()}, participant_user_ids=other_ids)
    return payload
