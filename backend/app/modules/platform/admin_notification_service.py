"""Admin service helpers for notification telemetry, kill switch, and fraud signals."""

from __future__ import annotations

from typing import Any, Final

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled, set_flag
from app.core.outbox import record_audit
from app.modules.identity.models import User, UserDevice
from app.modules.platform.models import NotificationDeliveryLog
from app.modules.verification.models import FraudSignal

DELIVERY_STATUSES: Final[tuple[str, ...]] = (
    "delivered",
    "suppressed_quiet",
    "suppressed_cap",
    "suppressed_done",
    "suppressed_ignored",
    "suppressed_kill_switch",
)


def get_admin_notification_metrics(db: Session) -> dict[str, Any]:
    """Compile delivery vs suppression counts, device registrations, and kill-switch flags."""
    breakdown: dict[str, int] = {status: 0 for status in DELIVERY_STATUSES}
    rows = db.execute(
        select(NotificationDeliveryLog.status, func.count(NotificationDeliveryLog.id)).group_by(
            NotificationDeliveryLog.status
        )
    ).all()
    for status_name, count in rows:
        breakdown[str(status_name)] = int(count)

    cat_rows = db.execute(
        select(NotificationDeliveryLog.category, func.count(NotificationDeliveryLog.id)).group_by(
            NotificationDeliveryLog.category
        )
    ).all()
    by_category = {str(cat): int(cnt) for cat, cnt in cat_rows}

    device_rows = db.execute(
        select(UserDevice.platform, func.count(UserDevice.id))
        .where(UserDevice.push_token.is_not(None))
        .group_by(UserDevice.platform)
    ).all()
    devices_by_platform = {str(plat): int(cnt) for plat, cnt in device_rows}

    settings = get_settings()
    return {
        "total_events": sum(breakdown.values()),
        "delivery_breakdown": breakdown,
        "by_category": by_category,
        "registered_devices_count": sum(devices_by_platform.values()),
        "devices_by_platform": devices_by_platform,
        "push_provider": settings.push_provider,
        "daily_cap_hard_limit": settings.notifications_daily_cap_hard_limit,
        "flags": {
            "notifications_global_kill_switch": is_enabled(
                db, "notifications_global_kill_switch", default=False
            ),
            "notifications_push_enabled": is_enabled(
                db, "notifications_push_enabled", default=True
            ),
            "smart_hydration_reminders": is_enabled(
                db, "smart_hydration_reminders", default=True
            ),
        },
    }


def toggle_notification_kill_switch(
    db: Session, *, admin: User, enabled: bool, note: str
) -> dict[str, Any]:
    """Toggle global notification kill switch and emit an immutable audit entry."""
    row = set_flag(
        db,
        "notifications_global_kill_switch",
        enabled,
        actor_id=admin.id,
        description="Emergency kill switch halting outbound adaptive and push notifications",
    )
    record_audit(
        db,
        actor_user_id=admin.id,
        action="NOTIFICATION_KILL_SWITCH_TOGGLED",
        target_type="feature_flag",
        target_id="notifications_global_kill_switch",
        details={"enabled": enabled, "note": note},
    )
    db.commit()
    return {
        "key": row.key,
        "enabled": is_enabled(db, row.key, default=enabled),
        "db_enabled": row.enabled,
        "note": note,
        "updated_at": format_utc_iso(row.updated_at),
    }


def _serialize_fraud_signal(sig: FraudSignal) -> dict[str, Any]:
    details = dict(sig.details or {})
    return {
        "id": sig.id,
        "user_id": sig.user_id,
        "evidence_id": sig.evidence_id,
        "signal_type": sig.signal_type,
        "severity": sig.severity,
        "details": details,
        "acknowledged": bool(details.get("acknowledged", False)),
        "acknowledged_by": details.get("acknowledged_by"),
        "acknowledged_at": details.get("acknowledged_at"),
        "acknowledge_note": details.get("acknowledge_note"),
        "created_at": format_utc_iso(sig.created_at),
    }


def list_verification_fraud_signals(
    db: Session,
    *,
    signal_type: str | None = None,
    severity: str | None = None,
    acknowledged: bool | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    """List verification anti-cheat fraud signals with optional filtering."""
    stmt = select(FraudSignal)
    if signal_type:
        stmt = stmt.where(FraudSignal.signal_type == signal_type.strip())
    if severity:
        stmt = stmt.where(FraudSignal.severity == severity.strip())
    rows = db.scalars(stmt.order_by(desc(FraudSignal.created_at)).limit(limit)).all()
    items = [_serialize_fraud_signal(row) for row in rows]
    if acknowledged is not None:
        items = [item for item in items if item["acknowledged"] is acknowledged]
    return {"items": items, "total": len(items)}


def acknowledge_verification_fraud_signal(
    db: Session, *, moderator: User, signal_id: str, note: str = ""
) -> dict[str, Any]:
    """Acknowledge a FraudSignal in verification review queue with audit trail."""
    sig = db.get(FraudSignal, signal_id)
    if sig is None:
        raise VitalAppError(
            status_code=404,
            error_code="fraud_signal_not_found",
            title="Fraud Signal Not Found",
            detail="Fraud signal not found.",
        )
    ack_at = format_utc_iso(utcnow())
    details = dict(sig.details or {})
    details.update(
        {
            "acknowledged": True,
            "acknowledged_by": moderator.id,
            "acknowledged_at": ack_at,
            "acknowledge_note": note.strip(),
        }
    )
    sig.details = details
    record_audit(
        db,
        actor_user_id=moderator.id,
        action="FRAUD_SIGNAL_ACKNOWLEDGED",
        target_type="fraud_signal",
        target_id=sig.id,
        details={"signal_type": sig.signal_type, "note": note.strip()},
    )
    db.commit()
    db.refresh(sig)
    return _serialize_fraud_signal(sig)
