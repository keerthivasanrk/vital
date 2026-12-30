"""Consent-gated pseudonymous product telemetry and opt-in Wellbeing Pulse service."""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import date
from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, user_local_day_bounds, utcnow
from app.core.encryption import pseudonymize_user_id
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.identity.models import User, UserConsent, UserProfile
from app.modules.platform.models import Subscription
from app.modules.platform.models_analytics import TelemetryEvent, WellbeingPulse
from app.modules.platform.schemas_analytics import (
    EVENT_NAME_RE,
    TelemetryConsentStatusResponse,
    TelemetryIngestResponse,
    WellbeingPulseResponse,
)

__all__ = [
    "EVENT_NAME_RE", "FORBIDDEN_TELEMETRY_KEYS", "get_telemetry_consent_status",
    "has_analytics_telemetry_consent", "ingest_telemetry_event",
    "resolve_active_plan_tier", "submit_wellbeing_pulse", "validate_safe_telemetry_properties",
]

FORBIDDEN_TELEMETRY_KEYS: Final[frozenset[str]] = frozenset({
    "weight", "weight_kg", "calories", "kcal", "protein", "carbs", "fat", "macros",
    "body_fat", "waist", "bmi", "bmr", "tdee", "email", "phone", "photo", "image",
    "base64", "password", "token", "secret", "notes", "comment", "message", "free_text",
    "user_id", "raw_user_id", "dob", "date_of_birth",
})
_CAMEL_BOUNDARY_RE: Final[re.Pattern[str]] = re.compile(r"([a-z0-9])([A-Z])")
_KEY_SPLIT_RE: Final[re.Pattern[str]] = re.compile(r"[^a-z0-9]+")
_EMAIL_RE: Final[re.Pattern[str]] = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_DATA_URI_RE: Final[re.Pattern[str]] = re.compile(r"(?i)(?:data:image/|;base64,)")
_MAX_SCAN_DEPTH: Final[int] = 12


def _find_forbidden_key(value: Any, *, depth: int = 0) -> str | None:
    if depth > _MAX_SCAN_DEPTH:
        return "payload_depth_exceeded"
    if isinstance(value, Mapping):
        for raw_key, nested_val in value.items():
            key_text = str(raw_key).strip()
            snake = _CAMEL_BOUNDARY_RE.sub(r"\1_\2", key_text).lower()
            tokens = [tok for tok in _KEY_SPLIT_RE.split(snake) if tok]
            if snake in FORBIDDEN_TELEMETRY_KEYS or any(t in FORBIDDEN_TELEMETRY_KEYS for t in tokens):
                return key_text
            if (nested_hit := _find_forbidden_key(nested_val, depth=depth + 1)) is not None:
                return nested_hit
        return None
    if isinstance(value, (list, tuple)):
        for item in value:
            if (nested_hit := _find_forbidden_key(item, depth=depth + 1)) is not None:
                return nested_hit
        return None
    if isinstance(value, str) and (_EMAIL_RE.search(value) or _DATA_URI_RE.search(value)):
        return "pii_or_media_value"
    return None


def validate_safe_telemetry_properties(properties: Mapping[str, Any] | None) -> dict[str, Any]:
    """Recursively reject health metrics, photos, free-text notes, and PII from telemetry."""
    if properties is None:
        return {}
    if (hit := _find_forbidden_key(properties)) is not None:
        raise VitalAppError(
            status_code=422, error_code="telemetry_health_or_pii_blocked",
            title="Forbidden Telemetry Payload",
            detail=f"Telemetry properties cannot include health metrics, photos, free-text notes, or raw PII (blocked: '{hit}').",
        )
    return dict(properties)


def _get_analytics_consent_row(db: Session, user_id: str) -> UserConsent | None:
    return db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user_id, UserConsent.consent_type == "analytics_telemetry"
        )
    )


def has_analytics_telemetry_consent(db: Session, user_id: str) -> bool:
    """Return True only when explicit DPDP analytics_telemetry consent is currently granted."""
    row = _get_analytics_consent_row(db, user_id)
    return bool(row is not None and row.granted)


def get_telemetry_consent_status(db: Session, user: User) -> TelemetryConsentStatusResponse:
    """Return user's analytics_telemetry DPDP consent status and runtime telemetry flags."""
    row = _get_analytics_consent_row(db, user.id)
    granted = bool(row is not None and row.granted)
    return TelemetryConsentStatusResponse(
        analytics_telemetry_granted=granted,
        policy_version=row.policy_version if row is not None else "2025.1",
        granted_at=format_utc_iso(row.granted_at) if row is not None and granted else None,
        revoked_at=format_utc_iso(row.revoked_at) if row is not None else None,
        telemetry_ingestion_enabled=is_enabled(db, "telemetry_ingestion_enabled", default=True),
        wellbeing_pulse_enabled=is_enabled(db, "wellbeing_pulse_enabled", default=True),
        retention_days=get_settings().telemetry_retention_days,
    )


