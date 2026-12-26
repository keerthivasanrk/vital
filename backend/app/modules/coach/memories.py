"""User-approved VITA Coach memory persistence."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.coach.models import CoachMemory
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User


def list_memories(db: Session, user: User) -> list[dict[str, Any]]:
    """List user-approved VITA Coach memories sorted newest first."""
    rows = db.scalars(
        select(CoachMemory)
        .where(CoachMemory.user_id == user.id)
        .order_by(desc(CoachMemory.created_at))
    ).all()
    return [
        {
            "id": m.id,
            "memory_key": m.memory_key,
            "memory_value": m.memory_value,
            "source": m.source,
            "created_at": format_utc_iso(m.created_at),
        }
        for m in rows
    ]


def save_memory(
    db: Session, user: User, *, memory_key: str, memory_value: str, source: str = "user_approved"
) -> dict[str, Any]:
    """Create or update an explicit user-approved VITA Coach memory."""
    require_health_consent(db, user.id)
    existing = db.scalar(
        select(CoachMemory).where(
            CoachMemory.user_id == user.id, CoachMemory.memory_key == memory_key
        )
    )
    if existing:
        existing.memory_value = memory_value
        row = existing
    else:
        row = CoachMemory(
            user_id=user.id,
            memory_key=memory_key,
            memory_value=memory_value,
            source=source,
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "memory_key": row.memory_key,
        "memory_value": row.memory_value,
        "source": row.source,
    }


def update_memory(db: Session, user: User, memory_id: str, memory_value: str) -> dict[str, Any]:
    """Update the value of an existing VITA Coach memory owned by the user."""
    require_health_consent(db, user.id)
    row = db.get(CoachMemory, memory_id)
    if not row or row.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="memory_not_found",
            title="Memory Not Found",
            detail="Memory item not found.",
        )
    row.memory_value = memory_value.strip()
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "memory_key": row.memory_key,
        "memory_value": row.memory_value,
        "source": row.source,
        "created_at": format_utc_iso(row.created_at),
    }


def delete_memory(db: Session, user: User, memory_id: str) -> None:
    """Delete a stored VITA Coach memory owned by the authenticated user."""
    row = db.get(CoachMemory, memory_id)
    if not row or row.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="memory_not_found",
            title="Memory Not Found",
            detail="Memory item not found.",
        )
    db.delete(row)
    db.commit()
