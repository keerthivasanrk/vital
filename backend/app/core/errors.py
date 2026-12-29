"""Domain errors, RFC 7807 problem+json responses, and Request-ID middleware."""

import logging
import uuid
from collections.abc import Mapping
from contextvars import ContextVar
from typing import NotRequired, TypedDict

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("vital.errors")

_request_id_ctx: ContextVar[str | None] = ContextVar("vital_request_id", default=None)

PROBLEM_MEDIA_TYPE = "application/problem+json"
PROBLEM_TYPE_BASE = "https://vital.health/errors"


class ProblemFieldError(TypedDict):
    """Structured validation issue included in RFC 7807 validation responses."""

    field: str
    message: str
    code: str


class ProblemDetails(TypedDict):
    """RFC 7807 problem+json response payload."""

    type: str
    title: str
    status: int
    detail: str
    instance: str
    request_id: str
    errors: NotRequired[list[ProblemFieldError]]


class VitalAppError(Exception):
    """Typed base error rendered as RFC 7807 problem+json at the HTTP boundary."""

    def __init__(
        self,
        *,
        status_code: int,
        error_code: str,
        title: str,
        detail: str,
        errors: list[ProblemFieldError] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        self.status_code = status_code
        self.error_code = error_code
        self.title = title
        self.detail = detail
        self.errors = errors
        self.headers = dict(headers) if headers else None
        super().__init__(detail)


def get_request_id(request: Request | None = None) -> str:
    """Return active request correlation ID from state, header, contextvar, or fresh UUID."""
    if request is not None:
        state_id = getattr(request.state, "request_id", None)
        if isinstance(state_id, str) and state_id:
            return state_id
        header_id = request.headers.get("x-request-id")
        if header_id:
            return header_id.strip()[:128]
    ctx_id = _request_id_ctx.get()
    return ctx_id or str(uuid.uuid4())


def build_problem_response(
    *,
    request: Request,
    status_code: int,
    error_code: str,
    title: str,
    detail: str,
    errors: list[ProblemFieldError] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    """Build an RFC 7807 application/problem+json response."""
    request_id = get_request_id(request)
    body: ProblemDetails = {
        "type": f"{PROBLEM_TYPE_BASE}/{error_code}",
        "title": title,
        "status": status_code,
        "detail": detail,
        "instance": str(request.url.path),
        "request_id": request_id,
    }
    if errors:
        body["errors"] = errors
    merged_headers = {**dict(headers)} if headers else {}
    merged_headers["X-Request-Id"] = request_id
    return JSONResponse(
        status_code=status_code,
        content=body,
        media_type=PROBLEM_MEDIA_TYPE,
        headers=merged_headers,
    )


class RequestIDMiddleware:
    """ASGI middleware assigning and echoing X-Request-Id on every HTTP request."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming_id: str | None = None
        for name, value in scope.get("headers", []):
            if name.lower() == b"x-request-id":
                decoded = value.decode("latin-1").strip()
                if decoded:
                    incoming_id = decoded[:128]
                break

        request_id = incoming_id or str(uuid.uuid4())
        state = scope.setdefault("state", {})
        if isinstance(state, dict):
            state["request_id"] = request_id

        token = _request_id_ctx.set(request_id)

        async def send_with_request_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                has_header = any(k.lower() == b"x-request-id" for k, _ in headers)
                if not has_header:
                    headers.append((b"x-request-id", request_id.encode("latin-1")))
                message["headers"] = headers
            await send(message)

        try:
            await self.app(scope, receive, send_with_request_id)
        finally:
            _request_id_ctx.reset(token)


def _http_status_title(status_code: int) -> str:
    titles: dict[int, str] = {
        400: "Bad Request",
        401: "Unauthorized",
        403: "Forbidden",
        404: "Not Found",
        409: "Conflict",
        422: "Validation Failed",
        429: "Too Many Requests",
    }
    return titles.get(status_code, "HTTP Error")


def register_exception_handlers(app: FastAPI) -> None:
    """Register RFC 7807 exception handlers for domain, HTTP, validation, and 500 errors."""

    @app.exception_handler(VitalAppError)
    async def handle_vital_error(request: Request, exc: VitalAppError) -> JSONResponse:
        return build_problem_response(
            request=request,
            status_code=exc.status_code,
            error_code=exc.error_code,
            title=exc.title,
            detail=exc.detail,
            errors=exc.errors,
            headers=exc.headers,
        )

    @app.exception_handler(HTTPException)
    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
        return build_problem_response(
            request=request,
            status_code=exc.status_code,
            error_code=f"http_{exc.status_code}",
            title=_http_status_title(exc.status_code),
            detail=detail,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        issues: list[ProblemFieldError] = []
        for err in exc.errors():
            loc = ".".join(str(part) for part in err.get("loc", ()))
            issues.append(
                ProblemFieldError(
                    field=loc or "body",
                    message=str(err.get("msg", "Invalid value")),
                    code=str(err.get("type", "validation_error")),
                )
            )
        detail = issues[0]["message"] if issues else "Request validation failed"
        return build_problem_response(
            request=request,
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="validation_error",
            title="Validation Failed",
            detail=detail,
            errors=issues,
        )

    @app.exception_handler(Exception)
    async def handle_unhandled_exception(request: Request, exc: Exception) -> JSONResponse:
        request_id = get_request_id(request)
        logger.exception("Unhandled error request_id=%s path=%s", request_id, request.url.path)
        return build_problem_response(
            request=request,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            error_code="internal_server_error",
            title="Internal Server Error",
            detail="An unexpected internal error occurred.",
        )
