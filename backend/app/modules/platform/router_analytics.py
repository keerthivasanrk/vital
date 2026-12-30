"""API routes for consent-gated pseudonymous telemetry, Wellbeing Pulse, and Admin KPI/Rollout ops."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, require_admin
from app.core.rate_limit import client_rate_identifier, enforce_rate_limit
from app.modules.identity.models import User
from app.modules.platform import admin_analytics_service, telemetry_service
from app.modules.platform.schemas_analytics import (
    AdminAnalyticsDashboardResponse,
    ReleaseRolloutItem,
    ReleaseRolloutListResponse,
    RolloutEvaluateRequest,
    TelemetryConsentStatusResponse,
    TelemetryEventRequest,
    TelemetryIngestResponse,
    WellbeingPulseRequest,
    WellbeingPulseResponse,
)

telemetry_router = APIRouter(prefix="/platform/telemetry", tags=["telemetry"])
analytics_admin_router = APIRouter(prefix="/admin/analytics", tags=["admin-analytics"])


@telemetry_router.post("/events", response_model=TelemetryIngestResponse)
def post_telemetry_event(
    request: Request,
    payload: TelemetryEventRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TelemetryIngestResponse:
    """Ingest a consent-gated pseudonymous telemetry event (zero health metrics or PII)."""
    enforce_rate_limit(
        "telemetry:events",
        identifier=f"{user.id}:{client_rate_identifier(request)}",
        db=db,
    )
    return telemetry_service.ingest_telemetry_event(
        db,
        user,
        event_name=payload.event_name,
        app_version=payload.app_version,
        locale=payload.locale,
        duration_ms=payload.duration_ms,
        properties=payload.properties,
    )


@telemetry_router.post("/wellbeing-pulse", response_model=WellbeingPulseResponse)
def post_wellbeing_pulse(
    payload: WellbeingPulseRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WellbeingPulseResponse:
    """Submit an opt-in 2-question calm Wellbeing Pulse check-in."""
    return telemetry_service.submit_wellbeing_pulse(
        db,
        user,
        energy_score=payload.energy_score,
        calmness_score=payload.calmness_score,
        locale=payload.locale,
        local_date=payload.local_date,
    )


@telemetry_router.get("/consent-status", response_model=TelemetryConsentStatusResponse)
def get_telemetry_consent_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TelemetryConsentStatusResponse:
    """Inspect current user's DPDP analytics_telemetry consent and telemetry runtime flags."""
    return telemetry_service.get_telemetry_consent_status(db, user)


@analytics_admin_router.get("/dashboard", response_model=AdminAnalyticsDashboardResponse)
def get_admin_analytics_dashboard(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminAnalyticsDashboardResponse:
    """Return Phase 10 Admin North Star, funnel, retention, guardrail, and rollout metrics."""
    return admin_analytics_service.get_admin_analytics_dashboard(db)


@analytics_admin_router.get("/rollouts", response_model=ReleaseRolloutListResponse)
def list_admin_rollouts(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ReleaseRolloutListResponse:
    """List staged release rollout records and configured launch stability budgets."""
    return admin_analytics_service.list_rollouts(db)


@analytics_admin_router.post("/rollouts", response_model=ReleaseRolloutItem)
def evaluate_admin_rollout(
    payload: RolloutEvaluateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ReleaseRolloutItem:
    """Evaluate a release channel rollout against crash-free >= 99.5% and p95 latency budgets."""
    return admin_analytics_service.upsert_and_evaluate_rollout(
        db,
        admin=admin,
        version=payload.version,
        channel=payload.channel,
        rollout_pct=payload.rollout_pct,
        crash_free_rate_pct=payload.crash_free_rate_pct,
        p95_read_ms=payload.p95_read_ms,
        p95_write_ms=payload.p95_write_ms,
    )
