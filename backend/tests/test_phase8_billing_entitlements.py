"""Phase 8 Stage B1 tests: DB plans, BillingProvider, Entitlements, replay-safe webhooks, cancel/restore, annual MRR."""

import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import VitalAppError, register_exception_handlers
from app.core.outbox import AuditLog
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.platform.billing_plans import grant_entitlement, require_entitlement
from app.modules.platform.billing_provider import (
    CheckoutSessionRequest,
    RazorpayBillingProvider,
    RevenueCatBillingProvider,
    get_billing_provider,
)
from app.modules.platform.models import PaymentTransaction, Subscription, WebhookEvent
from app.modules.platform.models_billing import Entitlement, PaymentEvent, Plan


def _register(client, email: str, name: str = "Member") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1995-04-12", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _rzp_headers(raw_body: bytes) -> dict[str, str]:
    sig = hmac.new(get_settings().razorpay_webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return {"X-Razorpay-Signature": sig, "Content-Type": "application/json"}


def test_db_plan_seeding_discounts_and_free_tier_unpaywalled(client, test_db_session):
    _, SessionLocal = test_db_session
    plans_res = client.get("/api/v1/subscriptions/plans")
    assert plans_res.status_code == 200
    body = plans_res.json()
    assert set(body["plans"].keys()) == {"free", "plus", "pro", "plus_annual"}
    assert [p["price_paise"] for p in body["items"]] == [0, 9900, 19900, 79900]
    assert body["plans"]["plus_annual"]["monthly_equivalent_inr"] == 66
    assert body["plans"]["plus"]["discounts"]["student_price_paise"] == 7920
    with SessionLocal() as db:
        assert db.query(Plan).count() == 4

    uid, headers = _register(client, "p8_free@vital.in", "FreeUser")
    ent = client.get("/api/v1/subscriptions/entitlements", headers=headers).json()
    assert ent["core_health_tracking_free"] is True and ent["effective"]["core_health_tracking"] is True
    assert ent["effective"]["ai_food_scans_per_day"] == 3 and ent["effective"]["advanced_health_analytics"] is False

    # Core health logging & DPDP export stay 100% free
    assert client.post("/api/v1/health/measurements", headers=headers, json={"weight_kg": 68.0, "height_cm": 170.0}).status_code == 201
    assert client.post("/api/v1/nutrition/meals", headers=headers, json={"meal_type": "lunch", "input_method": "text", "items": [{"display_name": "Cooked White Rice", "quantity_g": 120}]}).status_code == 201
    assert client.post("/api/v1/privacy/export", headers=headers).status_code == 200

    # require_entitlement FastAPI dependency enforces paid convenience gates cleanly
    mini = FastAPI()
    register_exception_handlers(mini)
    with SessionLocal() as db:
        user_obj = db.get(User, uid)

        @mini.get("/gated")
        def gated_route(_: bool = Depends(require_entitlement("advanced_health_analytics"))):
            return {"ok": True}

        mini.dependency_overrides[get_db] = lambda: db
        mini.dependency_overrides[get_current_user] = lambda: user_obj
        with TestClient(mini) as mc:
            assert mc.get("/gated").status_code == 403
            grant_entitlement(db, uid, "advanced_health_analytics", True, source="promo", plan_code="plus")
            assert mc.get("/gated").status_code == 200


def test_billing_provider_protocol_sandbox_prod_guard_and_http_adapters():
    sbx = get_billing_provider("sandbox")
    assert sbx.is_sandbox is True and sbx.provider_name == "sandbox"
    prod_cfg = Settings(
        environment="production", secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_sec", revenuecat_webhook_auth="rc_live_auth",
        cors_origins=["https://app.vital.in"], food_provider="usda_curated",
        database_url="postgresql+psycopg://u:p@db.example.com:5432/vital",
        billing_provider="dual", razorpay_key_id="rzp_id", razorpay_key_secret="rzp_sec", revenuecat_api_key="rc_key",
    )
    with pytest.raises(VitalAppError) as exc_info:
        get_billing_provider("sandbox", settings=prod_cfg)
    assert exc_info.value.status_code == 503
    assert isinstance(get_billing_provider("dual", settings=prod_cfg), RazorpayBillingProvider)

    rzp_client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"id": "order_live_1", "amount": 9900})))
    rzp = RazorpayBillingProvider(key_id="k_id", key_secret="k_sec", webhook_secret="wh_sec")
    order = rzp.post_order_remote(CheckoutSessionRequest("u1", "plus", 9900, "INR", "monthly", "idem-1"), client=rzp_client)
    assert order["id"] == "order_live_1" and order["amount"] == 9900

    future_iso = (datetime.now(UTC) + timedelta(days=20)).isoformat().replace("+00:00", "Z")
    rc_client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"subscriber": {"entitlements": {"plus": {"product_identifier": "vital_plus_monthly", "expires_date": future_iso}}}})))
    snap = RevenueCatBillingProvider(api_key="rc_key", webhook_auth="rc_wh").fetch_subscriber_entitlements("u1", client=rc_client)
    assert snap.is_active is True and snap.plan_code == "vital_plus_monthly"