def resolve_active_plan_tier(db: Session, user_id: str) -> str:
    """Resolve user's active Subscription plan_code, defaulting safely to 'free'."""
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))
    if sub is None or sub.status not in {"active", "trialing", "grace_period"}:
        return "free"
    now = utcnow()
    if sub.status == "grace_period":
        grace_end = ensure_utc(sub.grace_period_end)
        if grace_end is not None and grace_end <= now:
            return "free"
    else:
        period_end = ensure_utc(sub.current_period_end)
        if period_end is not None and period_end <= now and sub.plan_code != "free":
            return "free"
    return sub.plan_code or "free"


def ingest_telemetry_event(
    db: Session, user: User, *, event_name: str, app_version: str = "1.0.0",
    locale: str = "en", duration_ms: int | None = None, properties: Mapping[str, Any] | None = None,
) -> TelemetryIngestResponse:
    """Validate, consent-gate, pseudonymize, and persist a privacy-safe TelemetryEvent."""
    if not EVENT_NAME_RE.match(event_name):
        raise VitalAppError(
            status_code=422, error_code="invalid_telemetry_event_name",
            title="Invalid Event Name", detail="event_name must follow strict object_action snake_case.",
        )
    safe_props = validate_safe_telemetry_properties(properties)
    if not has_analytics_telemetry_consent(db, user.id):
        return TelemetryIngestResponse(accepted=False, reason="consent_not_granted", event_name=event_name)
    if not is_enabled(db, "telemetry_ingestion_enabled", default=True):
        return TelemetryIngestResponse(accepted=False, reason="feature_disabled", event_name=event_name)

    ev = TelemetryEvent(
        pseudonymous_user_id=pseudonymize_user_id(user.id), event_name=event_name,
        app_version=app_version.strip()[:32] or "1.0.0", locale=locale.strip().lower()[:16] or "en",
        plan_tier=resolve_active_plan_tier(db, user.id), duration_ms=duration_ms, properties_json=safe_props,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return TelemetryIngestResponse(
        accepted=True, event_id=ev.id, event_name=ev.event_name,
        pseudonymous_user_id=ev.pseudonymous_user_id, plan_tier=ev.plan_tier,
        created_at=format_utc_iso(ev.created_at),
    )


def _resolve_pulse_local_date(db: Session, user_id: str, local_date: str | None) -> str:
    if local_date is not None:
        try:
            return date.fromisoformat(local_date.strip()).isoformat()
        except ValueError as exc:
            raise VitalAppError(
                status_code=422, error_code="invalid_local_date",
                title="Invalid Local Date", detail="local_date must be a valid YYYY-MM-DD date.",
            ) from exc
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    local_day, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    return local_day.isoformat()


def submit_wellbeing_pulse(
    db: Session, user: User, *, energy_score: int, calmness_score: int,
    locale: str = "en", local_date: str | None = None,
) -> WellbeingPulseResponse:
    """Persist an opt-in 2-question calm WellbeingPulse when enabled and consented."""
    if not (1 <= energy_score <= 5) or not (1 <= calmness_score <= 5):
        raise VitalAppError(
            status_code=422, error_code="invalid_wellbeing_score",
            title="Invalid Wellbeing Score", detail="energy_score and calmness_score must be integers between 1 and 5.",
        )
    resolved_date = _resolve_pulse_local_date(db, user.id, local_date)
    if not is_enabled(db, "wellbeing_pulse_enabled", default=True):
        return WellbeingPulseResponse(accepted=False, reason="feature_disabled")
    if not has_analytics_telemetry_consent(db, user.id):
        return WellbeingPulseResponse(accepted=False, reason="consent_not_granted")

    pulse = WellbeingPulse(
        pseudonymous_user_id=pseudonymize_user_id(user.id), energy_score=energy_score,
        calmness_score=calmness_score, locale=locale.strip().lower()[:16] or "en", local_date=resolved_date,
    )
    db.add(pulse)
    db.commit()
    db.refresh(pulse)
    return WellbeingPulseResponse(
        accepted=True, pulse_id=pulse.id, pseudonymous_user_id=pulse.pseudonymous_user_id,
        energy_score=pulse.energy_score, calmness_score=pulse.calmness_score,
        locale=pulse.locale, local_date=pulse.local_date, created_at=format_utc_iso(pulse.created_at),
    )
