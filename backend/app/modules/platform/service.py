"""Platform service facade: Admin metrics/moderation, billing, and DPDP workflows."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.fitness.models import WorkoutSession
from app.modules.identity.models import User
from app.modules.identity.service import register_onboarding_stage_handler
from app.modules.nutrition.models import Meal
from app.modules.platform.billing_service import (
    PLANS_CATALOG,
    activate_subscription,
    get_or_create_subscription,
    process_razorpay_webhook,
    process_revenuecat_webhook,
)
from app.modules.platform.dpdp_service import delete_user_account_dpdp, export_user_data
from app.modules.platform.models import NotificationPreference, Subscription
from app.modules.social.models import Post, Report
from app.modules.verification.models import ActivityEvidence, VerificationResult

__all__ = [
    "PLANS_CATALOG",
    "activate_subscription",
    "delete_user_account_dpdp",
    "export_user_data",
    "get_admin_overview",
    "get_or_create_subscription",
    "hide_reported_post_admin",
    "process_razorpay_webhook",
    "process_revenuecat_webhook",
    "review_evidence_admin",
]


def get_admin_overview(db: Session) -> dict[str, Any]:
    """Compile admin metrics across users, engagement, moderation, and commercial subscriptions."""
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_users = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    total_meals = db.scalar(select(func.count(Meal.id))) or 0
    total_workouts = db.scalar(select(func.count(WorkoutSession.id))) or 0
    total_posts = db.scalar(select(func.count(Post.id))) or 0
    open_reports = db.scalar(select(func.count(Report.id)).where(Report.status == "open")) or 0
    review_queue = (
        db.scalar(
            select(func.count(ActivityEvidence.id)).where(
                ActivityEvidence.status == "review_required"
            )
        )
        or 0
    )
    paid_subs = (
        db.scalar(
            select(func.count(Subscription.id)).where(
                Subscription.plan_code != "free", Subscription.status == "active"
            )
        )
        or 0
    )
    total_mrr_inr = (
        db.scalar(
            select(func.coalesce(func.sum(Subscription.price_inr), 0)).where(
                Subscription.status == "active"
            )
        )
        or 0
    )

    return {
        "users": {"total": total_users, "active": active_users},
        "engagement": {
            "meals_logged": total_meals,
            "workouts_total": total_workouts,
            "posts": total_posts,
        },
        "moderation": {"open_reports": open_reports, "evidence_review_queue": review_queue},
        "commercial": {"paid_subscriptions": paid_subs, "estimated_mrr_inr": total_mrr_inr},
    }


def review_evidence_admin(
    db: Session, *, admin_user: User, evidence_id: str, decision: str, reason: str
) -> dict[str, str]:
    """Record a moderator decision on queued ActivityEvidence with immutable audit trail."""
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev:
        raise VitalAppError(
            status_code=404,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Evidence not found.",
        )
    if decision not in {"evidence_accepted", "rejected"}:
        raise VitalAppError(
            status_code=400,
            error_code="invalid_review_decision",
            title="Invalid Decision",
            detail="Decision must be evidence_accepted or rejected.",
        )
    ev.status = decision
    db.add(
        VerificationResult(
            evidence_id=ev.id,
            reviewer_type="human_moderator",
            decision=decision,
            reason=reason,
        )
    )
    record_audit(
        db,
        actor_user_id=admin_user.id,
        action="ADMIN_VERIFICATION_REVIEW",
        target_type="activity_evidence",
        target_id=ev.id,
        details={"decision": decision, "reason": reason},
    )
    db.commit()
    return {"evidence_id": ev.id, "status": ev.status}


def hide_reported_post_admin(
    db: Session, *, moderator: User, report_id: str
) -> dict[str, str]:
    """Hide a reported post/clip and record a moderation audit log entry."""
    rep = db.get(Report, report_id)
    if not rep or rep.target_type not in {"post", "clip"}:
        raise VitalAppError(
            status_code=404,
            error_code="report_not_found",
            title="Report Not Found",
            detail="Post/clip moderation report not found.",
        )
    post = db.get(Post, rep.target_id)
    if not post:
        raise VitalAppError(
            status_code=404,
            error_code="post_not_found",
            title="Post Not Found",
            detail="Reported post not found.",
        )
    post.is_hidden = True
    rep.status = "resolved_hidden"
    record_audit(
        db,
        actor_user_id=moderator.id,
        action="MODERATION_HIDE_POST",
        target_type="report",
        target_id=rep.id,
        details={"post_id": post.id},
    )
    db.commit()
    return {"report_id": rep.id, "post_id": post.id, "status": rep.status}


def _handle_onboarding_stage_9(db: Session, user: User, data: dict[str, object]) -> None:
    pref = db.get(NotificationPreference, user.id)
    if pref is None:
        pref = NotificationPreference(user_id=user.id)
        db.add(pref)
    for field_name in (
        "workout_reminders",
        "meal_reminders",
        "hydration_reminders",
        "social_notifications",
        "quiet_hours_start",
        "quiet_hours_end",
    ):
        val = data.get(field_name)
        if val is not None:
            setattr(pref, field_name, val)


register_onboarding_stage_handler(9, _handle_onboarding_stage_9)
