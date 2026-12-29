"""Commercial subscription lifecycle, checkout settlement, calm cancellation, and restore."""

from __future__ import annotations

import hmac
from datetime import datetime, timedelta
from typing import Any, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import AuditLog, record_audit
from app.modules.identity.models import User
from app.modules.platform.billing_plans import (
    PLANS_CATALOG,
    get_discount_metadata,
    get_plan_record,
    get_user_effective_entitlements,
    revoke_entitlements_for_source,
    serialize_entitlement_rows,
    sync_subscription_entitlements,
)
from app.modules.platform.billing_provider import (
    CheckoutSessionRequest,
    RazorpayBillingProvider,
    RevenueCatBillingProvider,
    SandboxBillingProvider,
    get_billing_provider,
    sign_sandbox_confirm_token,
)
from app.modules.platform.models import PaymentTransaction, Subscription
from app.modules.platform.models_billing import PaymentEvent


def _expire_if_past_due(db: Session, sub: Subscription) -> None:
    now = utcnow()
    grace_end, period_end = ensure_utc(sub.grace_period_end), ensure_utc(sub.current_period_end)
    grace_lapsed = sub.status == "grace_period" and grace_end is not None and grace_end <= now
    cancel_lapsed = sub.cancel_at_period_end and period_end is not None and period_end <= now and sub.plan_code != "free"
    if not (grace_lapsed or cancel_lapsed):
        return
    revoke_entitlements_for_source(db, sub.user_id, None, commit=False)
    sub.status, sub.plan_code, sub.price_inr = "expired", "free", 0
    sub.billing_period, sub.cancel_at_period_end, sub.grace_period_end = "forever", False, None
    sub.entitlements = dict(PLANS_CATALOG["free"]["entitlements"])
    db.commit()
    db.refresh(sub)


def get_or_create_subscription(db: Session, user: User) -> Subscription:
    """Return user's subscription row, defaulting to Free tier and expiring lapsed terms."""
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if sub is None:
        sub = Subscription(
            user_id=user.id, plan_code="free", provider="internal", billing_period="forever",
            status="active", price_inr=0, entitlements=dict(PLANS_CATALOG["free"]["entitlements"]),
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
        return sub
    _expire_if_past_due(db, sub)
    return sub


def serialize_subscription_state(db: Session, sub: Subscription) -> dict[str, Any]:
    """Serialize Subscription with live DB Entitlement rows, grace status, and active provider."""
    grace_warning = (
        "Payment issue detected; convenience perks stay active during your 5-day grace period."
        if sub.status == "grace_period" else None
    )
    return {
        "plan_code": sub.plan_code, "provider": sub.provider, "provider_subscription_id": sub.provider_subscription_id,
        "billing_period": sub.billing_period, "status": sub.status, "price_inr": sub.price_inr,
        "price_paise": sub.price_inr * 100, "entitlements": get_user_effective_entitlements(db, sub.user_id),
        "server_entitlements": serialize_entitlement_rows(db, sub.user_id),
        "cancel_at_period_end": bool(sub.cancel_at_period_end),
        "grace_period_end": format_utc_iso(sub.grace_period_end), "trial_end": format_utc_iso(sub.trial_end),
        "started_at": format_utc_iso(sub.started_at), "current_period_end": format_utc_iso(sub.current_period_end),
        "active_billing_provider": get_settings().billing_provider,
        "is_grace_period": sub.status == "grace_period", "grace_warning": grace_warning,
    }


def activate_subscription(
    db: Session, *, user_id: str, plan_code: str, provider: str, payment_id: str,
    order_id: str | None = None, amount_paise: int | None = None, currency: str = "INR",
    provider_subscription_id: str | None = None, provider_customer_id: str | None = None,
    period_end_override: datetime | None = None, commit: bool = True,
) -> Subscription:
    """Activate or renew a subscription tier, record PaymentTransaction, and sync Entitlements."""
    plan = get_plan_record(db, plan_code)
    effective_paise = amount_paise if amount_paise is not None else plan.price_paise
    now = utcnow()
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))
    if sub is None:
        sub = Subscription(user_id=user_id, started_at=now)
        db.add(sub)
    days = 365 if plan.billing_period == "annual" else 30
    sub.plan_code, sub.provider, sub.billing_period = plan.code, provider, plan.billing_period
    sub.status, sub.price_inr, sub.entitlements = "active", effective_paise // 100, dict(plan.entitlements_json)
    sub.cancel_at_period_end, sub.grace_period_end, sub.started_at = False, None, sub.started_at or now
    if provider_subscription_id:
        sub.provider_subscription_id = provider_subscription_id
    if provider_customer_id:
        sub.provider_customer_id = provider_customer_id
    sub.current_period_end = ensure_utc(period_end_override) or (now + timedelta(days=days))
    db.flush()

    if not db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == payment_id)):
        db.add(PaymentTransaction(
            user_id=user_id, provider=provider, provider_payment_id=payment_id, order_id=order_id,
            plan_code=plan.code, amount_inr=effective_paise // 100, currency=currency,
            gross_amount_paise=effective_paise, tax_amount_paise=0, net_amount_paise=effective_paise,
            reference_type="subscription", reference_id=sub.id, status="captured",
        ))
    sync_subscription_entitlements(db, user_id, plan.code, "active", provider, sub.current_period_end, commit=False)
    if commit:
        db.commit()
        db.refresh(sub)
    return sub


