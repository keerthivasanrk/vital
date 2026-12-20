"""Service layer for Commercial Subscriptions, Webhooks, DPDP Export/Deletion, and Admin Observability."""

from datetime import timedelta
import hashlib
import hmac
import json

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.outbox import record_audit
from app.core.storage import storage
from app.modules.coach.models import CoachMemory, CoachMessage
from app.modules.fitness.models import WorkoutSession
from app.modules.gamification.models import XpLedger
from app.modules.health.models import HealthMeasurement
from app.modules.identity.models import RefreshToken, User, UserPreference, UserProfile
from app.modules.nutrition.models import Meal
from app.modules.platform.models import (
    AccountDeletionJob,
    DataExportJob,
    Notification,
    PaymentTransaction,
    Subscription,
    WebhookEvent,
)
from app.modules.social.models import Post, Report
from app.modules.verification.models import ActivityEvidence, VerificationResult

PLANS_CATALOG: dict[str, dict] = {
    "free": {
        "name": "Free",
        "price_inr": 0,
        "billing_period": "forever",
        "entitlements": {
            "ai_food_scans_per_day": 3,
            "advanced_meal_customization": False,
            "advanced_health_analytics": False,
            "ai_coach_unlimited": False,
        },
    },
    "plus": {
        "name": "Plus Monthly",
        "price_inr": 99,
        "billing_period": "monthly",
        "entitlements": {
            "ai_food_scans_per_day": 25,
            "advanced_meal_customization": True,
            "advanced_health_analytics": True,
            "ai_coach_unlimited": False,
        },
    },
    "pro": {
        "name": "Pro Monthly",
        "price_inr": 199,
        "billing_period": "monthly",
        "entitlements": {
            "ai_food_scans_per_day": 100,
            "advanced_meal_customization": True,
            "advanced_health_analytics": True,
            "ai_coach_unlimited": True,
        },
    },
    "plus_annual": {
        "name": "Plus Annual",
        "price_inr": 799,
        "billing_period": "annual",
        "entitlements": {
            "ai_food_scans_per_day": 30,
            "advanced_meal_customization": True,
            "advanced_health_analytics": True,
            "ai_coach_unlimited": False,
        },
    },
}


def get_or_create_subscription(db: Session, user: User) -> Subscription:
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if not sub:
        sub = Subscription(
            user_id=user.id,
            plan_code="free",
            provider="internal",
            status="active",
            price_inr=0,
            entitlements=PLANS_CATALOG["free"]["entitlements"],
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
    return sub


def activate_subscription(
    db: Session, *, user_id: str, plan_code: str, provider: str, payment_id: str
) -> Subscription:
    if plan_code not in PLANS_CATALOG:
        raise HTTPException(status_code=400, detail="Unsupported plan_code")
    plan = PLANS_CATALOG[plan_code]
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))
    if not sub:
        sub = Subscription(user_id=user_id)
        db.add(sub)

    days = 365 if plan["billing_period"] == "annual" else 30
    sub.plan_code = plan_code
    sub.provider = provider
    sub.status = "active"
    sub.price_inr = plan["price_inr"]
    sub.entitlements = plan["entitlements"]
    sub.current_period_end = utcnow() + timedelta(days=days)

    if not db.scalar(
        select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == payment_id)
    ):
        db.add(
            PaymentTransaction(
                user_id=user_id,
                provider=provider,
                provider_payment_id=payment_id,
                plan_code=plan_code,
                amount_inr=plan["price_inr"],
                status="captured",
            )
        )
    db.commit()
    db.refresh(sub)
    return sub


def process_razorpay_webhook(db: Session, *, raw_body: bytes, signature: str, payload: dict) -> dict:
    settings = get_settings()
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise HTTPException(status_code=401, detail="Invalid Razorpay webhook signature")

    event_id = payload.get("event_id") or hashlib.sha256(raw_body).hexdigest()[:32]
    if db.scalar(select(WebhookEvent).where(WebhookEvent.external_event_id == event_id)):
        return {"status": "already_processed", "event_id": event_id}

    db.add(
        WebhookEvent(
            provider="razorpay",
            external_event_id=event_id,
            event_type=payload.get("event", "payment.captured"),
            payload=payload,
        )
    )
    user_id = payload.get("user_id")
    plan_code = payload.get("plan_code", "plus")
    payment_id = payload.get("payment_id") or event_id
    if user_id:
        activate_subscription(
            db, user_id=user_id, plan_code=plan_code, provider="razorpay", payment_id=payment_id
        )
    else:
        db.commit()
    return {"status": "processed", "event_id": event_id}


