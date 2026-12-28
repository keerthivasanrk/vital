"""Admin IT Rules 2021 moderation queue, multi-target actions, and appeals resolution."""

from typing import Any, Literal, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.platform.admin_moderation_helpers import (
    AppealDecision,
    ModerationAction,
    build_moderation_notice,
    build_target_preview,
    compute_sla_metrics,
    resolve_target_owner_and_hide,
    restore_overturned_target,
    suspend_target_user,
)
from app.modules.platform.models import Notification
from app.modules.social.models import Report
from app.modules.social.models_v2 import ModerationAppeal

__all__ = [
    "AppealDecision",
    "ModerationAction",
    "apply_moderation_action",
    "hide_reported_post_admin",
    "list_moderation_appeals",
    "list_moderation_reports",
    "resolve_moderation_appeal",
]


def _notify_moderation_outcome(db: Session, *, user_id: str | None, title: str, body: str) -> None:
    if user_id and db.get(User, user_id) is not None:
        db.add(Notification(user_id=user_id, category="moderation", title=title[:160], body=body))


def list_moderation_reports(
    db: Session, *, status_filter: str | None = None, priority_tier: str | None = None, limit: int = 100
) -> list[dict[str, Any]]:
    """List moderation reports enriched with India IT Rules 2021 SLAs and masked previews."""
    stmt = select(Report)
    if status_filter:
        stmt = stmt.where(Report.status == status_filter)
    if priority_tier:
        stmt = stmt.where(Report.priority_tier == priority_tier)
    rows = db.scalars(stmt.order_by(desc(Report.created_at)).limit(limit)).all()

    out: list[dict[str, Any]] = []
    for r in rows:
        due_iso, rem_mins, breached = compute_sla_metrics(r.sla_due_at, r.created_at, r.resolved_at, r.status)
        out.append({
            "id": r.id, "target_type": r.target_type, "target_id": r.target_id, "reason": r.reason,
            "status": r.status, "priority_tier": r.priority_tier, "sla_due_at": due_iso,
            "sla_remaining_minutes": rem_mins, "sla_breached": breached,
            "resolution_action": r.resolution_action, "resolution_note": r.resolution_note,
            "resolved_at": format_utc_iso(r.resolved_at), "moderator_user_id": r.moderator_user_id,
            "target_preview": build_target_preview(db, r.target_type, r.target_id),
            "created_at": format_utc_iso(r.created_at),
        })
    return out


def apply_moderation_action(
    db: Session,
    *,
    moderator: User,
    report_id: str,
    action: Literal["hide_content", "warn_user", "suspend_user", "escalate_csam", "dismiss"],
    note: str,
    resolved_status_override: str | None = None,
    audit_action_override: str | None = None,
    require_post_present: bool = False,
) -> dict[str, Any]:
    """Execute a moderation decision across any target type with audit trail and calm appeal notice."""
    rep = db.get(Report, report_id)
    if not rep:
        raise VitalAppError(status_code=404, error_code="report_not_found", title="Report Not Found", detail="Moderation report not found.")
    try:
        parsed = ModerationAction(action)
    except ValueError as exc:
        raise VitalAppError(status_code=400, error_code="invalid_moderation_action", title="Invalid Moderation Action", detail=f"Unsupported moderation action: {action}") from exc

    owner_id = resolve_target_owner_and_hide(
        db, target_type=rep.target_type, target_id=rep.target_id,
        hide_content=parsed in {ModerationAction.HIDE_CONTENT, ModerationAction.ESCALATE_CSAM},
        require_post_present=require_post_present,
    )
    match parsed:
        case ModerationAction.HIDE_CONTENT:
            rep.status, audit_action = resolved_status_override or "resolved", audit_action_override or "REPORT_ACTIONED"
        case ModerationAction.WARN_USER:
            rep.status, audit_action = "resolved", "USER_WARNED"
        case ModerationAction.SUSPEND_USER:
            if owner_id:
                suspend_target_user(db, owner_id)
            rep.status, audit_action = "resolved", "USER_SUSPENDED"
        case ModerationAction.ESCALATE_CSAM:
            if owner_id:
                suspend_target_user(db, owner_id)
            rep.priority_tier, rep.status, audit_action = "critical_child_safety", "resolved", "CSAM_ESCALATED"
        case ModerationAction.DISMISS:
            rep.status, audit_action = "dismissed", "REPORT_DISMISSED"
        case unreachable:
            assert_never(unreachable)

    rep.resolved_at = utcnow()
    rep.resolution_action, rep.resolution_note, rep.moderator_user_id = parsed.value, note, moderator.id

    if parsed is not ModerationAction.DISMISS:
        n_title, n_body = build_moderation_notice(parsed, rep.target_type, rep.id, note)
        _notify_moderation_outcome(db, user_id=owner_id, title=n_title, body=n_body)

    record_audit(
        db, actor_user_id=moderator.id, action=audit_action, target_type="report", target_id=rep.id,
        details={"reported_target_type": rep.target_type, "reported_target_id": rep.target_id, "action": parsed.value, "note": note, "owner_user_id": owner_id},
    )
    db.commit()
    db.refresh(rep)
    return {
        "report_id": rep.id, "target_type": rep.target_type, "target_id": rep.target_id,
        "status": rep.status, "resolution_action": rep.resolution_action,
        "resolution_note": rep.resolution_note, "resolved_at": format_utc_iso(rep.resolved_at),
    }


