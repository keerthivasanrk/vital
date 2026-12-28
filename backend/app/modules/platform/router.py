"""API routes for Notifications, Subscriptions/Webhooks, and DPDP Privacy Workflows."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.identity.consents import list_user_consents, upsert_consent
from app.modules.identity.models import User
from app.modules.identity.schemas import ConsentUpdateRequest
from app.modules.platform import service
from app.modules.platform.admin_routes import admin_router, platform_router
from app.modules.platform.models import Notification
from app.modules.platform.notification_preferences_service import serialize_notification
from app.modules.platform.notification_routes_v2 import notifications_v2_router

__all__ = [
    "admin_router",
    "notifications_router",
    "platform_router",
    "privacy_router",
    "subscriptions_router",
    "webhooks_router",
]

notifications_router = APIRouter(prefix="/notifications", tags=["notifications"])
notifications_router.include_router(notifications_v2_router)
subscriptions_router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])
privacy_router = APIRouter(prefix="/privacy", tags=["privacy-dpdp"])
webhooks_router = APIRouter(prefix="/webhooks", tags=["webhooks"])


class SubscribeRequest(BaseModel):
    plan_code: Literal["free", "plus", "pro", "plus_annual"]
    provider: Literal["razorpay", "revenuecat", "internal"] = "razorpay"
    payment_id: str = Field(min_length=3, max_length=128)


@notifications_router.get("")
def list_notifications(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(desc(Notification.delivered_at))
        .limit(50)
    ).all()
    return [serialize_notification(row) for row in rows]


@subscriptions_router.get("/plans")
def list_plans() -> dict[str, Any]:
    return {"plans": service.PLANS_CATALOG}


@subscriptions_router.get("/me")
def my_subscription(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    sub = service.get_or_create_subscription(db, user)
    return {
        "plan_code": sub.plan_code,
        "provider": sub.provider,
        "status": sub.status,
        "price_inr": sub.price_inr,
        "entitlements": sub.entitlements,
        "current_period_end": format_utc_iso(sub.current_period_end),
    }


@subscriptions_router.post("/activate")
def activate_plan(
    payload: SubscribeRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not is_enabled(db, "self_serve_plan_activation", default=False):
        raise VitalAppError(
            status_code=403,
            error_code="self_serve_plan_activation_disabled",
            title="Self-Serve Activation Disabled",
            detail="Self-serve plan activation is disabled; subscriptions activate via verified billing webhooks.",
        )

    def _activate() -> dict[str, Any]:
        sub = service.activate_subscription(
            db,
            user_id=user.id,
            plan_code=payload.plan_code,
            provider=payload.provider,
            payment_id=payload.payment_id,
        )
        return {
            "plan_code": sub.plan_code,
            "provider": sub.provider,
            "status": sub.status,
            "entitlements": sub.entitlements,
            "current_period_end": format_utc_iso(sub.current_period_end),
        }

    return execute_idempotent(
        db,
        user_id=user.id,
        scope="subscriptions:activate",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=_activate,
    )


@webhooks_router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    raw_body = await request.body()
    payload = await request.json()
    return service.process_razorpay_webhook(
        db, raw_body=raw_body, signature=x_razorpay_signature, payload=payload
    )


@webhooks_router.post("/revenuecat")
async def revenuecat_webhook(
    request: Request,
    authorization: str = Header(default=""),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    payload = await request.json()
    return service.process_revenuecat_webhook(
        db, authorization=authorization, payload=payload
    )


@privacy_router.get("/consents")
def privacy_list_consents(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    return list_user_consents(db, user.id)


@privacy_router.put("/consents")
def privacy_update_consent(
    payload: ConsentUpdateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    def _apply() -> dict[str, Any]:
        row = upsert_consent(db, user, payload)
        return {
            "consent_type": row.consent_type,
            "policy_version": row.policy_version,
            "granted": row.granted,
            "granted_at": format_utc_iso(row.granted_at),
            "revoked_at": format_utc_iso(row.revoked_at),
        }

    return execute_idempotent(
        db,
        user_id=user.id,
        scope="privacy:consents",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=_apply,
    )


@privacy_router.post("/export")
def request_export(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.export_user_data(db, user)


@privacy_router.delete("/account")
def delete_account(
    reason: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return service.delete_user_account_dpdp(db, user, reason=reason)
