"""ASGI security headers middleware enforcing baseline HTTP hardening and no-store auth caching."""

from typing import Final

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import get_settings

_BASE_SECURITY_HEADERS: Final[tuple[tuple[bytes, bytes], ...]] = (
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"strict-origin-when-cross-origin"),
    (b"permissions-policy", b"camera=(self), microphone=(self), geolocation=(self)"),
)
_HSTS_HEADER: Final[tuple[bytes, bytes]] = (
    b"strict-transport-security",
    b"max-age=31536000; includeSubDomains",
)
_NO_STORE_SUFFIXES: Final[tuple[str, ...]] = ("/auth", "/users/me/2fa", "/privacy")


def _is_sensitive_no_store_path(path: str, api_prefix: str) -> bool:
    base = api_prefix.rstrip("/")
    for suffix in _NO_STORE_SUFFIXES:
        prefix = f"{base}{suffix}"
        if path == prefix or path.startswith(f"{prefix}/"):
            return True
    return False


class SecurityHeadersMiddleware:
    """ASGI middleware injecting HTTP security headers, no-store caching, and prod HSTS."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        settings = get_settings()
        path = str(scope.get("path", ""))
        is_sensitive = _is_sensitive_no_store_path(path, settings.api_v1_prefix)
        is_prod = settings.environment.strip().lower() == "production"

        async def send_with_security_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                present = {name.lower() for name, _ in headers}
                for name, value in _BASE_SECURITY_HEADERS:
                    if name not in present:
                        headers.append((name, value))
                        present.add(name)
                if is_sensitive and b"cache-control" not in present:
                    headers.append((b"cache-control", b"no-store"))
                    present.add(b"cache-control")
                if is_prod and _HSTS_HEADER[0] not in present:
                    headers.append(_HSTS_HEADER)
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_security_headers)