def hide_reported_post_admin(db: Session, *, moderator: User, report_id: str) -> dict[str, str]:
    """Backwards-compatible post/clip hide action retaining resolved_hidden status and audit key."""
    rep = db.get(Report, report_id)
    if not rep or rep.target_type not in {"post", "clip"}:
        raise VitalAppError(status_code=404, error_code="report_not_found", title="Report Not Found", detail="Post/clip moderation report not found.")
    res = apply_moderation_action(
        db, moderator=moderator, report_id=report_id, action="hide_content",
        note="Hidden via moderation report queue", resolved_status_override="resolved_hidden",
        audit_action_override="MODERATION_HIDE_POST", require_post_present=True,
    )
    return {"report_id": str(res["report_id"]), "post_id": str(res["target_id"]), "status": str(res["status"])}


def list_moderation_appeals(db: Session, *, status_filter: str | None = None) -> list[dict[str, Any]]:
    """List ModerationAppeal items with IT Rules 2021 SLA timers and target previews."""
    stmt = select(ModerationAppeal)
    if status_filter:
        stmt = stmt.where(ModerationAppeal.status == status_filter)
    out: list[dict[str, Any]] = []
    for a in db.scalars(stmt.order_by(desc(ModerationAppeal.created_at)).limit(100)).all():
        due_iso, rem_mins, breached = compute_sla_metrics(a.sla_due_at, a.created_at, a.resolved_at, a.status)
        out.append({
            "id": a.id, "report_id": a.report_id, "appellant_user_id": a.appellant_user_id,
            "target_type": a.target_type, "target_id": a.target_id, "reason": a.reason,
            "status": a.status, "reviewer_user_id": a.reviewer_user_id, "resolution_note": a.resolution_note,
            "sla_due_at": due_iso, "sla_remaining_minutes": rem_mins, "sla_breached": breached,
            "target_preview": build_target_preview(db, a.target_type, a.target_id),
            "created_at": format_utc_iso(a.created_at), "resolved_at": format_utc_iso(a.resolved_at),
        })
    return out


def resolve_moderation_appeal(
    db: Session, *, moderator: User, appeal_id: str, decision: Literal["upheld", "overturned"], note: str
) -> dict[str, Any]:
    """Resolve a pending ModerationAppeal, restoring content/account access if overturned."""
    appeal = db.get(ModerationAppeal, appeal_id)
    if not appeal:
        raise VitalAppError(status_code=404, error_code="appeal_not_found", title="Appeal Not Found", detail="Moderation appeal not found.")
    if appeal.status != "pending":
        raise VitalAppError(status_code=409, error_code="appeal_already_resolved", title="Appeal Already Resolved", detail="This appeal has already been resolved.")

    parsed = AppealDecision(decision)
    appeal.status, appeal.reviewer_user_id, appeal.resolution_note, appeal.resolved_at = parsed.value, moderator.id, note, utcnow()

    match parsed:
        case AppealDecision.OVERTURNED:
            restore_overturned_target(db, target_type=appeal.target_type, target_id=appeal.target_id, appellant_user_id=appeal.appellant_user_id)
            title, body = "Moderation appeal approved", f"Your appeal was approved and your content/account visibility has been restored ({note}). Thank you for helping keep VITAL fair."
        case AppealDecision.UPHELD:
            title, body = "Moderation appeal reviewed", f"Our moderation team reviewed your appeal and upheld the original decision ({note})."
        case unreachable:
            assert_never(unreachable)

    _notify_moderation_outcome(db, user_id=appeal.appellant_user_id, title=title, body=body)
    record_audit(
        db, actor_user_id=moderator.id, action="APPEAL_RESOLVED", target_type="moderation_appeal", target_id=appeal.id,
        details={"decision": parsed.value, "note": note, "target_type": appeal.target_type, "target_id": appeal.target_id, "report_id": appeal.report_id},
    )
    db.commit()
    db.refresh(appeal)
    return {
        "id": appeal.id, "report_id": appeal.report_id, "target_type": appeal.target_type,
        "target_id": appeal.target_id, "status": appeal.status, "resolution_note": appeal.resolution_note,
        "reviewer_user_id": appeal.reviewer_user_id, "resolved_at": format_utc_iso(appeal.resolved_at),
    }