def test_sandbox_checkout_settlement_entitlement_sot_and_replay_safety(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "p8_sbx1@vital.in", "SbxOne")
    u2_id, h2 = _register(client, "p8_sbx2@vital.in", "SbxTwo")
    with SessionLocal() as db:
        db.get(User, u1_id).role = "admin"
        db.commit()
    admin_h = {"Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': 'p8_sbx1@vital.in', 'password': 'StrongPassword123!'}).json()['access_token']}"}

    assert client.put("/api/v1/admin/feature-flags/billing_checkout", headers=admin_h, json={"enabled": False}).status_code == 200
    assert client.post("/api/v1/subscriptions/checkout", headers=h1, json={"plan_code": "plus"}).status_code == 403
    assert client.put("/api/v1/admin/feature-flags/billing_checkout", headers=admin_h, json={"enabled": True}).status_code == 200

    chk = client.post("/api/v1/subscriptions/checkout", headers={**h1, "Idempotency-Key": "chk-1"}, json={"plan_code": "plus", "complete_sandbox_now": False})
    assert chk.status_code == 200 and chk.json()["settled"] is False and chk.json()["is_sandbox"] is True
    chk_dup = client.post("/api/v1/subscriptions/checkout", headers={**h1, "Idempotency-Key": "chk-1"}, json={"plan_code": "plus", "complete_sandbox_now": False})
    assert chk_dup.json()["order_id"] == chk.json()["order_id"]
    assert client.post("/api/v1/subscriptions/checkout", headers={**h1, "Idempotency-Key": "chk-1"}, json={"plan_code": "pro", "complete_sandbox_now": False}).status_code == 409

    order_id = chk.json()["order_id"]
    tok = chk.json()["checkout_payload"]["sandbox_confirm_token"]
    assert client.post("/api/v1/subscriptions/checkout/confirm", headers=h1, json={"order_id": order_id, "plan_code": "plus", "confirm_token": "wrong-token"}).status_code == 401

    conf1 = client.post("/api/v1/subscriptions/checkout/confirm", headers={**h1, "Idempotency-Key": "conf-1"}, json={"order_id": order_id, "plan_code": "plus", "confirm_token": tok})
    assert conf1.status_code == 200 and conf1.json()["settled"] is True and conf1.json()["subscription"]["plan_code"] == "plus"
    conf_replay = client.post("/api/v1/subscriptions/checkout/confirm", headers={**h1, "Idempotency-Key": "conf-2"}, json={"order_id": order_id, "plan_code": "plus", "confirm_token": tok})
    assert conf_replay.status_code == 200 and conf_replay.json()["already_processed"] is True

    with SessionLocal() as db:
        assert db.query(PaymentTransaction).filter(PaymentTransaction.user_id == u1_id).count() == 1
        assert db.query(PaymentEvent).filter(PaymentEvent.user_id == u1_id).count() == 1
        ent_row = db.query(Entitlement).filter(Entitlement.user_id == u1_id, Entitlement.feature_key == "advanced_health_analytics").one()
        ent_row.is_active = False
        db.commit()

    # Entitlement table is single source of truth over Subscription cache
    assert client.get("/api/v1/subscriptions/entitlements", headers=h1).json()["effective"]["advanced_health_analytics"] is False

    # One-step sandbox settlement with student discount (20% off ₹99 = 7920 paise)
    instant = client.post("/api/v1/subscriptions/checkout", headers={**h2, "Idempotency-Key": "chk-u2"}, json={"plan_code": "plus", "discount_tier": "student", "complete_sandbox_now": True})
    assert instant.status_code == 200 and instant.json()["settled"] is True and instant.json()["amount_paise"] == 7920
    with SessionLocal() as db:
        assert db.query(PaymentTransaction).filter(PaymentTransaction.user_id == u2_id).one().gross_amount_paise == 7920


