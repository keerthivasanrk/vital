"""Scheduled task worker processing snoozed and recurring notification reminders."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, utcnow
from app.modules.identity.models import User
from app.modules.platform.models import ScheduledTask
from app.modules.platform.notification_engine import dispatch_notification


def process_due_scheduled_tasks(
    db: Session, *, batch_size: int = 50, now_utc: datetime | None = None
) -> int:
    """Execute due ScheduledTask reminders through the adaptive notification engine."""
    ref_utc = ensure_utc(now_utc) or utcnow()
    pending = db.scalars(
        select(ScheduledTask)
        .where(ScheduledTask.status == "pending")
        .order_by(ScheduledTask.scheduled_for.asc())
        .limit(batch_size * 2)
    ).all()

    processed = 0
    for task in pending:
        if processed >= batch_size:
            break
        sched_utc = ensure_utc(task.scheduled_for)
        if sched_utc is None or sched_utc > ref_utc:
            continue

        user = db.get(User, task.user_id)
        if user is None or not user.is_active or user.deleted_at is not None:
            task.status = "skipped"
            db.commit()
            continue

        payload = dict(task.payload or {})
        raw_cat = str(payload.get("category") or "")
        if not raw_cat:
            raw_cat = task.task_type.removesuffix("_reminder").strip() or "system"
        deep_link = payload.get("deep_link")
        outcome = dispatch_notification(
            db,
            user,
            category=raw_cat,
            deep_link_override=str(deep_link) if deep_link else None,
            now_utc=ref_utc,
            commit=False,
        )
        task.status = "processed" if outcome.delivered else f"suppressed:{outcome.status}"
        db.commit()
        processed += 1

    return processed
