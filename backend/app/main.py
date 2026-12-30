"""FastAPI entrypoint for VITAL modular monolith."""

import hashlib
import hmac
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - register all SQLAlchemy models
from app.core.config import get_settings
from app.core.database import Base, engine, get_db
from app.core.errors import RequestIDMiddleware, register_exception_handlers
from app.core.logging import configure_logging
from app.core.observability import init_sentry
from app.core.permissions import authenticate_access_token
from app.core.security_headers import SecurityHeadersMiddleware
from app.core.storage import guess_media_type, storage
from app.modules.coach.router import coach_router
from app.modules.fitness.router import fitness_sync_router, planner_router, workouts_router
from app.modules.fitness.router_recovery import recovery_router
from app.modules.gamification.router import gamification_router, onboarding_router
from app.modules.health.router import goals_router, health_router
from app.modules.identity.auth_routes_v2 import auth_v2_router, users_v2_router
from app.modules.identity.router import auth_router, users_router
from app.modules.marketplace.router import marketplace_router
from app.modules.marketplace.router_admin import admin_commerce_router
from app.modules.marketplace.router_hub import coach_hub_router
from app.modules.nutrition.router import nutrition_router
from app.modules.platform.admin_nutrition_routes import admin_nutrition_router
from app.modules.platform.router import (
    admin_router,
    notifications_router,
    platform_router,
    privacy_router,
    subscriptions_router,
    webhooks_router,
)
from app.modules.platform.router_analytics import analytics_admin_router, telemetry_router
from app.modules.platform.router_security_admin import security_admin_router
from app.modules.social.chat_ws import handle_chat_websocket
from app.modules.social.router import social_router
from app.modules.social.router_v2 import social_v2_router, social_webhooks_router
from app.modules.verification.router import verification_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging()
    if settings.run_create_all_on_startup:
        Base.metadata.create_all(bind=engine)
    yield


def _extract_ws_token(websocket: WebSocket, query_token: str | None) -> str | None:
    if get_settings().allow_ws_query_token and query_token and query_token.strip():
        return query_token.strip()
    auth_header = websocket.headers.get("authorization")
    if auth_header:
        parts = auth_header.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    return None


def create_app() -> FastAPI:
    settings = get_settings()
    init_sentry(settings)

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="VITAL — AI-powered Social Health, Nutrition, Fitness & Gamification Platform",
        lifespan=lifespan,
    )

    register_exception_handlers(app)

    allow_origin_regex: str | None = None
    if settings.environment.strip().lower() != "production":
        allow_origin_regex = (
            r"^https?://(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
            r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|"
            r"192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$"
        )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=allow_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestIDMiddleware)

    prefix = settings.api_v1_prefix
    for router in (
        auth_router,
        auth_v2_router,
        users_router,
        users_v2_router,
        health_router,
        goals_router,
        nutrition_router,
        workouts_router,
        fitness_sync_router,
        planner_router,
        recovery_router,
        verification_router,
        social_router,
        social_v2_router,
        social_webhooks_router,
        gamification_router,
        onboarding_router,
        coach_router,
        marketplace_router,
        coach_hub_router,
        notifications_router,
        platform_router,
        telemetry_router,
        subscriptions_router,
        privacy_router,
        admin_router,
        analytics_admin_router,
        security_admin_router,
        admin_nutrition_router,
        admin_commerce_router,
        webhooks_router,
    ):
        app.include_router(router, prefix=prefix)

    @app.get("/healthz", tags=["system"])
    def healthz() -> dict[str, str]:
        return {"status": "ok", "service": "vital-api"}

    @app.get("/media/{bucket}/{key:path}", tags=["media"])
    def read_signed_media(
        bucket: str, key: str, expires: int = Query(...), sig: str = Query(...)
    ) -> Response:
        if expires < int(time.time()):
            raise HTTPException(status_code=403, detail="Signed URL expired")
        payload = f"{bucket}:{key}:{expires}".encode()
        expected = hmac.new(
            settings.secret_key.encode("utf-8"), payload, hashlib.sha256
        ).hexdigest()[:24]
        if not hmac.compare_digest(expected, sig):
            raise HTTPException(status_code=403, detail="Invalid media signature")
        data = storage.read_bytes(bucket=bucket, key=key)
        if data is None:
            raise HTTPException(status_code=404, detail="Media object not found")
        return Response(content=data, media_type=guess_media_type(key))

    @app.websocket("/ws/live")
    async def live_updates(
        websocket: WebSocket,
        token: str | None = Query(default=None),
        db: Session = Depends(get_db),
    ) -> None:
        raw_token = _extract_ws_token(websocket, token)
        user = authenticate_access_token(db, raw_token) if raw_token else None
        db.close()
        if user is None:
            await websocket.close(code=1008, reason="Authentication required")
            return

        await websocket.accept()
        try:
            while True:
                msg = await websocket.receive_text()
                await websocket.send_json({"type": "ack", "user_id": user.id, "echo": msg})
        except WebSocketDisconnect:
            return

    @app.websocket("/ws/chat")
    async def chat_socket(
        websocket: WebSocket,
        token: str | None = Query(default=None),
        db: Session = Depends(get_db),
    ) -> None:
        await handle_chat_websocket(websocket, token, db)

    return app


app = create_app()
