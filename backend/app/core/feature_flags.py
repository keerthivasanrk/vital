"""DB-backed and env-overridable feature flag service."""

import os
from dataclasses import dataclass
from datetime import datetime
from typing import Final

from sqlalchemy import Boolean, DateTime, String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.config import get_settings
from app.core.database import Base, utcnow
from app.core.outbox import record_audit


class FeatureFlag(Base):
    """Persistent runtime feature flag row."""

    __tablename__ = "feature_flags"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
    updated_by: Mapped[str | None] = mapped_column(String(36), nullable=True)


@dataclass(frozen=True, slots=True)
class FlagDefinition:
    """Default metadata for a Phase 0 feature flag."""

    key: str
    description: str


DEFAULT_FLAG_DEFINITIONS: Final[tuple[FlagDefinition, ...]] = (
    FlagDefinition(
        key="photo_food_estimation",
        description="Enable camera-assisted meal recognition and portion estimation",
    ),
    FlagDefinition(
        key="demo_food_provider",
        description="Allow demo food recognition provider in non-production environments",
    ),
    FlagDefinition(
        key="vita_voice",
        description="Enable VITA voice listening and speech prompt controls",
    ),
    FlagDefinition(
        key="self_serve_plan_activation",
        description="Allow self-serve plan activation only in explicit dev test mode",
    ),
    FlagDefinition(
        key="open_food_facts_lookup",
        description="Allow Open Food Facts v2 barcode lookup when missing from local catalog",
    ),
    FlagDefinition(
        key="photo_food_assist_only",
        description="Keep photo food estimation in manual-first Assist mode until 500-photo benchmark passes",
    ),
    FlagDefinition(
        key="smart_hydration_reminders",
        description="Suppress redundant hydration reminders after logs and enforce quiet-hour/daily caps",
    ),
    FlagDefinition(
        key="wearable_health_sync",
        description="Allow consented wearable/OS step, workout, and sleep summary import",
    ),
    FlagDefinition(
        key="form_lens_spike",
        description="Enable experimental opt-in on-device Form Lens pose feedback spike (EAS Dev Build only)",
    ),
    FlagDefinition(
        key="social_v2_crews",
        description="Enable Social v2 Crews, Crew Sprints, handicap Battles, and Message Requests",
    ),
    FlagDefinition(
        key="social_clips_external",
        description="Enable external video clip media provider such as Mux outside local dev",
    ),
    FlagDefinition(
        key="stream_chat_sdk",
        description="Enable optional Stream Chat SDK transport adapter when configured",
    ),
    FlagDefinition(
        key="social_moderation_auto_filter",
        description="Enable deterministic wellbeing auto-filter and feed down-ranking on Pulse",
    ),
)

_TRUE_ENV_VALUES: Final[set[str]] = {"1", "true", "yes", "on"}
_FALSE_ENV_VALUES: Final[set[str]] = {"0", "false", "no", "off"}


def _default_enabled_for_env(key: str, fallback: bool = False) -> bool:
    env = get_settings().environment.strip().lower()
    defaults: dict[str, bool] = {
        "photo_food_estimation": True,
        "demo_food_provider": env != "production",
        "vita_voice": True,
        "self_serve_plan_activation": env in {"test", "dev_test", "dev-test"},
        "open_food_facts_lookup": env != "production",
        "photo_food_assist_only": True,
        "smart_hydration_reminders": True,
        "wearable_health_sync": True,
        "form_lens_spike": False,
        "social_v2_crews": True,
        "social_clips_external": False,
        "stream_chat_sdk": False,
        "social_moderation_auto_filter": True,
    }
    return defaults.get(key, fallback)


def _get_env_override(key: str) -> bool | None:
    upper = key.strip().upper()
    for prefix in ("VITAL_FEATURE_FLAG_", "VITAL_FF_"):
        raw = os.environ.get(f"{prefix}{upper}")
        if raw is None:
            continue
        normalized = raw.strip().lower()
        if normalized in _TRUE_ENV_VALUES:
            return True
        if normalized in _FALSE_ENV_VALUES:
            return False
    return None


def seed_default_flags(db: Session) -> list[FeatureFlag]:
    """Idempotently seed all default Phase 0 feature flags into the database."""
    existing = {row.key: row for row in db.scalars(select(FeatureFlag)).all()}
    added = False
    for definition in DEFAULT_FLAG_DEFINITIONS:
        if definition.key in existing:
            continue
        row = FeatureFlag(
            key=definition.key,
            enabled=_default_enabled_for_env(definition.key),
            description=definition.description,
            updated_at=utcnow(),
            updated_by=None,
        )
        db.add(row)
        existing[definition.key] = row
        added = True
    if added:
        db.commit()
    return list(existing.values())


def is_enabled(db: Session, key: str, default: bool = False) -> bool:
    """Resolve feature flag value: env override > DB record > environment default."""
    env_override = _get_env_override(key)
    if env_override is not None:
        return env_override

    row = db.get(FeatureFlag, key)
    if row is not None:
        return bool(row.enabled)
    return _default_enabled_for_env(key, fallback=default)


def list_flags(db: Session) -> list[FeatureFlag]:
    """Seed defaults if absent and return all feature flags sorted by key."""
    seed_default_flags(db)
    return list(db.scalars(select(FeatureFlag).order_by(FeatureFlag.key)).all())


def set_flag(
    db: Session,
    key: str,
    enabled: bool,
    actor_id: str | None = None,
    description: str | None = None,
) -> FeatureFlag:
    """Update or create a feature flag and record an immutable audit entry."""
    seed_default_flags(db)
    row = db.get(FeatureFlag, key)
    if row is None:
        row = FeatureFlag(
            key=key,
            enabled=enabled,
            description=description or f"Feature flag {key}",
            updated_at=utcnow(),
            updated_by=actor_id,
        )
        db.add(row)
    else:
        row.enabled = enabled
        row.updated_at = utcnow()
        row.updated_by = actor_id
        if description is not None:
            row.description = description

    record_audit(
        db,
        actor_user_id=actor_id,
        action="FEATURE_FLAG_UPDATED",
        target_type="feature_flag",
        target_id=key,
        details={"enabled": enabled},
    )
    db.commit()
    db.refresh(row)
    return row
