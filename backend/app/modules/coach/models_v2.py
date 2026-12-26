"""Phase 5 SQLAlchemy models for VITA v2 action previews, curated RAG, invocation logs, and safety escalations."""

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class VitaActionPreview(Base):
    """Explicit user-confirmed preview and rollback payload for VITA state mutations."""

    __tablename__ = "vita_action_previews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    action_type: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(String(320), nullable=False)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    rollback_payload_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    committed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class VitaRagChunk(Base):
    """Curated, paraphrased, commercially redistributable wellness guideline RAG chunk."""

    __tablename__ = "vita_rag_chunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    source_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    section: Mapped[str] = mapped_column(String(120), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    licence: Mapped[str] = mapped_column(String(64), nullable=False)
    url: Mapped[str] = mapped_column(String(255), nullable=False)
    is_paraphrased_summary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    commercial_redistribution_allowed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    summary_text: Mapped[str] = mapped_column(Text, nullable=False)
    keywords_json: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    embedding_json: Mapped[list[float]] = mapped_column(JSONVariant, nullable=False, default=list)


class VitaAiInvocationLog(Base):
    """Provider token, cost, latency, and safety telemetry (user_id nulled on DPDP erasure)."""

    __tablename__ = "vita_ai_invocation_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str] = mapped_column(String(64), nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    estimated_cost_usd: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    safety_escalated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    grounded_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class VitaSafetyEscalation(Base):
    """Redacted audit trail for high-distress, ED, and acute medical escalation responses."""

    __tablename__ = "vita_safety_escalations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    severity: Mapped[str] = mapped_column(String(24), nullable=False)
    trigger_code: Mapped[str] = mapped_column(String(64), nullable=False)
    redacted_excerpt: Mapped[str] = mapped_column(String(200), nullable=False)
    conservative_activated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    helpline_shown: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
