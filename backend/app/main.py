"""FastAPI entrypoint for VITAL modular monolith."""

from contextlib import asynccontextmanager
import hashlib
import hmac
import time

from fastapi import FastAPI, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.logging import configure_logging
from app.core.storage import storage
import app.models  # noqa: F401 - register all SQLAlchemy models
from app.modules.coach.router import coach_router
from app.modules.fitness.router import planner_router, workouts_router
from app.modules.gamification.router import gamification_router
from app.modules.health.router import goals_router, health_router
from app.modules.identity.router import auth_router, users_router
from app.modules.nutrition.router import nutrition_router
from app.modules.platform.router import (
    admin_router,
    notifications_router,
    privacy_router,
    subscriptions_router,
    webhooks_router,
)
from app.modules.social.router import social_router
from app.modules.verification.router import verification_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    Base.metadata.create_all(bind=engine)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="VITAL — AI-powered Social Health, Nutrition, Fitness & Gamification Platform",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.api_v1_prefix
    for router in (
        auth_router,
        users_router,
        health_router,
        goals_router,
        nutrition_router,
        workouts_router,
        planner_router,
        verification_router,
        social_router,
        gamification_router,
        coach_router,
        notifications_router,
        subscriptions_router,
        privacy_router,
        admin_router,
        webhooks_router,
    ):
        app.include_router(router, prefix=prefix)

    @app.get("/healthz", tags=["system"])
    def healthz():
        return {"status": "ok", "service": "vital-api"}

    @app.get("/media/{bucket}/{key:path}", tags=["media"])
    def read_signed_media(bucket: str, key: str, expires: int = Query(...), sig: str = Query(...)):
        if expires < int(time.time()):
            raise HTTPException(status_code=403, detail="Signed URL expired")
        payload = f"{bucket}:{key}:{expires}".encode("utf-8")
        expected = hmac.new(
            settings.secret_key.encode("utf-8"), payload, hashlib.sha256
        ).hexdigest()[:24]
        if not hmac.compare_digest(expected, sig):
            raise HTTPException(status_code=403, detail="Invalid media signature")
        data = storage.read_bytes(bucket=bucket, key=key)
        if data is None:
            raise HTTPException(status_code=404, detail="Media object not found")
        return Response(content=data, media_type="image/jpeg")

    @app.websocket("/ws/live")
    async def live_updates(websocket: WebSocket):
        await websocket.accept()
        try:
            while True:
                msg = await websocket.receive_text()
                await websocket.send_json({"type": "ack", "echo": msg})
        except WebSocketDisconnect:
            return

    return app


app = create_app()