def export_user_data(db: Session, user: User) -> dict:
    """Compile DPDP portable data export for the authenticated user."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    measurements = db.scalars(
        select(HealthMeasurement).where(HealthMeasurement.user_id == user.id)
    ).all()
    meals = db.scalars(select(Meal).where(Meal.user_id == user.id)).all()
    workouts = db.scalars(select(WorkoutSession).where(WorkoutSession.user_id == user.id)).all()
    xp_rows = db.scalars(select(XpLedger).where(XpLedger.user_id == user.id)).all()

    bundle = {
        "user": {"id": user.id, "email": user.email, "phone": user.phone, "created_at": str(user.created_at)},
        "profile": (
            {
                "display_name": profile.display_name,
                "username": profile.username,
                "date_of_birth": str(profile.date_of_birth) if profile.date_of_birth else None,
                "biological_sex": profile.biological_sex,
                "height_cm": profile.height_cm,
                "country": profile.country,
                "location_city": profile.location_city,
                "preferred_language": profile.preferred_language,
                "timezone": profile.timezone,
                "bio": profile.bio,
                "fitness_interests": profile.fitness_interests,
                "highlighted_achievements": profile.highlighted_achievements,
            }
            if profile
            else None
        ),
        "measurements": [
            {
                "id": m.id,
                "weight_kg": m.weight_kg,
                "height_cm": m.height_cm,
                "waist_cm": m.waist_cm,
                "body_fat_pct": m.body_fat_pct,
                "muscle_mass_kg": m.muscle_mass_kg,
                "activity_level": m.activity_level,
                "measurement_source": m.measurement_source,
                "recorded_at": m.recorded_at.isoformat(),
            }
            for m in measurements
        ],
        "meals": [
            {
                "id": m.id,
                "meal_type": m.meal_type,
                "input_method": m.input_method,
                "cooking_richness": m.cooking_richness,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "total_carbs_g": m.total_carbs_g,
                "total_fat_g": m.total_fat_g,
                "total_fibre_g": m.total_fibre_g,
                "logged_at": m.logged_at.isoformat(),
            }
            for m in meals
        ],
        "workouts": [
            {
                "id": w.id,
                "scheduled_date": str(w.scheduled_date),
                "title": w.title,
                "training_style": w.training_style,
                "status": w.status,
                "planned_exercises": w.planned_exercises,
                "started_at": w.started_at.isoformat() if w.started_at else None,
                "completed_at": w.completed_at.isoformat() if w.completed_at else None,
            }
            for w in workouts
        ],
        "xp_ledger": [
            {
                "id": x.id,
                "activity_code": x.activity_code,
                "source_event_key": x.source_event_key,
                "xp_amount": x.xp_amount,
                "evidence_id": x.evidence_id,
                "created_at": x.created_at.isoformat(),
            }
            for x in xp_rows
        ],
        "measurements_count": len(measurements),
        "meals_count": len(meals),
        "workouts_count": len(workouts),
        "xp_transactions_count": len(xp_rows),
    }
    job = DataExportJob(user_id=user.id, status="completed", export_payload=bundle)
    db.add(job)
    record_audit(
        db,
        actor_user_id=user.id,
        action="DPDP_DATA_EXPORT",
        target_type="user",
        target_id=user.id,
    )
    db.commit()
    return {"export_job_id": job.id, "status": job.status, "data": bundle}


def delete_user_account_dpdp(db: Session, user: User, reason: str | None = None) -> dict:
    """DPDP Act account deletion: purge user PII across tables, delete evidence objects, and deactivate account."""
    now = utcnow()
    ev_rows = db.scalars(select(ActivityEvidence).where(ActivityEvidence.user_id == user.id)).all()
    ev_ids = [ev.id for ev in ev_rows]
    for ev in ev_rows:
        storage.delete_object(bucket=ev.storage_bucket, key=ev.storage_key)

    if ev_ids:
        db.execute(delete(VerificationResult).where(VerificationResult.evidence_id.in_(ev_ids)))
    db.execute(delete(ActivityEvidence).where(ActivityEvidence.user_id == user.id))

    for meal in db.scalars(select(Meal).where(Meal.user_id == user.id)).all():
        db.delete(meal)

    for model in (
        UserProfile,
        UserPreference,
        HealthMeasurement,
        CoachMessage,
        CoachMemory,
        DataExportJob,
        RefreshToken,
    ):
        db.execute(delete(model).where(model.user_id == user.id))

    db.expire(user, ["profile", "preferences"])
    user.is_active = False
    user.deleted_at = now
    user.email = f"deleted_{user.id}@deleted.vital.local" if user.email else None
    user.phone = None

    job = AccountDeletionJob(user_id=user.id, status="completed", reason=reason)
    db.add(job)
    record_audit(
        db,
        actor_user_id=user.id,
        action="DPDP_ACCOUNT_DELETED",
        target_type="user",
        target_id=user.id,
        details={"reason": reason},
    )
    db.commit()
    return {"deletion_job_id": job.id, "status": "completed"}


def get_admin_overview(db: Session) -> dict:
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_users = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    total_meals = db.scalar(select(func.count(Meal.id))) or 0
    total_workouts = db.scalar(select(func.count(WorkoutSession.id))) or 0
    total_posts = db.scalar(select(func.count(Post.id))) or 0
    open_reports = db.scalar(select(func.count(Report.id)).where(Report.status == "open")) or 0
    review_queue = db.scalar(
        select(func.count(ActivityEvidence.id)).where(ActivityEvidence.status == "review_required")
    ) or 0
    paid_subs = db.scalar(
        select(func.count(Subscription.id)).where(Subscription.plan_code != "free", Subscription.status == "active")
    ) or 0
    total_mrr_inr = db.scalar(
        select(func.coalesce(func.sum(Subscription.price_inr), 0)).where(Subscription.status == "active")
    ) or 0

    return {
        "users": {"total": total_users, "active": active_users},
        "engagement": {"meals_logged": total_meals, "workouts_total": total_workouts, "posts": total_posts},
        "moderation": {"open_reports": open_reports, "evidence_review_queue": review_queue},
        "commercial": {"paid_subscriptions": paid_subs, "estimated_mrr_inr": total_mrr_inr},
    }


def review_evidence_admin(
    db: Session, *, admin_user: User, evidence_id: str, decision: str, reason: str
) -> dict:
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    if decision not in {"evidence_accepted", "rejected"}:
        raise HTTPException(status_code=400, detail="Decision must be evidence_accepted or rejected")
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

