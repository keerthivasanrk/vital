"""Moderation report intake (India IT Rules 2021 SLAs), appeals, and Grievance Officer metadata."""

from datetime import timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.social.models import Comment, InboxMessage, Post, Report, Story
from app.modules.social.models_v2 import ModerationAppeal
from app.modules.social.moderation_filter import (
    TELE_MANAS_HELPLINE,
    classify_text_content,
    determine_report_priority_and_sla,
)


def _extract_target_text(db: Session, target_type: str, target_id: str) -> str:
    if target_type in {"post", "clip"}:
        row = db.get(Post, target_id)
        return row.caption if row else ""
    if target_type == "comment":
        row = db.get(Comment, target_id)
        return row.content if row else ""
    if target_type == "story":
        row = db.get(Story, target_id)
        return row.title if row else ""
    if target_type == "message":
        row = db.get(InboxMessage, target_id)
        return row.content if row else ""
    return ""


def create_report(
    db: Session, user: User, *, target_type: str, target_id: str, reason: str
) -> Report:
    """Create a safety-triaged Report with India IT Rules 2021 SLA and immediate high-risk auto-hide."""
    if target_type not in {"post", "clip", "story", "comment", "message", "user"}:
        raise VitalAppError(
            status_code=400,
            error_code="invalid_report_target",
            title="Invalid Report Target",
            detail="Unsupported moderation report target_type.",
        )

    target_text = _extract_target_text(db, target_type, target_id)
    scan_flags = classify_text_content(target_text) if target_text else None
    sla = determine_report_priority_and_sla(target_type, reason, scan_flags)

    rep = Report(
        reporter_user_id=user.id,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
        priority_tier=sla.priority_tier,
        sla_due_at=sla.sla_due_at,
    )
    db.add(rep)
    db.flush()

    if sla.auto_hide and target_type in {"post", "clip"}:
        post = db.get(Post, target_id)
        if post is not None:
            post.is_hidden = True

    record_audit(
        db,
        actor_user_id=user.id,
        action="REPORT_CREATED",
        target_type="report",
        target_id=rep.id,
        details={
            "reported_target_type": target_type,
            "reported_target_id": target_id,
            "priority_tier": sla.priority_tier,
            "auto_hidden": sla.auto_hide,
            "escalate_csam": sla.escalate_csam,
        },
    )
    db.commit()
    db.refresh(rep)
    return rep


def serialize_report_response(rep: Report) -> dict[str, Any]:
    """Serialize report creation metadata including helpline guidance when relevant."""
    out: dict[str, Any] = {
        "id": rep.id,
        "status": rep.status,
        "priority_tier": rep.priority_tier,
        "sla_due_at": format_utc_iso(rep.sla_due_at),
    }
    if rep.priority_tier == "self_harm_ed":
        out["helpline_notice"] = TELE_MANAS_HELPLINE
        out["tele_manas_number"] = "14416"
    return out


def submit_appeal(
    db: Session,
    user: User,
    *,
    report_id: str | None = None,
    target_type: str = "post",
    target_id: str = "",
    reason: str,
) -> dict[str, Any]:
    """Submit a non-punitive ModerationAppeal against a moderated item or report."""
    resolved_type = target_type
    resolved_id = target_id
    if report_id:
        rep = db.get(Report, report_id)
        if rep is None:
            raise VitalAppError(status_code=404, error_code="report_not_found", title="Report Not Found", detail="Referenced report not found")
        resolved_type = rep.target_type
        resolved_id = rep.target_id

    if not resolved_id:
        raise VitalAppError(status_code=400, error_code="appeal_target_required", title="Target Required", detail="target_id or report_id is required")

    if resolved_type in {"post", "clip"}:
        post = db.get(Post, resolved_id)
        if post and post.user_id != user.id and user.role not in {"admin", "moderator"}:
            raise VitalAppError(status_code=403, error_code="appeal_forbidden", title="Forbidden", detail="Only the content owner may appeal this decision")

    appeal = ModerationAppeal(
        report_id=report_id,
        appellant_user_id=user.id,
        target_type=resolved_type,
        target_id=resolved_id,
        reason=reason,
        status="pending",
        sla_due_at=utcnow() + timedelta(days=15),
    )
    db.add(appeal)
    db.flush()
    record_audit(
        db,
        actor_user_id=user.id,
        action="MODERATION_APPEAL_SUBMITTED",
        target_type="moderation_appeal",
        target_id=appeal.id,
        details={"report_id": report_id, "target_type": resolved_type, "target_id": resolved_id},
    )
    db.commit()
    db.refresh(appeal)
    return {
        "id": appeal.id,
        "report_id": appeal.report_id,
        "target_type": appeal.target_type,
        "target_id": appeal.target_id,
        "status": appeal.status,
        "sla_due_at": format_utc_iso(appeal.sla_due_at),
        "created_at": format_utc_iso(appeal.created_at),
    }


def list_my_moderation_status(db: Session, user: User) -> dict[str, Any]:
    """Return user's submitted reports, hidden posts eligible for appeal, and appeal statuses."""
    reports = db.scalars(
        select(Report).where(Report.reporter_user_id == user.id).order_by(desc(Report.created_at)).limit(30)
    ).all()
    hidden_posts = db.scalars(
        select(Post).where(Post.user_id == user.id, Post.is_hidden.is_(True)).order_by(desc(Post.created_at)).limit(20)
    ).all()
    appeals = db.scalars(
        select(ModerationAppeal).where(ModerationAppeal.appellant_user_id == user.id).order_by(desc(ModerationAppeal.created_at)).limit(30)
    ).all()
    return {
        "submitted_reports": [
            {
                "id": r.id,
                "target_type": r.target_type,
                "target_id": r.target_id,
                "status": r.status,
                "priority_tier": r.priority_tier,
                "sla_due_at": format_utc_iso(r.sla_due_at),
                "created_at": format_utc_iso(r.created_at),
            }
            for r in reports
        ],
        "moderated_posts": [
            {"id": p.id, "post_type": p.post_type, "created_at": format_utc_iso(p.created_at)}
            for p in hidden_posts
        ],
        "appeals": [
            {
                "id": a.id,
                "report_id": a.report_id,
                "target_type": a.target_type,
                "target_id": a.target_id,
                "status": a.status,
                "resolution_note": a.resolution_note,
                "sla_due_at": format_utc_iso(a.sla_due_at),
                "created_at": format_utc_iso(a.created_at),
            }
            for a in appeals
        ],
        "grievance_officer": get_grievance_officer_info(),
    }


def get_grievance_officer_info() -> dict[str, str]:
    """Return statutory India IT Rules 2021 Grievance Officer contact details from settings."""
    settings = get_settings()
    return {
        "name": settings.grievance_officer_name,
        "email": settings.grievance_officer_email,
        "address": settings.grievance_officer_address,
        "sla_policy": "India IT Rules 2021: 1h child safety / 2h self-harm & ED / 24h urgent harm / 15d standard & appeals",
        "tele_manas_helpline": TELE_MANAS_HELPLINE,
    }
