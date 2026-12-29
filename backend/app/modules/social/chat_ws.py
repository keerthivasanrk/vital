"""Authenticated /ws/chat WebSocket connection handler using ChatRoomManager."""

from collections.abc import Callable, Generator

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import authenticate_access_token
from app.modules.social.chat_transport import chat_manager
from app.modules.social.models import InboxParticipant


def _extract_token(websocket: WebSocket, query_token: str | None) -> str | None:
    if get_settings().allow_ws_query_token and query_token and query_token.strip():
        return query_token.strip()
    auth = websocket.headers.get("authorization")
    if auth:
        parts = auth.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    return None


async def handle_chat_websocket(
    websocket: WebSocket, token: str | None, db: Session
) -> None:
    """Authenticate /ws/chat socket, subscribe to user conversations, and relay live frames."""
    raw_token = _extract_token(websocket, token)
    user = authenticate_access_token(db, raw_token) if raw_token else None
    if user is None:
        db.close()
        await websocket.close(code=1008, reason="Authentication required")
        return

    conv_ids = list(
        db.scalars(
            select(InboxParticipant.conversation_id).where(
                InboxParticipant.user_id == user.id,
                InboxParticipant.status != "declined",
            )
        ).all()
    )
    user_id = user.id
    db.close()

    await chat_manager.connect(websocket, user_id=user_id, conversation_ids=conv_ids)
    await websocket.send_json(
        {"type": "chat.connected", "user_id": user_id, "conversation_ids": conv_ids}
    )
    db_provider: Callable[[], Generator[Session, None, None]] = (
        websocket.app.dependency_overrides.get(get_db, get_db)
    )
    try:
        while True:
            frame = await websocket.receive_json()
            if not isinstance(frame, dict):
                continue
            event_type = str(frame.get("type", "")).lower()
            conv_id = str(frame.get("conversation_id") or "")
            if event_type == "ping":
                await websocket.send_json({"type": "pong", "user_id": user_id})
            elif event_type == "subscribe" and conv_id:
                gen = db_provider()
                try:
                    sess = next(gen)
                    is_member = bool(
                        sess.scalar(
                            select(InboxParticipant.id).where(
                                InboxParticipant.conversation_id == conv_id,
                                InboxParticipant.user_id == user_id,
                                InboxParticipant.status != "declined",
                            )
                        )
                    )
                finally:
                    gen.close()
                if is_member:
                    await chat_manager.subscribe(websocket, conv_id)
                    await websocket.send_json(
                        {"type": "chat.subscribed", "conversation_id": conv_id}
                    )
            elif event_type == "typing" and conv_id:
                await chat_manager.broadcast_typing(
                    conv_id, user_id=user_id, is_typing=bool(frame.get("is_typing", True))
                )
    except WebSocketDisconnect:
        await chat_manager.disconnect(websocket, user_id=user_id)
