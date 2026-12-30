"""Phase 10 Admin Analytics KPI dashboard and automated staged rollout halt-gate service."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.platform.admin_analytics_guardrails import (
    compute_funnel_metrics,
    compute_guardrail_metrics,
)
from app.modules.platform.admin_analytics_queries import (
    collect_activity_signals,
    compute_retention_metrics,
    fetch_non_deleted_users,
)
from app.modules.platform.models_analytics import ReleaseRolloutRecord
from app.modules.platform.schemas_analytics import (
    AdminAnalyticsDashboardResponse,
    LaunchBudgetMetrics,
    ReleaseRolloutItem,
    ReleaseRolloutListResponse,
    RolloutEvaluateRequest,
)

__all__ = [
    "AdminAnalyticsDashboardResponse",
    "LaunchBudgetMetrics",
    "ReleaseRolloutItem",
    "ReleaseRolloutListResponse",
    "RolloutEvaluateRequest",
    "build_launch_budgets",
    "get_admin_analytics_dashboard",
    "list_rollouts",
    "serialize_rollout",
    "upsert_and_evaluate_rollout",
]


def build_launch_budgets(db: Session) -> LaunchBudgetMetrics:
    """Return current Phase 10 launch crash-free threshold, latency budgets, and gate state."""
    settings = get_settings()
    return LaunchBudgetMetrics(
        launch_crash_free_halt_pct=float(settings.launch_crash_free_halt_pct),
        api_p95_read_budget_ms=int(settings.api_p95_read_budget_ms),
        api_p95_write_budget_ms=int(settings.api_p95_write_budget_ms),
        telemetry_retention_days=int(settings.telemetry_retention_days),
        staged_rollout_gate_enabled=is_enabled(db, "staged_rollout_gate_enabled", default=True),
    )


def serialize_rollout(row: ReleaseRolloutRecord) -> ReleaseRolloutItem:
    """Serialize a ReleaseRolloutRecord ORM row into a typed Pydantic schema."""
    return ReleaseRolloutItem(
        id=row.id,
        version=row.version,
        channel=row.channel,
        rollout_pct=int(row.rollout_pct),
        crash_free_rate_pct=round(float(row.crash_free_rate_pct), 3),
        p95_read_ms=round(float(row.p95_read_ms), 2),
        p95_write_ms=round(float(row.p95_write_ms), 2),
        status=row.status,
        halt_reason=row.halt_reason,
        updated_by=row.updated_by,
        created_at=format_utc_iso(row.created_at),
        updated_at=format_utc_iso(row.updated_at),
    )


def list_rollouts(db: Session, *, limit: int = 25) -> ReleaseRolloutListResponse:
    """Return staged rollout records ordered most-recently-updated first."""
    rows = db.scalars(
        select(ReleaseRolloutRecord)
        .order_by(desc(ReleaseRolloutRecord.updated_at), desc(ReleaseRolloutRecord.created_at))
        .limit(limit)
    ).all()
    budgets = build_launch_budgets(db)
    return ReleaseRolloutListResponse(
        items=[serialize_rollout(r) for r in rows],
        total=len(rows),
        gate_enabled=budgets.staged_rollout_gate_enabled,
        budgets=budgets,
    )


def get_admin_analytics_dashboard(db: Session) -> AdminAnalyticsDashboardResponse:
    """Compile real deterministic North Star, funnel, cohort retention, guardrail, and rollout KPIs."""
    now_utc = utcnow()
    users = fetch_non_deleted_users(db, now_utc)
    valid_user_ids = {u.id for u in users}
    active_registered = sum(1 for u in users if u.is_active)

    activity = collect_activity_signals(db, valid_user_ids, now_utc)
    funnels = compute_funnel_metrics(db, users, valid_user_ids, activity)
    retention = compute_retention_metrics(db, users, valid_user_ids, activity, now_utc)
    guardrails = compute_guardrail_metrics(
        db,
        valid_user_ids=valid_user_ids,
        active_healthy_users_7d=activity.north_star.active_healthy_users_7d,
        active_registered_users=active_registered,
    )
    budgets = build_launch_budgets(db)
    rollouts = list_rollouts(db, limit=25).items
    return AdminAnalyticsDashboardResponse(
        north_star=activity.north_star,
        funnels=funnels,
        retention=retention,
        guardrails=guardrails,
        budgets=budgets,
        rollouts=rollouts,
    )


def upsert_and_evaluate_rollout(
    db: Session,
    *,
    admin: User,
    version: str,
    channel: str,
    rollout_pct: int,
    crash_free_rate_pct: float,
    p95_read_ms: float,
    p95_write_ms: float,
) -> ReleaseRolloutItem:
    """Evaluate release health against crash-free >= 99.5% and p95 latency budgets, halting on breach."""
    clean_version = version.strip()
    clean_channel = channel.strip().lower()
    if not clean_version or not clean_channel:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_rollout_target",
            title="Invalid Rollout Target",
            detail="version and channel must not be empty.",
        )

    settings = get_settings()
    gate_enabled = is_enabled(db, "staged_rollout_gate_enabled", default=True)
    breaches: list[str] = []
    if gate_enabled:
        if crash_free_rate_pct < settings.launch_crash_free_halt_pct:
            breaches.append(
                f"crash_free_rate_pct {crash_free_rate_pct:.2f}% < "
                f"{settings.launch_crash_free_halt_pct:.2f}% threshold"
            )
        if p95_read_ms > settings.api_p95_read_budget_ms:
            breaches.append(
                f"p95_read_ms {p95_read_ms:.1f}ms > {settings.api_p95_read_budget_ms}ms budget"
            )
        if p95_write_ms > settings.api_p95_write_budget_ms:
            breaches.append(
                f"p95_write_ms {p95_write_ms:.1f}ms > {settings.api_p95_write_budget_ms}ms budget"
            )

    if breaches:
        status_val = "halted"
        halt_reason: str | None = "; ".join(breaches)
        audit_action = "ROLLOUT_AUTO_HALTED"
    else:
        status_val = "completed" if rollout_pct == 100 else "active"
        halt_reason = None
        audit_action = "ROLLOUT_EVALUATED"

    now = utcnow()
    row = db.scalar(
        select(ReleaseRolloutRecord).where(
            ReleaseRolloutRecord.version == clean_version,
            ReleaseRolloutRecord.channel == clean_channel,
        )
    )
    if row is None:
        row = ReleaseRolloutRecord(
            version=clean_version,
            channel=clean_channel,
            rollout_pct=rollout_pct,
            crash_free_rate_pct=crash_free_rate_pct,
            p95_read_ms=p95_read_ms,
            p95_write_ms=p95_write_ms,
            status=status_val,
            halt_reason=halt_reason,
            updated_by=admin.id,
            created_at=now,
            updated_at=now,
        )
        db.add(row)
        db.flush()
    else:
        row.rollout_pct = rollout_pct
        row.crash_free_rate_pct = crash_free_rate_pct
        row.p95_read_ms = p95_read_ms
        row.p95_write_ms = p95_write_ms
        row.status = status_val
        row.halt_reason = halt_reason
        row.updated_by = admin.id
        row.updated_at = now

    record_audit(
        db,
        actor_user_id=admin.id,
        action=audit_action,
        target_type="release_rollout",
        target_id=row.id,
        details={
            "version": clean_version,
            "channel": clean_channel,
            "rollout_pct": rollout_pct,
            "crash_free_rate_pct": crash_free_rate_pct,
            "p95_read_ms": p95_read_ms,
            "p95_write_ms": p95_write_ms,
            "status": status_val,
            "halt_reason": halt_reason,
            "gate_enabled": gate_enabled,
        },
    )
    db.commit()
    db.refresh(row)
    return serialize_rollout(row)