def _discounted_paise(base_paise: int, discount_tier: str) -> int:
    if discount_tier != "student" or base_paise <= 0:
        return base_paise
    return base_paise * (10_000 - get_discount_metadata().student_discount_bps) // 10_000


def _ensure_checkout_enabled(db: Session) -> None:
    if not is_enabled(db, "billing_checkout", default=True):
        raise VitalAppError(status_code=403, error_code="billing_checkout_disabled", title="Checkout Disabled", detail="Billing checkout is currently disabled.")


def initiate_checkout(
    db: Session, *, user: User, plan_code: str, provider_override: str | None = None,
    discount_tier: str = "none", idempotency_key: str, complete_sandbox_now: bool = False,
) -> dict[str, Any]:
    """Create a multi-rail checkout session (and optionally settle immediately in sandbox)."""
    _ensure_checkout_enabled(db)
    plan = get_plan_record(db, plan_code)
    if plan.price_paise <= 0:
        raise VitalAppError(status_code=400, error_code="free_plan_no_checkout", title="Free Plan Requires No Checkout", detail="Free membership is always active without payment.")
    amount_paise, provider = _discounted_paise(plan.price_paise, discount_tier), get_billing_provider(provider_override)
    if complete_sandbox_now and not provider.is_sandbox:
        raise VitalAppError(status_code=400, error_code="sandbox_settlement_requires_sandbox", title="Sandbox Required", detail="complete_sandbox_now is only available in sandbox billing mode.")
    session = provider.create_checkout_session(CheckoutSessionRequest(
        user_id=user.id, plan_code=plan.code, amount_paise=amount_paise, currency=plan.currency,
        billing_period=plan.billing_period, idempotency_key=idempotency_key, provider_product_id=plan.provider_product_id,
    ))
    record_audit(db, actor_user_id=user.id, action="SUBSCRIPTION_CHECKOUT_INITIATED", target_type="subscription", target_id=user.id, details={"order_id": session.order_id, "provider": session.provider, "plan_code": plan.code, "amount_paise": amount_paise, "is_sandbox": session.is_sandbox})
    if complete_sandbox_now:
        settled = confirm_checkout(
            db, user=user, order_id=session.order_id, plan_code=plan.code,
            confirm_token=str(session.checkout_payload.get("sandbox_confirm_token", "")),
            provider_override="sandbox", discount_tier=discount_tier,
        )
        return {"settled": True, "provider": session.provider, "is_sandbox": True, "order_id": session.order_id, "session_id": session.session_id, "amount_paise": amount_paise, "currency": session.currency, "checkout_payload": session.checkout_payload, "subscription": settled["subscription"]}
    db.commit()
    return {"settled": False, "provider": session.provider, "is_sandbox": session.is_sandbox, "order_id": session.order_id, "session_id": session.session_id, "plan_code": plan.code, "amount_paise": amount_paise, "currency": session.currency, "checkout_payload": session.checkout_payload}


