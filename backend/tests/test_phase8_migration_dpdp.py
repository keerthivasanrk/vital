"""Phase 8 Stage A tests: billing config, flags, coach RBAC, Alembic b7d3e9a1c405, and DPDP."""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text

from app.core.config import Settings, get_settings
from app.core.database import Base
from app.core.feature_flags import is_enabled, list_flags
from app.core.permissions import require_coach_role
from app.core.storage import storage
from app.modules.identity.consents import OPTIONAL_DPDP_CONSENT_TYPES
from app.modules.marketplace.models import (
    CoachCredential,
    CoachMessageMeta,
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
    OfferPrice,
    Review,
)
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.platform.models import PaymentTransaction, Subscription
from app.modules.platform.models_billing import Entitlement, PaymentEvent, Plan

PHASE8_TABLES = {
    "plans", "entitlements", "payment_events", "coach_profiles", "coach_credentials",
    "offers", "offer_prices", "enrollments", "consent_grants", "coach_messages_meta",
    "reviews", "payouts", "ledger_entries", "invoices",
}
PHASE8_ADDED_COLS: dict[str, set[str]] = {
    "subscriptions": {"provider_subscription_id", "provider_customer_id", "billing_period", "cancel_at_period_end", "trial_end", "grace_period_end", "started_at"},
    "payment_transactions": {"order_id", "currency", "gross_amount_paise", "tax_amount_paise", "net_amount_paise", "reference_type", "reference_id", "meta_json"},
}


