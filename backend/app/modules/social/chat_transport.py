"""Chat transport configuration and in-memory async WebSocket room manager for /ws/chat."""

from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

import anyio
import jwt
from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.identity.models import User


class ChatTransportProvider(Protocol):
    """Protocol returning client chat transport configuration."""

    def build_config(self, user: User) -> dict[str, Any]: ...


class InhouseWsChatProvider:
    """Default zero-lock-in WebSocket transport backed by FastAPI /ws/chat."""

    def build_config(self, user: User) -> dict[str, Any]:
        _ = user
        return {
            "provider": "inhouse_ws",
            "ws_path": "/ws/chat",
            "legacy_ws_path": "/ws/live",
            "stream_sdk_enabled": False,
            "stream_api_key": None,
            "stream_user_token": None,
        }


class StreamChatProvider:
    """Optional Stream Chat SDK adapter enabled behind chat_provider + stream_chat_sdk flag."""

    def __init__(self, settings: Settings) -> None:
        if not settings.stream_chat_api_key.strip() or not settings.stream_chat_api_secret.strip():
            raise VitalAppError(
                status_code=503,
                error_code="stream_chat_unconfigured",
                title="Stream Chat Unconfigured",
                detail="Stream Chat API key and secret are required when stream_chat_sdk is active.",
            )
        self._api_key = settings.stream_chat_api_key
        self._api_secret = settings.stream_chat_api_secret

    def build_config(self, user: User) -> dict[str, Any]:
        now = datetime.now(UTC)
        token = jwt.encode(
            {
                "user_id": user.id,
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(hours=12)).timestamp()),
            },
            self._api_secret,
            algorithm="HS256",
        )
        return {
            "provider": "stream_chat",
            "ws_path": "/ws/chat",
            "legacy_ws_path": "/ws/live",
            "stream_sdk_enabled": True,
            "stream_api_key": self._api_key,
            "stream_user_token": token,
        }


def get_chat_transport_config(
    db: Session, user: User, settings: Settings | None = None
) -> dict[str, Any]:
    """Resolve active chat transport config for the authenticated user."""
    cfg = settings or get_settings()
    if cfg.chat_provider in {"stream_chat", "stream"} and is_enabled(
        db, "stream_chat_sdk", default=False
    ):
        return StreamChatProvider(cfg).build_config(user)
    return InhouseWsChatProvider().build_config(user)


class ChatRoomManager:
    """In-memory async connection manager keyed by conversation_id and user_id."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = {}
        self._users: dict[str, set[WebSocket]] = {}
        self._lock = anyio.Lock()

    async def connect(
        self, websocket: WebSocket, *, user_id: str, conversation_ids: Sequence[str] = ()
    ) -> None:
        await websocket.accept()
        async with self._lock:
            self._users.setdefault(user_id, set()).add(websocket)
            for cid in conversation_ids:
                self._rooms.setdefault(cid, set()).add(websocket)

    async def subscribe(self, websocket: WebSocket, conversation_id: str) -> None:
        async with self._lock:
            self._rooms.setdefault(conversation_id, set()).add(websocket)

    async def disconnect(self, websocket: WebSocket, *, user_id: str) -> None:
        async with self._lock:
            user_sockets = self._users.get(user_id)
            if user_sockets is not None:
                user_sockets.discard(websocket)
                if not user_sockets:
                    self._users.pop(user_id, None)
            empty_rooms: list[str] = []
            for cid, sockets in self._rooms.items():
                sockets.discard(websocket)
                if not sockets:
                    empty_rooms.append(cid)
            for cid in empty_rooms:
                self._rooms.pop(cid, None)

    def has_listeners(
        self, conversation_id: str, participant_user_ids: Sequence[str] = ()
    ) -> bool:
        if self._rooms.get(conversation_id):
            return True
        return any(self._users.get(uid) for uid in participant_user_ids)

    async def _send_to_targets(
        self, targets: Sequence[WebSocket], payload: dict[str, Any]
    ) -> None:
        for ws in targets:
            try:
                await ws.send_json(payload)
            except (WebSocketDisconnect, RuntimeError):
                continue

    async def _collect_targets(
        self, conversation_id: str, participant_user_ids: Sequence[str] = ()
    ) -> list[WebSocket]:
        async with self._lock:
            seen: dict[int, WebSocket] = {}
            for ws in self._rooms.get(conversation_id, ()):
                seen[id(ws)] = ws
            for uid in participant_user_ids:
                for ws in self._users.get(uid, ()):
                    seen[id(ws)] = ws
            return list(seen.values())

    async def _broadcast_event(
        self, conversation_id: str, payload: dict[str, Any], participant_user_ids: Sequence[str] = ()
    ) -> None:
        targets = await self._collect_targets(conversation_id, participant_user_ids)
        await self._send_to_targets(targets, payload)

    async def broadcast_message(
        self, conversation_id: str, message_payload: dict[str, Any], *, participant_user_ids: Sequence[str] = ()
    ) -> None:
        await self._broadcast_event(
            conversation_id,
            {"type": "chat.message", "conversation_id": conversation_id, "message": message_payload},
            participant_user_ids,
        )

    async def broadcast_typing(
        self, conversation_id: str, *, user_id: str, is_typing: bool, participant_user_ids: Sequence[str] = ()
    ) -> None:
        await self._broadcast_event(
            conversation_id,
            {"type": "chat.typing", "conversation_id": conversation_id, "user_id": user_id, "is_typing": is_typing},
            participant_user_ids,
        )

    async def broadcast_reaction(
        self, conversation_id: str, *, message_id: str, user_id: str, reaction: str, participant_user_ids: Sequence[str] = ()
    ) -> None:
        await self._broadcast_event(
            conversation_id,
            {"type": "chat.reaction", "conversation_id": conversation_id, "message_id": message_id, "user_id": user_id, "reaction": reaction},
            participant_user_ids,
        )

    def _dispatch_sync(
        self, coro_fn: Callable[[], Any], conversation_id: str, participant_user_ids: Sequence[str] = ()
    ) -> None:
        if not self.has_listeners(conversation_id, participant_user_ids):
            return
        try:
            anyio.from_thread.run(coro_fn)
        except RuntimeError:
            return

    def dispatch_message_sync(
        self, conversation_id: str, message_payload: dict[str, Any], *, participant_user_ids: Sequence[str] = ()
    ) -> None:
        """Broadcast a newly persisted message from a sync endpoint when listeners exist."""
        self._dispatch_sync(
            lambda: self.broadcast_message(conversation_id, message_payload, participant_user_ids=participant_user_ids),
            conversation_id,
            participant_user_ids,
        )

    def dispatch_reaction_sync(
        self, conversation_id: str, *, message_id: str, user_id: str, reaction: str, participant_user_ids: Sequence[str] = ()
    ) -> None:
        """Broadcast a message reaction update from a sync endpoint when listeners exist."""
        self._dispatch_sync(
            lambda: self.broadcast_reaction(
                conversation_id, message_id=message_id, user_id=user_id, reaction=reaction, participant_user_ids=participant_user_ids
            ),
            conversation_id,
            participant_user_ids,
        )


chat_manager = ChatRoomManager()
