"""Pluggable push notification provider abstraction (LocalLog, Expo Push, OneSignal)."""

from __future__ import annotations

import logging
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, Final, Literal, Protocol, assert_never

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger("vital.push")

EXPO_PUSH_SEND_URL: Final[str] = "https://exp.host/--/api/v2/push/send"
ONESIGNAL_NOTIFICATIONS_URL: Final[str] = "https://api.onesignal.com/notifications"


class PushProviderMode(StrEnum):
    """Supported push delivery providers configured via VITAL_PUSH_PROVIDER."""

    LOCAL_LOG = "local_log"
    EXPO_PUSH = "expo_push"
    ONESIGNAL = "onesignal"


@dataclass(frozen=True, slots=True)
class PushDispatchResult:
    """Result of dispatching a push notification batch through a provider."""

    provider: str
    status: Literal["sent", "skipped", "failed"]
    accepted_count: int
    failed_count: int
    detail: str | None = None


class PushDeliveryProvider(Protocol):
    """Protocol implemented by all push notification delivery backends."""

    def send(
        self,
        *,
        tokens: Sequence[str],
        title: str,
        body: str,
        deep_link: str | None,
        data: Mapping[str, Any] | None = None,
    ) -> PushDispatchResult:
        """Deliver a push notification payload to registered device push tokens."""
        ...


class LocalLogPushProvider:
    """Zero-network default push provider logging notifications locally."""

    def send(
        self,
        *,
        tokens: Sequence[str],
        title: str,
        body: str,
        deep_link: str | None,
        data: Mapping[str, Any] | None = None,
    ) -> PushDispatchResult:
        """Record outbound push attempt in application logs without external calls."""
        clean_tokens = [t.strip() for t in tokens if t and t.strip()]
        if not clean_tokens:
            return PushDispatchResult(
                provider="local_log", status="skipped", accepted_count=0, failed_count=0, detail="no_tokens"
            )
        logger.info(
            "local_log push dispatched tokens=%d title=%s deep_link=%s",
            len(clean_tokens),
            title,
            deep_link,
        )
        _ = (body, data)
        return PushDispatchResult(
            provider="local_log", status="sent", accepted_count=len(clean_tokens), failed_count=0
        )


class ExpoPushProvider:
    """Expo Push API HTTP adapter targeting https://exp.host/--/api/v2/push/send."""

    def __init__(self, *, access_token: str = "") -> None:
        self._access_token = access_token.strip()

    def send(
        self,
        *,
        tokens: Sequence[str],
        title: str,
        body: str,
        deep_link: str | None,
        data: Mapping[str, Any] | None = None,
    ) -> PushDispatchResult:
        """Send push payloads to Expo Push Service."""
        clean_tokens = [t.strip() for t in tokens if t and t.strip()]
        if not clean_tokens:
            return PushDispatchResult(
                provider="expo_push", status="skipped", accepted_count=0, failed_count=0, detail="no_tokens"
            )
        headers: dict[str, str] = {"Accept": "application/json", "Content-Type": "application/json"}
        if self._access_token:
            headers["Authorization"] = f"Bearer {self._access_token}"
        payload_data = {"deep_link": deep_link, **dict(data or {})}
        messages = [
            {"to": token, "title": title, "body": body, "data": payload_data, "sound": "default"}
            for token in clean_tokens
        ]
        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.post(EXPO_PUSH_SEND_URL, headers=headers, json=messages)
                resp.raise_for_status()
        except httpx.HTTPError as exc:
            logger.warning("Expo push dispatch failed: %s", exc)
            return PushDispatchResult(
                provider="expo_push",
                status="failed",
                accepted_count=0,
                failed_count=len(clean_tokens),
                detail=str(exc),
            )
        return PushDispatchResult(
            provider="expo_push", status="sent", accepted_count=len(clean_tokens), failed_count=0
        )


class OneSignalPushProvider:
    """OneSignal push provider stub gated on app_id and api_key configuration."""

    def __init__(self, *, app_id: str, api_key: str) -> None:
        self._app_id = app_id.strip()
        self._api_key = api_key.strip()

    def send(
        self,
        *,
        tokens: Sequence[str],
        title: str,
        body: str,
        deep_link: str | None,
        data: Mapping[str, Any] | None = None,
    ) -> PushDispatchResult:
        """Send push payloads via OneSignal REST API when configured."""
        clean_tokens = [t.strip() for t in tokens if t and t.strip()]
        if not clean_tokens:
            return PushDispatchResult(
                provider="onesignal", status="skipped", accepted_count=0, failed_count=0, detail="no_tokens"
            )
        if not self._app_id or not self._api_key:
            return PushDispatchResult(
                provider="onesignal",
                status="skipped",
                accepted_count=0,
                failed_count=0,
                detail="onesignal_unconfigured",
            )
        headers = {
            "Authorization": f"Key {self._api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "app_id": self._app_id,
            "include_subscription_ids": clean_tokens,
            "headings": {"en": title},
            "contents": {"en": body},
            "data": {"deep_link": deep_link, **dict(data or {})},
        }
        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.post(ONESIGNAL_NOTIFICATIONS_URL, headers=headers, json=payload)
                resp.raise_for_status()
        except httpx.HTTPError as exc:
            logger.warning("OneSignal push dispatch failed: %s", exc)
            return PushDispatchResult(
                provider="onesignal",
                status="failed",
                accepted_count=0,
                failed_count=len(clean_tokens),
                detail=str(exc),
            )
        return PushDispatchResult(
            provider="onesignal", status="sent", accepted_count=len(clean_tokens), failed_count=0
        )


def get_push_provider(settings: Settings | None = None) -> PushDeliveryProvider:
    """Resolve the active push provider from settings."""
    cfg = settings or get_settings()
    mode = PushProviderMode(cfg.push_provider)
    match mode:
        case PushProviderMode.LOCAL_LOG:
            return LocalLogPushProvider()
        case PushProviderMode.EXPO_PUSH:
            return ExpoPushProvider(access_token=cfg.expo_push_access_token)
        case PushProviderMode.ONESIGNAL:
            return OneSignalPushProvider(app_id=cfg.onesignal_app_id, api_key=cfg.onesignal_api_key)
        case unreachable:
            assert_never(unreachable)