def test_razorpay_nested_webhooks_grace_recovery_and_refund_revocation(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, headers = _register(client, "p8_rzp@vital.in", "RzpUser")

    cap_raw = json.dumps({"event_id": "evt_rzp_nest_1", "event": "payment.captured", "payload": {"payment": {"entity": {"id": "pay_nest_1", "amount": 79900, "currency": "INR", "order_id": "order_nest_1", "notes": {"user_id": uid, "plan_code": "plus_annual"}}}, "subscription": {"entity": {"id": "sub_nest_1", "customer_id": "cust_1"}}}}).encode("utf-8")
    assert client.post("/api/v1/webhooks/razorpay", content=cap_raw, headers=_rzp_headers(cap_raw)).json()["status"] == "processed"
    assert client.post("/api/v1/webhooks/razorpay", content=cap_raw, headers=_rzp_headers(cap_raw)).json()["status"] == "already_processed"
    assert client.get("/api/v1/subscriptions/me", headers=headers).json()["plan_code"] == "plus_annual"

    fail_raw = json.dumps({"event_id": "evt_rzp_fail_1", "event": "payment.failed", "payload": {"payment": {"entity": {"id": "pay_fail_1", "amount": 79900, "currency": "INR", "notes": {"user_id": uid, "plan_code": "plus_annual"}}}}}).encode("utf-8")
    assert client.post("/api/v1/webhooks/razorpay", content=fail_raw, headers=_rzp_headers(fail_raw)).status_code == 200
    me_grace = client.get("/api/v1/subscriptions/me", headers=headers).json()
    assert me_grace["status"] == "grace_period" and me_grace["is_grace_period"] is True and me_grace["grace_period_end"] is not None
    assert me_grace["entitlements"]["ai_food_scans_per_day"] == 30

    chg_raw = json.dumps({"event_id": "evt_rzp_chg_1", "event": "subscription.charged", "payload": {"payment": {"entity": {"id": "pay_chg_1", "amount": 79900, "notes": {"user_id": uid, "plan_code": "plus_annual"}}}}}).encode("utf-8")
    assert client.post("/api/v1/webhooks/razorpay", content=chg_raw, headers=_rzp_headers(chg_raw)).status_code == 200
    me_rec = client.get("/api/v1/subscriptions/me", headers=headers).json()
    assert me_rec["status"] == "active" and me_rec["grace_period_end"] is None

    # Refund resolves user from PaymentTransaction and revokes entitlements
    ref_raw = json.dumps({"event_id": "evt_rzp_ref_1", "event": "refund.processed", "payload": {"refund": {"entity": {"id": "rfnd_1", "payment_id": "pay_chg_1", "amount": 79900}}}}).encode("utf-8")
    assert client.post("/api/v1/webhooks/razorpay", content=ref_raw, headers=_rzp_headers(ref_raw)).status_code == 200
    me_ref = client.get("/api/v1/subscriptions/me", headers=headers).json()
    assert me_ref["status"] == "refunded" and me_ref["plan_code"] == "free" and me_ref["entitlements"]["advanced_health_analytics"] is False
    with SessionLocal() as db:
        assert db.query(PaymentTransaction).filter(PaymentTransaction.provider_payment_id == "pay_chg_1").one().status == "refunded"
        assert db.query(Entitlement).filter(Entitlement.user_id == uid, Entitlement.is_active.is_(True)).count() == 0
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "SUBSCRIPTION_REFUNDED").count() == 1
        assert db.query(WebhookEvent).filter(WebhookEvent.external_event_id == "evt_rzp_nest_1").count() == 1


