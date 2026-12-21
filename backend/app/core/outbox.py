"""Transactional outbox, idempotency registry, and immutable audit log."""

import hashlib
import json
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from pydantic import BaseModel
from sqlalchemy import DateTime, Index, Integer, String, Text, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow
from app.core.errors import VitalAppError


class OutboxEvent(Base):
    __tablename__ = "outbox_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    event_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    aggregate_type: Mapped[str] = mapped_column(String(80), nullable=False)
    aggregate_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class IdempotencyKey(Base):
    __tablename__ = "idempotency_keys"
    __table_args__ = (
        Index("ix_idempotency_user_scope_key", "user_id", "scope", "key", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False)
    scope: Mapped[str] = mapped_column(String(80), nullable=False)
    key: Mapped[str] = mapped_column(String(128), nullable=False)
    response_code: Mapped[int] = mapped_column(Integer, nullable=False)
    response_body: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    actor_user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(80), nullable=False)
    target_id: Mapped[str] = mapped_column(String(80), nullable=False)
    details: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


def emit_event(
    db: Session,
    *,
    event_type: str,
    aggregate_type: str,
    aggregate_id: str,
    payload: dict[str, Any],
) -> OutboxEvent:
    event = OutboxEvent(
        event_type=event_type,
        aggregate_type=aggregate_type,
        aggregate_id=aggregate_id,
        payload=payload,
    )
    db.add(event)
    return event


def get_idempotent_response(
    db: Session, *, user_id: str, scope: str, key: str | None
) -> IdempotencyKey | None:
    if not key:
        return None
    stmt = select(IdempotencyKey).where(
        IdempotencyKey.user_id == user_id,
        IdempotencyKey.scope == scope,
        IdempotencyKey.key == key,
    )
    return db.scalar(stmt)


def save_idempotent_response(
    db: Session,
    *,
    user_id: str,
    scope: str,
    key: str | None,
    response_code: int,
    response_body: dict[str, Any],
) -> None:
    if not key:
        return
    db.add(
        IdempotencyKey(
            user_id=user_id,
            scope=scope,
            key=key,
            response_code=response_code,
            response_body=response_body,
        )
    )


def _hash_payload(payload: BaseModel | Mapping[str, Any] | None) -> str:
    if payload is None:
        canonical = "{}"
    elif isinstance(payload, BaseModel):
        canonical = json.dumps(
            payload.model_dump(mode="json"),
            sort_keys=True,
            separators=(",", ":"),
            default=str,
        )
    else:
        canonical = json.dumps(
            dict(payload),
            sort_keys=True,
            separators=(",", ":"),
            default=str,
        )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _unwrap_idempotent_record(
    record: IdempotencyKey, *, expected_hash: str
) -> dict[str, Any]:
    body = record.response_body
    if isinstance(body, dict) and "_request_hash" in body:
        stored_hash = body.get("_request_hash")
        if stored_hash != expected_hash:
            raise VitalAppError(
                status_code=409,
                error_code="idempotency_conflict",
                title="Idempotency Key Conflict",
                detail="Idempotency key was already used with a different request payload.",
            )
        cached = body.get("data")
        if isinstance(cached, dict):
            return cached
        return {"result": cached}
    return dict(body) if isinstance(body, dict) else {"result": body}


def execute_idempotent(
    db: Session,
    user_id: str,
    scope: str,
    idempotency_key: str | None,
    payload: BaseModel | Mapping[str, Any] | None,
    fn: Callable[[], BaseModel | dict[str, Any]],
) -> dict[str, Any]:
    """Execute fn once per (user_id, scope, idempotency_key), guarding against payload mismatch."""
    if not idempotency_key:
        raw_result = fn()
        return (
            raw_result.model_dump(mode="json")
            if isinstance(raw_result, BaseModel)
            else dict(raw_result)
        )

    payload_hash = _hash_payload(payload)
    existing = get_idempotent_response(db, user_id=user_id, scope=scope, key=idempotency_key)
    if existing is not None:
        return _unwrap_idempotent_record(existing, expected_hash=payload_hash)

    raw_result = fn()
    response_data = (
        raw_result.model_dump(mode="json")
        if isinstance(raw_result, BaseModel)
        else dict(raw_result)
    )
    envelope: dict[str, Any] = {"_request_hash": payload_hash, "data": response_data}
    save_idempotent_response(
        db,
        user_id=user_id,
        scope=scope,
        key=idempotency_key,
        response_code=200,
        response_body=envelope,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raced = get_idempotent_response(db, user_id=user_id, scope=scope, key=idempotency_key)
        if raced is not None:
            return _unwrap_idempotent_record(raced, expected_hash=payload_hash)
        raise
    return response_data


def record_audit(
    db: Session,
    *,
    actor_user_id: str | None,
    action: str,
    target_type: str,
    target_id: str,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        details=details or {},
    )
    db.add(entry)
    return entry
