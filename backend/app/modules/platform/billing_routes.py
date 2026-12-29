"""API routes for memberships, entitlements, checkout, calm cancel/restore, and billing webhooks."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Body, Depends, Header, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db, new_uuid
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.platform import billing_plans, billing_service, billing_webhooks

subscriptions_router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])
webhooks_router = APIRouter(prefix="/webhooks", tags=["webhooks"])


class SubscribeRequest(BaseModel):
    plan_code: Literal["free", "plus", "pro", "plus_annual"]
    provider: Literal["razorpay", "revenuecat", "internal"] = "razorpay"
    payment_id: str = Field(min_length=3, max_length=128)


class CheckoutRequest(BaseModel):
    plan_code: Literal["free", "plus", "pro", "plus_annual"]
    provider: Literal["sandbox", "razorpay", "revenuecat"] | None = None
    discount_tier: Literal["none", "student"] = "none"
    complete_sandbox_now: bool = False


class CheckoutConfirmRequest(BaseModel):
    order_id: str = Field(min_length=3, max_length=128)
    plan_code: Literal["plus", "pro", "plus_annual"]
    payment_id: str | None = Field(default=None, max_length=128)
    signature: str | None = Field(default=None, max_length=256)
    confirm_token: str | None = Field(default=None, max_length=128)
    provider: Literal["sandbox", "razorpay"] | None = None
    discount_tier: Literal["none", "student"] = "none"


class CancelSubscriptionRequest(BaseModel):
    confirm: bool = True
    reason: str | None = Field(default=None, max_length=240)


@subscriptions_router.get("/plans")
def list_plans(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return DB-seeded Plan list and backward-compatible plans dictionary."""
    plans = billing_plans.seed_default_plans(db)
    serialized = [billing_plans.serialize_plan(p) for p in plans]
    return {"plans": {item["code"]: item for item in serialized}, "items": serialized}


@subscriptions_router.get("/me")
def my_subscription(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Return active subscription state, server entitlements, grace period, and billing rail."""
    sub = billing_service.get_or_create_subscription(db, user)
    return billing_service.serialize_subscription_state(db, sub)


@subscriptions_router.get("/entitlements")
def my_entitlements(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Return canonical server-resolved entitlements and active DB Entitlement records."""
    sub = billing_service.get_or_create_subscription(db, user)
    return {
        "user_id": user.id,
        "plan_code": sub.plan_code,
        "status": sub.status,
        "cancel_at_period_end": bool(sub.cancel_at_period_end),
        "grace_period_end": format_utc_iso(sub.grace_period_end),
        "core_health_tracking_free": True,
        "effective": billing_plans.get_user_effective_entitlements(db, user.id),
        "entitlements": billing_plans.serialize_entitlement_rows(db, user.id),
    }


@subscriptions_router.post("/checkout")
def checkout_subscription(
    payload: CheckoutRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Initiate multi-rail subscription checkout idempotently (gated by billing_checkout flag)."""
    effective_key = idempotency_key or new_uuid()
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="subscriptions:checkout",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: billing_service.initiate_checkout(
            db,
            user=user,
            plan_code=payload.plan_code,
            provider_override=payload.provider,
            discount_tier=payload.discount_tier,
            idempotency_key=effective_key,
            complete_sandbox_now=payload.complete_sandbox_now,
        ),
    )


@subscriptions_router.post("/checkout/confirm")
def confirm_subscription_checkout(
    payload: CheckoutConfirmRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Confirm and settle a sandbox or Razorpay checkout session idempotently."""
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="subscriptions:checkout_confirm",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: billing_service.confirm_checkout(
            db,
            user=user,
            order_id=payload.order_id,
            plan_code=payload.plan_code,
            payment_id=payload.payment_id,
            signature=payload.signature,
            confirm_token=payload.confirm_token,
            provider_override=payload.provider,
            discount_tier=payload.discount_tier,
        ),
    )


@subscriptions_router.post("/cancel")
def cancel_my_subscription(
    payload: CancelSubscriptionRequest | None = Body(default=None),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Calm 2-tap cancellation preserving access through current_period_end."""
    req = payload or CancelSubscriptionRequest()
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="subscriptions:cancel",
        idempotency_key=idempotency_key,
        payload=req,
        fn=lambda: billing_service.cancel_subscription(db, user=user, confirm=req.confirm, reason=req.reason),
    )


@subscriptions_router.post("/restore")
def restore_my_subscription(
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Idempotently restore an active non-expired paid subscription and sync entitlements."""
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="subscriptions:restore",
        idempotency_key=idempotency_key,
        payload={},
        fn=lambda: billing_service.restore_subscription(db, user=user),
    )


@subscriptions_router.post("/activate")
def activate_plan(
    payload: SubscribeRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Explicitly gated dev-test self-serve plan activation."""
    if not is_enabled(db, "self_serve_plan_activation", default=False):
        raise VitalAppError(
            status_code=403,
            error_code="self_serve_plan_activation_disabled",
            title="Self-Serve Activation Disabled",
            detail="Self-serve plan activation is disabled; subscriptions activate via verified billing webhooks.",
        )

    def _activate() -> dict[str, Any]:
        sub = billing_service.activate_subscription(
            db, user_id=user.id, plan_code=payload.plan_code, provider=payload.provider, payment_id=payload.payment_id
        )
        return billing_service.serialize_subscription_state(db, sub)

    return execute_idempotent(
        db, user_id=user.id, scope="subscriptions:activate", idempotency_key=idempotency_key, payload=payload, fn=_activate
    )


@webhooks_router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Verify and process Razorpay webhook events idempotently."""
    raw_body = await request.body()
    payload = await request.json()
    return billing_webhooks.process_razorpay_webhook(
        db, raw_body=raw_body, signature=x_razorpay_signature, payload=payload
    )


@webhooks_router.post("/revenuecat")
async def revenuecat_webhook(
    request: Request,
    authorization: str = Header(default=""),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Verify and process RevenueCat webhook events idempotently."""
    payload = await request.json()
    return billing_webhooks.process_revenuecat_webhook(db, authorization=authorization, payload=payload)