def test_calm_cancel_restore_revenuecat_lifecycle_and_annual_mrr(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "p8_mrr1@vital.in", "AnnualUser")
    u2_id, _ = _register(client, "p8_mrr2@vital.in", "ProUser")
    u3_id, h3 = _register(client, "p8_rc3@vital.in", "RcUser")

    assert client.post("/api/v1/subscriptions/checkout", headers=h1, json={"plan_code": "plus_annual", "complete_sandbox_now": True}).status_code == 200
    assert client.post("/api/v1/subscriptions/checkout", headers={"Authorization": _register(client, "p8_unused@vital.in")[1]["Authorization"]}, json={"plan_code": "pro", "complete_sandbox_now": False}).status_code == 200
    with SessionLocal() as db:
        db.get(User, u1_id).role = "admin"
        db.commit()
    from app.modules.platform.billing_service import activate_subscription
    with SessionLocal() as db:
        activate_subscription(db, user_id=u2_id, plan_code="pro", provider="razorpay", payment_id="pay_pro_mrr")

    admin_h = {"Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': 'p8_mrr1@vital.in', 'password': 'StrongPassword123!'}).json()['access_token']}"}
    ov = client.get("/api/v1/admin/overview", headers=admin_h).json()
    assert ov["commercial"]["paid_subscriptions"] == 2 and ov["commercial"]["estimated_mrr_inr"] == (799 // 12) + 199

    # 2-tap calm cancel + restore
    tap1 = client.post("/api/v1/subscriptions/cancel", headers=h1, json={"confirm": False})
    assert tap1.status_code == 200 and tap1.json()["step"] == "confirm_required" and tap1.json()["cancel_at_period_end"] is False
    tap2 = client.post("/api/v1/subscriptions/cancel", headers=h1, json={"confirm": True, "reason": "taking a break"})
    assert tap2.status_code == 200 and tap2.json()["cancel_at_period_end"] is True and tap2.json()["status"] == "active"
    with SessionLocal() as db:
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == u1_id, AuditLog.action == "SUBSCRIPTION_CANCEL_REQUESTED").count() == 1
    rest = client.post("/api/v1/subscriptions/restore", headers=h1)
    assert rest.status_code == 200 and rest.json()["restored"] is True and rest.json()["cancel_at_period_end"] is False

    # RevenueCat lifecycle: INITIAL_PURCHASE -> BILLING_ISSUE -> UNCANCELLATION -> CANCELLATION -> EXPIRATION
    rc_h = {"Authorization": "Bearer dev-revenuecat-auth"}
    for eid, etype in [("rc_e1", "INITIAL_PURCHASE"), ("rc_e2", "BILLING_ISSUE"), ("rc_e3", "UNCANCELLATION"), ("rc_e4", "CANCELLATION")]:
        res = client.post("/api/v1/webhooks/revenuecat", headers=rc_h, json={"event": {"id": eid, "type": etype, "app_user_id": u3_id, "product_id": "vital_plus_monthly"}})
        assert res.status_code == 200 and res.json()["status"] == "processed"
    assert client.post("/api/v1/webhooks/revenuecat", headers=rc_h, json={"event": {"id": "rc_e4", "type": "CANCELLATION", "app_user_id": u3_id, "product_id": "vital_plus_monthly"}}).json()["status"] == "already_processed"
    assert client.post("/api/v1/subscriptions/restore", headers=h3).json()["status"] == "active"

    exp_res = client.post("/api/v1/webhooks/revenuecat", headers=rc_h, json={"event": {"id": "rc_e5", "type": "EXPIRATION", "app_user_id": u3_id, "product_id": "vital_plus_monthly"}})
    assert exp_res.status_code == 200 and client.get("/api/v1/subscriptions/me", headers=h3).json()["plan_code"] == "free"
    assert client.post("/api/v1/subscriptions/restore", headers=h3).json()["restored"] is False
    with SessionLocal() as db:
        assert db.query(Subscription).filter(Subscription.user_id == u3_id).one().status == "expired"
