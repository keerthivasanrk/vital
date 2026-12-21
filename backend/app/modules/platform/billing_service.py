"""Commercial subscription management, Razorpay, and RevenueCat webhook handlers."""

import hashlib
import hmac
import json
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.platform.models import PaymentTransaction, Subscription, WebhookEvent

PLANS_CATALOG: dict[str, dict[str, Any]] = {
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
    """Return user's subscription row, defaulting to Free tier."""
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
    """Activate a subscription tier and record an idempotent payment transaction."""
    if plan_code not in PLANS_CATALOG:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_plan_code",
            title="Unsupported Plan",
            detail=f"Unsupported plan_code: {plan_code}",
        )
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


def process_razorpay_webhook(
    db: Session, *, raw_body: bytes, signature: str, payload: dict[str, Any]
) -> dict[str, str]:
    """Verify Razorpay HMAC signature and apply subscription activation idempotently."""
    settings = get_settings()
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    if not signature or not hmac.compare_digest(expected, signature):
        raise VitalAppError(
            status_code=401,
            error_code="invalid_webhook_signature",
            title="Invalid Webhook Signature",
            detail="Invalid Razorpay webhook signature.",
        )

    event_id = str(payload.get("event_id") or hashlib.sha256(raw_body).hexdigest()[:32])
    if db.scalar(select(WebhookEvent).where(WebhookEvent.external_event_id == event_id)):
        return {"status": "already_processed", "event_id": event_id}

    db.add(
        WebhookEvent(
            provider="razorpay",
            external_event_id=event_id,
            event_type=str(payload.get("event", "payment.captured")),
            payload=payload,
        )
    )
    user_id = payload.get("user_id")
    plan_code = str(payload.get("plan_code", "plus"))
    payment_id = str(payload.get("payment_id") or event_id)
    if isinstance(user_id, str) and user_id:
        activate_subscription(
            db, user_id=user_id, plan_code=plan_code, provider="razorpay", payment_id=payment_id
        )
    else:
        db.commit()
    return {"status": "processed", "event_id": event_id}


def _map_revenuecat_plan_code(raw_product_id: str) -> str:
    lowered = raw_product_id.strip().lower()
    if lowered in PLANS_CATALOG:
        return lowered
    if "annual" in lowered:
        return "plus_annual"
    if "pro" in lowered:
        return "pro"
    if "plus" in lowered:
        return "plus"
    return "free"


def process_revenuecat_webhook(
    db: Session, *, authorization: str, payload: dict[str, Any]
) -> dict[str, str]:
    """Verify RevenueCat Authorization header and process subscription events idempotently."""
    expected_secret = get_settings().revenuecat_webhook_auth
    provided = authorization.strip()
    is_valid = bool(provided) and (
        hmac.compare_digest(provided, expected_secret)
        or hmac.compare_digest(provided, f"Bearer {expected_secret}")
    )
    if not is_valid:
        raise VitalAppError(
            status_code=401,
            error_code="invalid_webhook_auth",
            title="Invalid Webhook Authorization",
            detail="Invalid RevenueCat webhook Authorization header.",
        )

    raw_event = payload.get("event")
    event: dict[str, Any] = raw_event if isinstance(raw_event, dict) else payload
    raw_id = event.get("id") or payload.get("event_id")
    if isinstance(raw_id, str) and raw_id.strip():
        event_id = raw_id.strip()
    else:
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
        event_id = hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:32]

    if db.scalar(select(WebhookEvent).where(WebhookEvent.external_event_id == event_id)):
        return {"status": "already_processed", "event_id": event_id}

    event_type = str(event.get("type") or payload.get("event_type") or "INITIAL_PURCHASE").upper()
    db.add(
        WebhookEvent(
            provider="revenuecat",
            external_event_id=event_id,
            event_type=event_type,
            payload=payload,
        )
    )

    user_id = event.get("app_user_id") or event.get("user_id") or payload.get("user_id")
    product_id = str(event.get("product_id") or event.get("plan_code") or "plus")
    plan_code = _map_revenuecat_plan_code(product_id)

    if isinstance(user_id, str) and user_id:
        if event_type in {"CANCELLATION", "EXPIRATION"}:
            sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))
            if sub:
                sub.status = "cancelled" if event_type == "CANCELLATION" else "expired"
                if event_type == "EXPIRATION":
                    sub.plan_code = "free"
                    sub.price_inr = 0
                    sub.entitlements = PLANS_CATALOG["free"]["entitlements"]
            record_audit(
                db,
                actor_user_id=user_id,
                action="REVENUECAT_SUBSCRIPTION_UPDATED",
                target_type="subscription",
                target_id=user_id,
                details={"event_type": event_type, "event_id": event_id},
            )
            db.commit()
        else:
            activate_subscription(
                db,
                user_id=user_id,
                plan_code=plan_code,
                provider="revenuecat",
                payment_id=f"rc_{event_id}",
            )
    else:
        db.commit()

    return {"status": "processed", "event_id": event_id}
