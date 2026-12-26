"""Reversible ActionPreview lifecycle engine (create, commit, undo) for VITA v2."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.coach.models_v2 import VitaActionPreview
from app.modules.coach.preview_handlers import apply_preview_action, undo_preview_action
from app.modules.coach.preview_snapshots import snapshot_for_action
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User


def serialize_action_preview(row: VitaActionPreview) -> dict[str, Any]:
    """Serialize a VitaActionPreview ORM row into its API/tool JSON dictionary."""
    return {
        "id": row.id,
        "session_id": row.session_id,
        "action_type": row.action_type,
        "title": row.title,
        "summary": row.summary,
        "payload": dict(row.payload_json or {}),
        "status": row.status,
        "requires_confirmation": row.status == "pending",
        "can_undo": row.status == "committed",
        "idempotency_key": row.idempotency_key,
        "created_at": format_utc_iso(row.created_at),
        "committed_at": format_utc_iso(row.committed_at),
        "undone_at": format_utc_iso(row.undone_at),
    }


def create_action_preview(
    db: Session,
    user: User,
    *,
    action_type: str,
    title: str,
    summary: str,
    payload: dict[str, Any],
    session_id: str | None = None,
    idempotency_key: str | None = None,
    commit: bool = True,
) -> VitaActionPreview:
    """Create a pending VitaActionPreview with a pre-change rollback snapshot (zero direct mutation)."""
    require_health_consent(db, user.id)
    if idempotency_key:
        existing = db.scalar(
            select(VitaActionPreview).where(
                VitaActionPreview.user_id == user.id,
                VitaActionPreview.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            return existing

    rollback_snapshot = snapshot_for_action(db, user.id, action_type, payload)
    row = VitaActionPreview(
        user_id=user.id,
        session_id=session_id,
        action_type=action_type,
        title=title[:160],
        summary=summary[:320],
        payload_json=dict(payload),
        rollback_payload_json=rollback_snapshot,
        status="pending",
        idempotency_key=idempotency_key,
    )
    db.add(row)
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
    return row


def commit_action_preview(
    db: Session,
    user: User,
    preview_id: str,
    *,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Commit a pending VitaActionPreview atomically, recording VITA_PREVIEW_COMMITTED audit."""
    require_health_consent(db, user.id)
    preview = db.get(VitaActionPreview, preview_id)
    if preview is None or preview.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="preview_not_found",
            title="Action Preview Not Found",
            detail="Action preview not found.",
        )
    if preview.status != "pending":
        raise VitalAppError(
            status_code=409,
            error_code="preview_not_pending",
            title="Action Preview Not Pending",
            detail=f"Action preview is in '{preview.status}' state and cannot be committed.",
        )

    result, updated_rollback = apply_preview_action(db, user, preview)
    preview.rollback_payload_json = updated_rollback
    preview.status = "committed"
    preview.committed_at = utcnow()
    if idempotency_key and not preview.idempotency_key:
        preview.idempotency_key = idempotency_key

    record_audit(
        db,
        actor_user_id=user.id,
        action="VITA_PREVIEW_COMMITTED",
        target_type="vita_action_preview",
        target_id=preview.id,
        details={"action_type": preview.action_type},
    )
    db.commit()
    db.refresh(preview)
    return {
        "committed": True,
        "preview": serialize_action_preview(preview),
        "result": result,
        "can_undo": True,
    }


def undo_action_preview(db: Session, user: User, preview_id: str) -> dict[str, Any]:
    """Restore pre-change state from rollback_payload_json and record VITA_PREVIEW_UNDONE audit."""
    require_health_consent(db, user.id)
    preview = db.get(VitaActionPreview, preview_id)
    if preview is None or preview.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="preview_not_found",
            title="Action Preview Not Found",
            detail="Action preview not found.",
        )
    if preview.status != "committed":
        raise VitalAppError(
            status_code=409,
            error_code="preview_not_committed",
            title="Action Preview Not Committed",
            detail=f"Only committed previews can be undone (current status: '{preview.status}').",
        )

    restored = undo_preview_action(db, user, preview)
    preview.status = "undone"
    preview.undone_at = utcnow()
    record_audit(
        db,
        actor_user_id=user.id,
        action="VITA_PREVIEW_UNDONE",
        target_type="vita_action_preview",
        target_id=preview.id,
        details={"action_type": preview.action_type, "restored": restored},
    )
    db.commit()
    db.refresh(preview)
    return {
        "undone": True,
        "preview": serialize_action_preview(preview),
        "restored": restored,
    }


def list_action_previews(
    db: Session, user: User, *, status: str | None = None, limit: int = 20
) -> list[dict[str, Any]]:
    """List user's VitaActionPreview records sorted newest first."""
    stmt = select(VitaActionPreview).where(VitaActionPreview.user_id == user.id)
    if status:
        stmt = stmt.where(VitaActionPreview.status == status)
    rows = db.scalars(
        stmt.order_by(desc(VitaActionPreview.created_at)).limit(max(1, min(100, limit)))
    ).all()
    return [serialize_action_preview(r) for r in rows]
