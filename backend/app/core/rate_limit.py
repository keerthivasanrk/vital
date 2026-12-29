"""Sliding-window rate limiter with Redis ZSET support and thread-safe in-memory fallback."""

import importlib
import math
import secrets
import sys
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.encryption import mask_ip_prefix
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled


@dataclass(frozen=True, slots=True)
class RateLimitDecision:
    """Outcome of a sliding-window rate-limit evaluation."""

    allowed: bool
    remaining: int
    retry_after_seconds: int
    backend: str


class RedisPipelineProtocol(Protocol):
    def zremrangebyscore(self, name: str, min: float | str, max: float | str) -> Any: ...
    def zcard(self, name: str) -> Any: ...
    def zrange(self, name: str, start: int, end: int, *, withscores: bool = False) -> Any: ...
    def zadd(self, name: str, mapping: dict[str, float]) -> Any: ...
    def expire(self, name: str, time: int) -> Any: ...
    def execute(self) -> list[Any]: ...


class RedisZsetClientProtocol(Protocol):
    def pipeline(self) -> RedisPipelineProtocol: ...


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window limiter using Redis ZSET in non-test runs or in-memory deque."""

    def __init__(self, *, clock: Callable[[], float] = time.time, redis_client: RedisZsetClientProtocol | None = None) -> None:
        self._clock, self._explicit_redis = clock, redis_client
        self._redis_client: RedisZsetClientProtocol | None = redis_client
        self._redis_retry_after, self._lock = 0.0, threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def _resolve_redis(self, now: float) -> RedisZsetClientProtocol | None:
        if self._explicit_redis is not None:
            return self._explicit_redis
        settings = get_settings()
        if "pytest" in sys.modules or settings.environment.strip().lower() in {"test", "testing"} or not settings.redis_url.strip() or now < self._redis_retry_after:
            return None
        if self._redis_client is not None:
            return self._redis_client
        try:
            self._redis_client = importlib.import_module("redis").Redis.from_url(settings.redis_url, socket_connect_timeout=0.2, socket_timeout=0.2)
            return self._redis_client
        except (ImportError, OSError, ValueError):
            self._redis_retry_after = now + 60.0
            return None

    def _check_redis(self, client: RedisZsetClientProtocol, key: str, limit: int, window_seconds: int, now: float) -> RateLimitDecision:
        rkey, pipe = f"vital:rl:{key}", client.pipeline()
        pipe.zremrangebyscore(rkey, "-inf", now - window_seconds)
        pipe.zcard(rkey)
        pipe.zrange(rkey, 0, 0, withscores=True)
        _, raw_count, oldest = pipe.execute()
        count = int(raw_count)
        if count >= limit:
            oldest_ts = float(oldest[0][1]) if oldest else now
            return RateLimitDecision(False, 0, max(1, math.ceil((oldest_ts + window_seconds) - now)), "redis")
        wp = client.pipeline()
        wp.zadd(rkey, {f"{now}:{secrets.token_hex(4)}": now})
        wp.expire(rkey, window_seconds)
        wp.execute()
        return RateLimitDecision(True, max(0, limit - count - 1), 0, "redis")

    def _check_memory(self, key: str, limit: int, window_seconds: int, now: float) -> RateLimitDecision:
        cutoff = now - window_seconds
        with self._lock:
            q = self._buckets.setdefault(key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                return RateLimitDecision(False, 0, max(1, math.ceil((q[0] + window_seconds) - now)), "memory")
            q.append(now)
            return RateLimitDecision(True, max(0, limit - len(q)), 0, "memory")

    def check(self, key: str, limit: int, window_seconds: int = 60) -> RateLimitDecision:
        now = self._clock()
        client = self._resolve_redis(now)
        if client is not None:
            try:
                return self._check_redis(client, key, limit, window_seconds, now)
            except (OSError, TimeoutError, ValueError, RuntimeError):
                self._redis_client, self._redis_retry_after = None, now + 60.0
        return self._check_memory(key, limit, window_seconds, now)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
            self._redis_retry_after = 0.0


_limiter = SlidingWindowRateLimiter()


def reset_rate_limiter() -> None:
    """Clear in-memory rate-limit windows (intended for tests)."""
    _limiter.reset()


def client_rate_identifier(request: Request | None) -> str:
    """Return a coarse non-PII client key derived from the request address."""
    if request is None or request.client is None or not request.client.host:
        return "anonymous"
    return mask_ip_prefix(request.client.host) or request.client.host


def enforce_rate_limit(scope: str, limit_per_minute: int | None = None, identifier: str = "global", *, db: Session | None = None) -> RateLimitDecision:
    """Enforce sliding-window limit and raise RFC 7807 429 + Retry-After when exceeded."""
    settings = get_settings()
    if not settings.rate_limit_enabled or (db is not None and not is_enabled(db, "security_rate_limits", default=True)):
        return RateLimitDecision(True, 0, 0, "disabled")
    limit = limit_per_minute if limit_per_minute is not None else settings.rate_limit_auth_per_minute
    decision = _limiter.check(f"{scope}:{identifier}", limit=max(1, limit), window_seconds=60)
    if not decision.allowed:
        raise VitalAppError(
            status_code=429, error_code="rate_limit_exceeded", title="Rate Limit Exceeded",
            detail=f"Too many requests for {scope}. Retry after {decision.retry_after_seconds}s.", headers={"Retry-After": str(decision.retry_after_seconds)},
        )
    return decision