def _register(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!", "display_name": name, "date_of_birth": "1995-03-20", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True})
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_phase8_settings_defaults_and_production_guards():
    dev = Settings()
    assert dev.billing_provider == "sandbox" and dev.payout_settlement_days == 7
    assert (dev.platform_commission_bps, dev.gst_on_commission_bps, dev.gst_tcs_bps) == (1500, 1800, 50)
    assert (dev.tds_194o_bps, dev.tds_194o_non_pan_bps, dev.tds_194o_annual_exemption_paise) == (10, 500, 50_000_000)
    assert Settings(billing_provider="RazorPay").billing_provider == "razorpay"

    for bad_kw in ({"billing_provider": "stripe_invalid"}, {"platform_commission_bps": -1}, {"gst_tcs_bps": 10_001}, {"tds_194o_bps": 600, "tds_194o_non_pan_bps": 500}, {"payout_settlement_days": 95}):
        with pytest.raises(ValidationError):
            Settings(**bad_kw)

    prod_base = dict(environment="production", secret_key="prod-secret-key-at-least-32-characters-long", razorpay_webhook_secret="rzp_live_secret_123", revenuecat_webhook_auth="rc_live_secret_123", cors_origins=["https://app.vital.in"], food_provider="usda_curated", database_url="postgresql+psycopg://u:p@db.example.com:5432/vital")
    with pytest.raises(ValidationError, match="sandbox"):
        Settings(**prod_base)
    with pytest.raises(ValidationError, match="Razorpay"):
        Settings(**prod_base, billing_provider="razorpay")
    with pytest.raises(ValidationError, match="RevenueCat"):
        Settings(**prod_base, billing_provider="revenuecat")
    with pytest.raises(ValidationError, match="RevenueCat"):
        Settings(**prod_base, billing_provider="dual", razorpay_key_id="rzp_id", razorpay_key_secret="rzp_sec")
    ok_dual = Settings(**prod_base, billing_provider="dual", razorpay_key_id="rzp_id", razorpay_key_secret="rzp_sec", revenuecat_api_key="rc_api_key")
    assert ok_dual.billing_provider == "dual"


def test_phase8_flags_coach_rbac_and_unticked_consent(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    for key in ("billing_checkout", "coach_marketplace", "coach_hub", "coach_payouts"):
        assert key in flags and is_enabled(db, key) is True

    monkeypatch.setenv("VITAL_FEATURE_FLAG_COACH_PAYOUTS", "false")
    assert is_enabled(db, "coach_payouts") is False
    assert "coach_data_sharing" in OPTIONAL_DPDP_CONSENT_TYPES

    _, headers = _register(client, "p8_consent@vital.in", "Neha")
    consents = {c["consent_type"]: c for c in client.get("/api/v1/privacy/consents", headers=headers).json()}
    assert consents["coach_data_sharing"]["granted"] is False and consents["coach_data_sharing"]["required"] is False

    for allowed_role in ("coach", "verified_coach", "admin"):
        assert require_coach_role(SimpleNamespace(id="u1", role=allowed_role, is_active=True, deleted_at=None)).role == allowed_role
    for blocked_role in ("user", "moderator"):
        with pytest.raises(HTTPException) as exc_info:
            require_coach_role(SimpleNamespace(id="u2", role=blocked_role, is_active=True, deleted_at=None))
        assert exc_info.value.status_code == 403


def test_phase8_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file, backend_dir = tmp_path / "phase8_roundtrip.db", Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")
    try:
        command.upgrade(cfg, "a8c4e7f2b904")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.begin() as conn:
            conn.execute(text("INSERT INTO users (id, email, password_hash, role, is_active, is_adult_verified, onboarding_stage, onboarding_completed, created_at, updated_at) VALUES ('u-p8', 'p8@vital.in', 'h', 'user', 1, 1, 0, 0, '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z')"))
            conn.execute(text("INSERT INTO subscriptions (id, user_id, plan_code, provider, status, price_inr, entitlements, updated_at) VALUES ('sub-p8', 'u-p8', 'plus', 'razorpay', 'active', 99, '{}', '2026-12-28T00:00:00Z')"))
            conn.execute(text("INSERT INTO payment_transactions (id, user_id, provider, provider_payment_id, plan_code, amount_inr, status, created_at) VALUES ('pt-p8', 'u-p8', 'razorpay', 'pay_p8', 'plus', 99, 'captured', '2026-12-28T00:00:00Z')"))
        eng.dispose()
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE8_TABLES.issubset(set(insp.get_table_names()))
        for tbl, cols in PHASE8_ADDED_COLS.items():
            assert cols.issubset({c["name"] for c in insp.get_columns(tbl)})
        assert "uq_entitlement_user_feature" in {u["name"] for u in insp.get_unique_constraints("entitlements")}
        assert "uq_review_enrollment_author" in {u["name"] for u in insp.get_unique_constraints("reviews")}
        with eng.connect() as conn:
            sub_row = conn.execute(text("SELECT billing_period, cancel_at_period_end FROM subscriptions WHERE id='sub-p8'")).fetchone()
            assert sub_row[0] == "monthly" and sub_row[1] in (0, False)
            assert conn.execute(text("SELECT currency, gross_amount_paise FROM payment_transactions WHERE id='pt-p8'")).fetchone() == ("INR", 0)
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
        command.downgrade(cfg, "a8c4e7f2b904")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE8_TABLES & set(insp.get_table_names()))
        for tbl, cols in PHASE8_ADDED_COLS.items():
            assert not (cols & {c["name"] for c in insp.get_columns(tbl)})
        eng.dispose()
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        for tbl, table_obj in Base.metadata.tables.items():
            migrated = {c["name"]: c for c in insp.get_columns(tbl)}
            model_cols = {c.name: c for c in table_obj.columns}
            assert set(migrated.keys()) == set(model_cols.keys()), f"Column mismatch on {tbl}"
            if tbl in PHASE8_TABLES or tbl in PHASE8_ADDED_COLS:
                for col_name, col_obj in model_cols.items():
                    assert migrated[col_name]["nullable"] == col_obj.nullable, f"{tbl}.{col_name}"
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def _seed_dpdp_rows(db, client_id: str, coach_uid: str, keep_uid: str, cred_key: str) -> tuple[str, str]:
    now = datetime.now(UTC)
    plan = Plan(code="plus", name="Plus Monthly", billing_period="monthly", price_paise=9900, entitlements_json={"ai_food_scans_per_day": 25})
    coach = CoachProfile(user_id=coach_uid, slug="arjun-coach", display_name="Arjun", legal_name="Arjun Wellness Pvt", verification_status="verified", pan_verified=True, pan_last4="1234")
    db.add_all([plan, coach])
    db.flush()
    cred = CoachCredential(coach_id=coach.id, user_id=coach_uid, credential_type="cpt", title="ACE CPT", issuer="ACE", document_storage_key=cred_key, verification_status="verified")
    offer = Offer(coach_id=coach.id, title="Strength 4w", category="strength")
    db.add_all([cred, offer])
    db.flush()
    price = OfferPrice(offer_id=offer.id, billing_period="monthly", amount_paise=499900)
    pt_client = PaymentTransaction(user_id=client_id, provider="razorpay", provider_payment_id="pay_c1", order_id="ord_c1", plan_code="coach_offer", amount_inr=4999, gross_amount_paise=499900, tax_amount_paise=76256, net_amount_paise=423644, status="captured", meta_json={"email": "p8_client@vital.in"})
    pt_keep = PaymentTransaction(user_id=keep_uid, provider="razorpay", provider_payment_id="pay_k1", plan_code="plus", amount_inr=99, gross_amount_paise=9900, status="captured")
    db.add_all([price, pt_client, pt_keep])
    db.flush()
    enr = Enrollment(client_user_id=client_id, coach_id=coach.id, offer_id=offer.id, offer_price_id=price.id, status="active", payment_provider="razorpay", payment_transaction_id=pt_client.id, gross_amount_paise=499900, intake_answers_json={"goal": "squat 100kg"}, idempotency_key="enr-c1")
    po = Payout(coach_id=coach.id, coach_user_id=coach_uid, coach_label="Arjun Wellness Pvt", gross_amount_paise=499900, platform_commission_paise=74985, gst_on_commission_paise=13497, gst_tcs_paise=2500, tds_194o_paise=500, net_payout_paise=408418, tax_breakdown_json={"legal_name": "Arjun Wellness Pvt", "tds_bps": 10}, eligible_at=now + timedelta(days=7))
    db.add_all([enr, po])
    db.flush()
    db.add_all([
        Subscription(user_id=client_id, plan_code="plus", provider="razorpay", provider_subscription_id="sub_rzp_1", billing_period="monthly", price_inr=99, cancel_at_period_end=False, started_at=now),
        Entitlement(user_id=client_id, feature_key="ai_food_scans_per_day", value_json={"limit": 25}, source="razorpay", plan_code="plus"),
        PaymentEvent(user_id=client_id, provider="razorpay", external_event_id="evt_c1", event_type="payment.captured", amount_paise=499900, payload_json={"phone": "+919999999999"}),
        ConsentGrant(client_user_id=client_id, coach_id=coach.id, enrollment_id=enr.id, allowed_scopes_json=["workouts"], include_body_metrics=False),
        CoachMessageMeta(enrollment_id=enr.id, sender_user_id=coach_uid, recipient_user_id=client_id, message_kind="vita_assist_draft", ai_drafted=True, ai_attribution_label="Drafted with VITA Assist"),
        Review(coach_id=coach.id, enrollment_id=enr.id, author_user_id=client_id, rating=5, comment="Supportive guidance"),
        Invoice(invoice_number="INV-2026-0001", invoice_kind="coaching_enrollment", user_id=client_id, coach_id=coach.id, enrollment_id=enr.id, payment_transaction_id=pt_client.id, recipient_name="Meera Client", recipient_tax_id="ABCDE1234F", subtotal_paise=423644, tax_paise=76256, total_paise=499900),
        LedgerEntry(journal_id="j1", account_code="cash_clearing", direction="debit", amount_paise=499900, user_id=client_id, coach_id=coach.id, enrollment_id=enr.id, payout_id=po.id, reference_type="enrollment", reference_id=enr.id, idempotency_key="le-c1"),
        Entitlement(user_id=keep_uid, feature_key="ai_food_scans_per_day", value_json={"limit": 25}, source="razorpay", plan_code="plus"),
    ])
    db.commit()
    return enr.id, po.id


def test_dpdp_export_and_erasure_preserves_anonymized_statutory_financials(client, test_db_session):
    _, SessionLocal = test_db_session
    client_id, h_client = _register(client, "p8_client@vital.in", "Meera Client")
    coach_uid, h_coach = _register(client, "p8_coach@vital.in", "Arjun Coach")
    keep_uid, _ = _register(client, "p8_keep@vital.in", "Keep User")
    cred_key = f"coaches/{coach_uid}/cert.pdf"
    storage.put_bytes(bucket=storage.evidence_bucket, key=cred_key, data=b"%PDF-1.4")

    with SessionLocal() as db:
        enr_id, po_id = _seed_dpdp_rows(db, client_id, coach_uid, keep_uid, cred_key)

    exp_c = client.post("/api/v1/privacy/export", headers=h_client).json()["data"]
    assert exp_c["plans"][0]["code"] == "plus" and exp_c["entitlements"][0]["plan_code"] == "plus"
    assert exp_c["subscription"]["provider_subscription_id"] == "sub_rzp_1" and exp_c["enrollments"][0]["intake_answers_json"] == {"goal": "squat 100kg"}
    assert exp_c["consent_grants"][0]["allowed_scopes_json"] == ["workouts"] and exp_c["coach_messages_meta"][0]["ai_drafted"] is True
    assert exp_c["reviews"][0]["rating"] == 5 and exp_c["invoices"][0]["invoice_number"] == "INV-2026-0001"
    exp_coach = client.post("/api/v1/privacy/export", headers=h_coach).json()["data"]
    assert exp_coach["coach_profile"]["slug"] == "arjun-coach" and exp_coach["payouts"][0]["tds_194o_paise"] == 500

    del_c = client.delete("/api/v1/privacy/account", headers=h_client)
    del_coach = client.delete("/api/v1/privacy/account", headers=h_coach)
    assert del_c.status_code == 200 and "anonymized" in del_c.json()["retention_notice"].lower()
    assert del_coach.status_code == 200 and storage.read_bytes(bucket=storage.evidence_bucket, key=cred_key) is None

    with SessionLocal() as db:
        assert db.query(Entitlement).filter(Entitlement.user_id != keep_uid).count() == 0
        assert db.query(Entitlement).filter(Entitlement.user_id == keep_uid).count() == 1
        for model in (ConsentGrant, CoachMessageMeta, Review, CoachCredential, CoachProfile, Offer, OfferPrice):
            assert db.query(model).count() == 0
        enr_row = db.get(Enrollment, enr_id)
        assert enr_row is not None and enr_row.client_user_id is None and enr_row.intake_answers_json == {}
        pt_row = db.query(PaymentTransaction).filter(PaymentTransaction.provider_payment_id == "pay_c1").one()
        assert pt_row.user_id == "deleted_user" and pt_row.meta_json == {"dpdp_scrubbed": True}
        pe_row = db.query(PaymentEvent).filter(PaymentEvent.external_event_id == "evt_c1").one()
        assert pe_row.user_id is None and pe_row.payload_json == {"dpdp_scrubbed": True}
        inv_row = db.query(Invoice).filter(Invoice.invoice_number == "INV-2026-0001").one()
        assert inv_row.user_id is None and inv_row.recipient_name == "deleted_user" and inv_row.recipient_tax_id is None and inv_row.total_paise == 499900
        po_row = db.get(Payout, po_id)
        assert po_row is not None and po_row.coach_user_id is None and po_row.coach_label == "deleted_user" and "legal_name" not in po_row.tax_breakdown_json
        le_row = db.query(LedgerEntry).filter(LedgerEntry.idempotency_key == "le-c1").one()
        assert le_row.user_id is None and le_row.coach_id is None and le_row.amount_paise == 499900
