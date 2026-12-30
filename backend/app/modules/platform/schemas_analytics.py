"""Pydantic v2 request and response schemas for Phase 10 telemetry, KPIs, and rollouts."""

from __future__ import annotations

import re
from datetime import date
from typing import Any, Final

from pydantic import BaseModel, ConfigDict, Field, field_validator

EVENT_NAME_RE: Final[re.Pattern[str]] = re.compile(r"^[a-z][a-z0-9]*_[a-z0-9_]+$")


class TelemetryValidationError(ValueError):
    """Typed schema validation failure for telemetry event names and dates."""

    def __init__(self, message: str) -> None:
        super().__init__(message)


class TelemetryEventRequest(BaseModel):
    """Consent-gated pseudonymous product telemetry ingest payload."""

    model_config = ConfigDict(frozen=True)

    event_name: str = Field(min_length=3, max_length=80)
    app_version: str = Field(default="1.0.0", min_length=1, max_length=32)
    locale: str = Field(default="en", min_length=2, max_length=16)
    duration_ms: int | None = Field(default=None, ge=0, le=86_400_000)
    properties: dict[str, Any] = Field(default_factory=dict)

    @field_validator("event_name")
    @classmethod
    def validate_event_name_format(cls, value: str) -> str:
        """Enforce strict object_action snake_case naming."""
        if not EVENT_NAME_RE.match(value):
            raise TelemetryValidationError(
                "event_name must follow strict object_action snake_case (^[a-z][a-z0-9]*_[a-z0-9_]+$)."
            )
        return value


class TelemetryIngestResponse(BaseModel):
    """Outcome of pseudonymous telemetry event ingestion."""

    model_config = ConfigDict(frozen=True)

    accepted: bool
    reason: str | None = None
    event_id: str | None = None
    event_name: str
    pseudonymous_user_id: str | None = None
    plan_tier: str | None = None
    created_at: str | None = None


class WellbeingPulseRequest(BaseModel):
    """Opt-in 2-question calm Wellbeing Pulse submission."""

    model_config = ConfigDict(frozen=True)

    energy_score: int = Field(ge=1, le=5)
    calmness_score: int = Field(ge=1, le=5)
    locale: str = Field(default="en", min_length=2, max_length=16)
    local_date: str | None = Field(default=None, min_length=10, max_length=10)

    @field_validator("local_date")
    @classmethod
    def validate_local_date(cls, value: str | None) -> str | None:
        """Ensure optional local_date is a valid YYYY-MM-DD calendar date."""
        if value is None:
            return None
        try:
            date.fromisoformat(value)
        except ValueError as exc:
            raise TelemetryValidationError("local_date must be a valid YYYY-MM-DD date.") from exc
        return value


class WellbeingPulseResponse(BaseModel):
    """Outcome of opt-in Wellbeing Pulse submission."""

    model_config = ConfigDict(frozen=True)

    accepted: bool
    reason: str | None = None
    pulse_id: str | None = None
    pseudonymous_user_id: str | None = None
    energy_score: int | None = None
    calmness_score: int | None = None
    locale: str | None = None
    local_date: str | None = None
    created_at: str | None = None


class TelemetryConsentStatusResponse(BaseModel):
    """Current user's DPDP analytics consent and ingestion flag posture."""

    model_config = ConfigDict(frozen=True)

    analytics_telemetry_granted: bool
    policy_version: str
    granted_at: str | None = None
    revoked_at: str | None = None
    telemetry_ingestion_enabled: bool
    wellbeing_pulse_enabled: bool
    retention_days: int


class RolloutEvaluateRequest(BaseModel):
    """Staged rollout metrics submitted for automated crash-free and latency gate checks."""

    model_config = ConfigDict(frozen=True)

    version: str = Field(min_length=1, max_length=32)
    channel: str = Field(min_length=2, max_length=24)
    rollout_pct: int = Field(ge=0, le=100)
    crash_free_rate_pct: float = Field(ge=0.0, le=100.0)
    p95_read_ms: float = Field(ge=0.0, le=60_000.0)
    p95_write_ms: float = Field(ge=0.0, le=60_000.0)


class ReleaseRolloutItem(BaseModel):
    """Serialized staged release rollout status record."""

    model_config = ConfigDict(frozen=True)

    id: str
    version: str
    channel: str
    rollout_pct: int
    crash_free_rate_pct: float
    p95_read_ms: float
    p95_write_ms: float
    status: str
    halt_reason: str | None = None
    updated_by: str | None = None
    created_at: str | None = None
    updated_at: str | None = None


class LaunchBudgetMetrics(BaseModel):
    """Configured launch crash-free threshold, API latency budgets, and retention bounds."""

    model_config = ConfigDict(frozen=True)

    launch_crash_free_halt_pct: float
    api_p95_read_budget_ms: int
    api_p95_write_budget_ms: int
    telemetry_retention_days: int
    staged_rollout_gate_enabled: bool


class ReleaseRolloutListResponse(BaseModel):
    """List of staged rollout records alongside active launch gate budgets."""

    model_config = ConfigDict(frozen=True)

    items: list[ReleaseRolloutItem]
    total: int
    gate_enabled: bool
    budgets: LaunchBudgetMetrics


class NorthStarMetrics(BaseModel):
    """North-Star Weekly Healthy Days aggregate metrics over the last 7 UTC days."""

    model_config = ConfigDict(frozen=True)

    weekly_healthy_days_avg: float
    active_healthy_users_7d: int
    total_healthy_days_7d: int


class FunnelMetrics(BaseModel):
    """Activation and conversion funnel metrics across non-deleted users."""

    model_config = ConfigDict(frozen=True)

    registered_users: int
    onboarded_users: int
    first_meal_users: int
    first_workout_users: int
    coach_enrolled_users: int
    paid_users: int
    onboarding_pct: float
    activation_meal_pct: float
    activation_workout_pct: float
    paid_conversion_pct: float


class RetentionMetrics(BaseModel):
    """D1/D7/D30 cohort retention and user modality distribution."""

    model_config = ConfigDict(frozen=True)

    d1_pct: float
    d1_cohort_size: int
    d7_pct: float
    d7_cohort_size: int
    d30_pct: float
    d30_cohort_size: int
    modality_breakdown: dict[str, int]


class GuardrailMetrics(BaseModel):
    """Ethical engagement, safety, moderation, AI cost, and Wellbeing Pulse guardrails."""

    model_config = ConfigDict(frozen=True)

    notification_opt_out_rate_pct: float
    moderation_report_rate_pct: float
    enrollment_refund_rate_pct: float
    safety_escalations_total: int
    ai_cost_per_active_user_usd: float
    wellbeing_pulse_count: int
    wellbeing_avg_energy: float
    wellbeing_avg_calmness: float


class AdminAnalyticsDashboardResponse(BaseModel):
    """Complete Phase 10 Admin Analytics KPI, funnel, cohort, guardrail, and rollout summary."""

    model_config = ConfigDict(frozen=True)

    north_star: NorthStarMetrics
    funnels: FunnelMetrics
    retention: RetentionMetrics
    guardrails: GuardrailMetrics
    budgets: LaunchBudgetMetrics
    rollouts: list[ReleaseRolloutItem]
