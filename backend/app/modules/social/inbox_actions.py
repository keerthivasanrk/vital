"""Inbox message request responses, conversation mute toggles, and message reactions."""

from typing import Any, Literal, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.identity.models import User
from app.modules.social.chat_transport import chat_manager
from app.modules.social.graph_service import block_user
from app.modules.social.models import InboxMessage, InboxParticipant
from app.modules.social.models_v2 import InboxMessageReaction


def _normalize_participant_status(raw_status: str) -> tuple[str, bool]:
    """Split stored InboxParticipant status into base status and mute flag."""
    if raw_status in {"accepted_muted", "muted"}:
        return "accepted", True
    if raw_status == "pending_muted":
        return "pending", True
    return raw_status, False


def respond_to_conversation_request(
    db: Session, user: User, conv_id: str, action: Literal["accept", "decline", "block"]
) -> dict[str, Any]:
    """Accept, decline, or block a pending Inbox message request."""
    part = db.scalar(
        select(InboxParticipant).where(
            InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id
        )
    )
    if not part:
        raise VitalAppError(
            status_code=404,
            error_code="conversation_not_found",
            title="Not Found",
            detail="Conversation not found",
        )
    match action:
        case "accept":
            part.status = "accepted"
        case "decline":
            part.status = "declined"
        case "block":
            part.status = "declined"
            others = db.scalars(
                select(InboxParticipant).where(
                    InboxParticipant.conversation_id == conv_id,
                    InboxParticipant.user_id != user.id,
                )
            ).all()
            for op in others:
                block_user(db, user, op.user_id)
        case unreachable:
            assert_never(unreachable)
    db.commit()
    norm, is_muted = _normalize_participant_status(part.status)
    return {"conversation_id": conv_id, "participant_status": norm, "is_muted": is_muted}


def toggle_mute_conversation(
    db: Session, user: User, conv_id: str, *, muted: bool | None = None
) -> dict[str, Any]:
    """Mute or unmute notifications on a conversation without blocking the sender."""
    part = db.scalar(
        select(InboxParticipant).where(
            InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id
        )
    )
    if not part:
        raise VitalAppError(
            status_code=404,
            error_code="conversation_not_found",
            title="Not Found",
            detail="Conversation not found",
        )
    base_status, currently_muted = _normalize_participant_status(part.status)
    if base_status == "declined":
        raise VitalAppError(
            status_code=400,
            error_code="conversation_declined",
            title="Conversation Declined",
            detail="Cannot mute a declined request",
        )
    target_muted = (not currently_muted) if muted is None else muted
    part.status = f"{base_status}_muted" if target_muted else base_status
    db.commit()
    return {"conversation_id": conv_id, "is_muted": target_muted, "participant_status": base_status}


def react_to_message(db: Session, user: User, message_id: str, reaction: str) -> dict[str, Any]:
    """Upsert a supportive reaction on an Inbox message and dispatch over /ws/chat."""
    msg = db.get(InboxMessage, message_id)
    if not msg:
        raise VitalAppError(
            status_code=404, error_code="message_not_found", title="Message Not Found", detail="Message not found"
        )
    part = db.scalar(
        select(InboxParticipant).where(
            InboxParticipant.conversation_id == msg.conversation_id, InboxParticipant.user_id == user.id
        )
    )
    if not part or part.status == "declined":
        raise VitalAppError(
            status_code=403, error_code="not_participant", title="Forbidden", detail="Not a participant in this conversation"
        )
    existing = db.scalar(
        select(InboxMessageReaction).where(
            InboxMessageReaction.message_id == message_id, InboxMessageReaction.user_id == user.id
        )
    )
    if existing:
        existing.reaction = reaction
    else:
        db.add(InboxMessageReaction(message_id=message_id, user_id=user.id, reaction=reaction))
    db.commit()
    other_ids = [
        p.user_id
        for p in db.scalars(
            select(InboxParticipant).where(
                InboxParticipant.conversation_id == msg.conversation_id,
                InboxParticipant.user_id != user.id,
            )
        ).all()
    ]
    chat_manager.dispatch_reaction_sync(
        msg.conversation_id,
        message_id=message_id,
        user_id=user.id,
        reaction=reaction,
        participant_user_ids=other_ids,
    )
    return {
        "message_id": message_id,
        "conversation_id": msg.conversation_id,
        "user_id": user.id,
        "reaction": reaction,
    }
