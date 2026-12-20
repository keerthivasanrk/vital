"""API routes for Notifications, Subscriptions/Webhooks, DPDP Privacy, and Admin Dashboard."""

from typing import Literal

from fastapi import APIRouter, Depends, Header, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, require_admin, require_moderator
from app.modules.identity.models import User
from app.modules.platform import service
from app.modules.platform.models import Notification, NotificationPreference
from app.modules.social.models import Post, Report
from app.modules.verification.models import ActivityEvidence

notifications_router = APIRouter(prefix="/notifications", tags=["notifications"])
subscriptions_router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])
privacy_router = APIRouter(prefix="/privacy", tags=["privacy-dpdp"])
admin_router = APIRouter(prefix="/admin", tags=["admin"])
webhooks_router = APIRouter(prefix="/webhooks", tags=["webhooks"])


class NotificationPrefUpdate(BaseModel):
    workout_reminders: bool | None = None
    meal_reminders: bool | None = None
    hydration_reminders: bool | None = None
    social_notifications: bool | None = None
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None


class SubscribeRequest(BaseModel):
    plan_code: Literal["free", "plus", "pro", "plus_annual"]
    provider: Literal["razorpay", "revenuecat", "internal"] = "razorpay"
    payment_id: str = Field(min_length=3, max_length=128)


class EvidenceReviewRequest(BaseModel):
    decision: Literal["evidence_accepted", "rejected"]
    reason: str = Field(min_length=3, max_length=500)


@notifications_router.get("")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(desc(Notification.delivered_at))
        .limit(50)
    ).all()
    return [
        {
            "id": n.id,
            "category": n.category,
            "title": n.title,
            "body": n.body,
            "is_read": n.is_read,
            "delivered_at": n.delivered_at,
        }
        for n in rows
    ]


@notifications_router.put("/preferences")
def update_notification_prefs(
    payload: NotificationPrefUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.get(NotificationPreference, user.id)
    if not pref:
        pref = NotificationPreference(user_id=user.id)
        db.add(pref)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(pref, k, v)
    db.commit()
    return {"updated": True}


@subscriptions_router.get("/plans")
def list_plans():
    return {"plans": service.PLANS_CATALOG}


@subscriptions_router.get("/me")
def my_subscription(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = service.get_or_create_subscription(db, user)
    return {
        "plan_code": sub.plan_code,
        "provider": sub.provider,
        "status": sub.status,
        "price_inr": sub.price_inr,
        "entitlements": sub.entitlements,
        "current_period_end": sub.current_period_end,
    }


@subscriptions_router.post("/activate")
def activate_plan(
    payload: SubscribeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sub = service.activate_subscription(
        db,
        user_id=user.id,
        plan_code=payload.plan_code,
        provider=payload.provider,
        payment_id=payload.payment_id,
    )
    return {
        "plan_code": sub.plan_code,
        "status": sub.status,
        "entitlements": sub.entitlements,
        "current_period_end": sub.current_period_end,
    }


@webhooks_router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    payload = await request.json()
    return service.process_razorpay_webhook(
        db, raw_body=raw_body, signature=x_razorpay_signature, payload=payload
    )


@privacy_router.post("/export")
def request_export(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.export_user_data(db, user)


@privacy_router.delete("/account")
def delete_account(
    reason: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.delete_user_account_dpdp(db, user, reason=reason)


@admin_router.get("/overview")
def admin_overview(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return service.get_admin_overview(db)


@admin_router.get("/moderation/reports")
def list_reports(_: User = Depends(require_moderator), db: Session = Depends(get_db)):
    rows = db.scalars(select(Report).order_by(desc(Report.created_at)).limit(50)).all()
    return [
        {
            "id": r.id,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "reason": r.reason,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@admin_router.post("/moderation/reports/{report_id}/hide-post")
def hide_reported_post(
    report_id: str,
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
):
    rep = db.get(Report, report_id)
    if rep and rep.target_type == "post":
        post = db.get(Post, rep.target_id)
        if post:
            post.is_hidden = True
        rep.status = "resolved_hidden"
        db.commit()
    return {"report_id": report_id, "status": "resolved_hidden"}


@admin_router.get("/verification/reviews")
def verification_review_queue(_: User = Depends(require_moderator), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ActivityEvidence)
        .where(ActivityEvidence.status == "review_required")
        .order_by(desc(ActivityEvidence.created_at))
        .limit(50)
    ).all()
    return [
        {
            "evidence_id": e.id,
            "user_id": e.user_id,
            "activity_type": e.activity_type,
            "ai_confidence": e.ai_confidence,
            "status": e.status,
            "created_at": e.created_at,
        }
        for e in rows
    ]


@admin_router.post("/verification/{evidence_id}/review")
def admin_review_evidence(
    evidence_id: str,
    payload: EvidenceReviewRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
):
    return service.review_evidence_admin(
        db,
        admin_user=moderator,
        evidence_id=evidence_id,
        decision=payload.decision,
        reason=payload.reason,
    )


@admin_router.get("/ai-metrics")
def ai_monitoring_metrics(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    avg_conf = db.scalar(select(func.avg(ActivityEvidence.ai_confidence))) or 0.0
    total_ev = db.scalar(select(func.count(ActivityEvidence.id))) or 0
    accepted = db.scalar(
        select(func.count(ActivityEvidence.id)).where(ActivityEvidence.status == "evidence_accepted")
    ) or 0
    review_req = db.scalar(
        select(func.count(ActivityEvidence.id)).where(ActivityEvidence.status == "review_required")
    ) or 0
    return {
        "verification": {
            "total_submissions": total_ev,
            "accepted": accepted,
            "review_required": review_req,
            "avg_ai_confidence": round(float(avg_conf), 3),
        }
    }