def confirm_checkout(
    db: Session, *, user: User, order_id: str, plan_code: str, payment_id: str | None = None,
    signature: str | None = None, confirm_token: str | None = None, provider_override: str | None = None, discount_tier: str = "none",
) -> dict[str, Any]:
    """Confirm and settle a sandbox or Razorpay checkout idempotently via PaymentEvent."""
    _ensure_checkout_enabled(db)
    plan = get_plan_record(db, plan_code)
    amount_paise, provider = _discounted_paise(plan.price_paise, discount_tier), get_billing_provider(provider_override)
    match provider:
        case SandboxBillingProvider():
            expected_tok = sign_sandbox_confirm_token(secret_key=get_settings().secret_key, user_id=user.id, plan_code=plan.code, order_id=order_id, amount_paise=amount_paise)
            if confirm_token is not None:
                if not hmac.compare_digest(confirm_token, expected_tok):
                    raise VitalAppError(status_code=401, error_code="invalid_sandbox_token", title="Invalid Sandbox Token", detail="Sandbox confirmation token mismatch.")
            elif not any(a.details.get("order_id") == order_id for a in db.scalars(select(AuditLog).where(AuditLog.actor_user_id == user.id, AuditLog.action == "SUBSCRIPTION_CHECKOUT_INITIATED")).all()):
                raise VitalAppError(status_code=404, error_code="checkout_order_not_found", title="Checkout Order Not Found", detail="No matching sandbox checkout order found.")
            event_id, resolved_pay_id = f"evt_sbx_{order_id}", payment_id or f"pay_sbx_{order_id.removeprefix('order_sbx_')}"
        case RazorpayBillingProvider():
            if not payment_id or not signature or not provider.verify_payment_signature(order_id=order_id, payment_id=payment_id, signature=signature):
                raise VitalAppError(status_code=401, error_code="invalid_payment_signature", title="Invalid Payment Signature", detail="Razorpay payment signature verification failed.")
            event_id, resolved_pay_id = f"evt_rzp_confirm_{payment_id}", payment_id
        case RevenueCatBillingProvider():
            raise VitalAppError(status_code=400, error_code="use_webhook_for_iap", title="IAP Webhook Required", detail="RevenueCat purchases settle via store billing webhooks.")
        case unreachable:
            assert_never(unreachable)

    if db.scalar(select(PaymentEvent).where(PaymentEvent.external_event_id == event_id)):
        return {"settled": True, "already_processed": True, "event_id": event_id, "is_sandbox": provider.is_sandbox, "subscription": serialize_subscription_state(db, get_or_create_subscription(db, user))}

    sub = activate_subscription(db, user_id=user.id, plan_code=plan.code, provider=provider.provider_name, payment_id=resolved_pay_id, order_id=order_id, amount_paise=amount_paise, currency=plan.currency, commit=False)
    db.add(PaymentEvent(user_id=user.id, provider=provider.provider_name, external_event_id=event_id, event_type="checkout.confirmed", reference_type="subscription", reference_id=sub.id, amount_paise=amount_paise, currency=plan.currency, status="processed", payload_json={"order_id": order_id, "payment_id": resolved_pay_id, "plan_code": plan.code, "is_sandbox": provider.is_sandbox}))
    record_audit(db, actor_user_id=user.id, action="SUBSCRIPTION_ACTIVATED", target_type="subscription", target_id=sub.id, details={"provider": provider.provider_name, "plan_code": plan.code, "order_id": order_id, "is_sandbox": provider.is_sandbox})
    db.commit()
    db.refresh(sub)
    return {"settled": True, "already_processed": False, "event_id": event_id, "is_sandbox": provider.is_sandbox, "subscription": serialize_subscription_state(db, sub)}


def cancel_subscription(db: Session, *, user: User, confirm: bool = True, reason: str | None = None) -> dict[str, Any]:
    """Perform non-coercive 2-tap calm cancel setting cancel_at_period_end=True."""
    sub = get_or_create_subscription(db, user)
    if sub.plan_code == "free" or sub.status in {"expired", "refunded"}:
        raise VitalAppError(status_code=400, error_code="no_active_paid_subscription", title="No Active Paid Membership", detail="Core Free membership has no recurring billing to cancel.")
    if not confirm:
        return {"step": "confirm_required", "cancel_at_period_end": bool(sub.cancel_at_period_end), "current_period_end": format_utc_iso(sub.current_period_end), "message": "Your convenience perks remain active until period end, and core health tracking stays free forever."}
    sub.cancel_at_period_end = True
    record_audit(db, actor_user_id=user.id, action="SUBSCRIPTION_CANCEL_REQUESTED", target_type="subscription", target_id=sub.id, details={"plan_code": sub.plan_code, "current_period_end": format_utc_iso(sub.current_period_end), "reason": reason})
    db.commit()
    db.refresh(sub)
    return {"step": "cancelled_at_period_end", **serialize_subscription_state(db, sub)}


def restore_subscription(db: Session, *, user: User) -> dict[str, Any]:
    """Restore active non-expired paid subscription and re-sync server Entitlement rows."""
    sub, now = get_or_create_subscription(db, user), utcnow()
    period_end = ensure_utc(sub.current_period_end)
    restorable = sub.plan_code != "free" and sub.status not in {"expired", "refunded"} and (period_end is None or period_end > now)
    if not restorable:
        sync_subscription_entitlements(db, user.id, "free", "active", "internal", None, commit=True)
        return {"restored": False, **serialize_subscription_state(db, sub)}
    if sub.status == "cancelled" or sub.cancel_at_period_end:
        sub.status = "active" if sub.status == "cancelled" else sub.status
        sub.cancel_at_period_end = False
    exp = sub.grace_period_end if sub.status == "grace_period" else sub.current_period_end
    sync_subscription_entitlements(db, user.id, sub.plan_code, sub.status, sub.provider, exp, commit=False)
    record_audit(db, actor_user_id=user.id, action="SUBSCRIPTION_RESTORED", target_type="subscription", target_id=sub.id, details={"plan_code": sub.plan_code, "provider": sub.provider})
    db.commit()
    db.refresh(sub)
    return {"restored": True, **serialize_subscription_state(db, sub)}
