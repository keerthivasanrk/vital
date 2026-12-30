"""Phase 10 SQLAlchemy models for pseudonymous telemetry, wellbeing pulses, and staged rollouts."""

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Float, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class TelemetryEvent(Base):
    """Consent-gated pseudonymous product event with zero raw user_id or health metrics."""

    __tablename__ = "telemetry_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    pseudonymous_user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    event_name: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    app_version: Mapped[str] = mapped_column(String(32), nullable=False, default="1.0.0")
    locale: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    plan_tier: Mapped[str] = mapped_column(String(24), nullable=False, default="free")
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    properties_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )


class WellbeingPulse(Base):
    """Opt-in 2-question calm subjective pulse keyed only by pseudonymous_user_id."""

    __tablename__ = "wellbeing_pulses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    pseudonymous_user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    energy_score: Mapped[int] = mapped_column(Integer, nullable=False)
    calmness_score: Mapped[int] = mapped_column(Integer, nullable=False)
    locale: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    local_date: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )


class ReleaseRolloutRecord(Base):
    """Staged release channel telemetry state and automated halt audit record."""

    __tablename__ = "release_rollouts"
    __table_args__ = (
        UniqueConstraint("version", "channel", name="uq_release_rollout_version_channel"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    version: Mapped[str] = mapped_column(String(32), nullable=False)
    channel: Mapped[str] = mapped_column(String(24), nullable=False)
    rollout_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    crash_free_rate_pct: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    p95_read_ms: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    p95_write_ms: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="staged")
    halt_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
