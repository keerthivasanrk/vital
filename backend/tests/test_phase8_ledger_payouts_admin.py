"""Phase 8 Stage B2-B tests: tax math, double-entry ledger, GST invoices, T+7 payouts, admin KYC/commerce, CSV & reconciliation."""

from __future__ import annotations

import pytest

from app.core.outbox import AuditLog
from app.modules.identity.models import User
from app.modules.marketplace.ledger_service import (
    LedgerLine,
    record_enrollment_settlement,
    record_journal_entries,
)
from app.modules.marketplace.models import CoachCredential, Enrollment, OfferPrice
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.marketplace.reconciliation_service import sanitize_csv_cell
from app.modules.marketplace.tax_calculator import compute_commission_and_taxes


def _register(client, email: str, name: str = "Member") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1994-06-15", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_admin(client, SessionLocal, email: str) -> tuple[str, dict[str, str]]:
    uid, _ = _register(client, email, "VITAL Admin")
    with SessionLocal() as db:
        db.get(User, uid).role = "admin"
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return uid, {"Authorization": f"Bearer {tok}"}


def test_tax_calculator_194o_206aa_tcs_and_ledger_balance_invariant(test_db_session):
    db, _ = test_db_session
    below = compute_commission_and_taxes(gross_paise=118_000, pan_verified=True, cumulative_coach_gross_paise=0)
    assert (below.commission_paise, below.gst_on_commission_paise, below.gst_tcs_paise, below.tds_194o_paise, below.net_payout_paise) == (17_700, 3_186, 590, 0, 96_524)
    assert below.tds_194o_exempt_applied is True and "Chartered Accountant" in below.ca_verification_notice

    above = compute_commission_and_taxes(gross_paise=499_900, pan_verified=True, cumulative_coach_gross_paise=50_000_000)
    assert (above.commission_paise, above.gst_on_commission_paise, above.gst_tcs_paise, above.tds_194o_paise, above.net_payout_paise) == (74_985, 13_497, 2_500, 500, 408_418)
    assert above.tds_194o_applied_bps == 10 and above.tds_194o_exempt_applied is False

    non_pan = compute_commission_and_taxes(gross_paise=118_000, pan_verified=False, cumulative_coach_gross_paise=0)
    assert (non_pan.tds_194o_applied_bps, non_pan.tds_194o_paise, non_pan.net_payout_paise) == (500, 5_900, 90_624)
    for b in (below, above, non_pan):
        assert b.commission_paise + b.gst_on_commission_paise + b.gst_tcs_paise + b.tds_194o_paise + b.net_payout_paise == b.gross_paise

    from app.core.errors import VitalAppError
    with pytest.raises(VitalAppError) as imb:
        record_journal_entries(db, journal_id="j-bad", lines=[LedgerLine("cash:clearing", "debit", 1000), LedgerLine("liability:coach_payable", "credit", 900)])
    assert imb.value.error_code == "ledger_imbalance" and imb.value.status_code == 422
    with pytest.raises(VitalAppError) as neg:
        record_journal_entries(db, journal_id="j-neg", lines=[LedgerLine("cash:clearing", "debit", 0), LedgerLine("liability:coach_payable", "credit", 0)])
    assert neg.value.status_code == 422


def test_admin_kyc_unlocks_offer_mnt_inbox_badge_and_offer_moderation(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h_admin = _make_admin(client, SessionLocal, "p8b_admin1@vital.in")
    c_uid, h_coach = _register(client, "p8b_coach1@vital.in", "Dr. Kavya")
    _, h_client = _register(client, "p8b_client1@vital.in", "Rohan Client")

    apply_res = client.post(
        "/api/v1/marketplace/coaches/apply",
        headers=h_coach,
        json={
            "display_name": "Kavya RD", "legal_name": "Kavya Nutrition LLP", "slug": f"kavya-{c_uid[:5]}",
            "headline": "Evidence-led Indian meal planning", "specialties": ["indian_meals", "medical_nutrition_therapy"],
            "languages": ["en", "hi"], "city": "Bengaluru", "pan_number": "ABCDE1234F", "gstin": "29ABCDE1234F1Z5",
            "credentials": [{"credential_type": "dietitian", "title": "IDA RD", "issuer": "IDA", "issued_year": 2021}],
        },
    )
    assert apply_res.status_code == 200
    coach_id = apply_res.json()["id"]
    assert client.get("/api/v1/admin/commerce/coaches", headers=h_coach).status_code == 403
    assert client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "Blocked", "offer_type": "coach_pass", "prices": [{"amount_paise": 118000}]}).status_code == 403

    pending = client.get("/api/v1/admin/commerce/coaches?verification_status=pending", headers=h_admin).json()["items"]
    assert any(c["id"] == coach_id and c["pan_last4"] == "234F" for c in pending)

    rev = client.post(f"/api/v1/admin/commerce/coaches/{coach_id}/review", headers=h_admin, json={"decision": "verified", "note": "RD & PAN verified", "approve_credentials": True})
    assert rev.status_code == 200 and rev.json()["verification_status"] == "verified" and rev.json()["pan_verified"] is True
    with SessionLocal() as db:
        assert db.get(User, c_uid).role == "verified_coach"
        assert db.query(CoachCredential).filter(CoachCredential.coach_id == coach_id, CoachCredential.verification_status == "verified").count() == 1
        assert db.query(AuditLog).filter(AuditLog.action == "COACH_KYC_REVIEWED", AuditLog.target_id == coach_id).count() == 1

    mnt_offer = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "PCOS & Metabolic Care", "offer_type": "coach_pass", "specialty": "medical_nutrition_therapy", "prices": [{"amount_paise": 118000}]})
    assert mnt_offer.status_code == 201, mnt_offer.text
    offer_id = mnt_offer.json()["id"]

    # Verified coach displays Coach badge in Pulse Inbox & showcase
    assert client.post("/api/v1/social/inbox/conversations", headers=h_client, json={"participant_user_ids": [c_uid]}).status_code in (200, 201)
    convs = client.get("/api/v1/social/inbox/conversations", headers=h_client).json()["items"]
    assert any(c["has_coach_badge"] is True for c in convs)
    assert client.get(f"/api/v1/social/users/{c_uid}/showcase", headers=h_client).json()["is_verified_coach"] is True

    # Admin offer moderation hides flagged/suspended offers from discovery and re-approves
    assert any(o["id"] == offer_id for o in client.get("/api/v1/admin/commerce/offers", headers=h_admin).json()["items"])
    mod = client.post(f"/api/v1/admin/commerce/offers/{offer_id}/moderate", headers=h_admin, json={"moderation_status": "suspended", "note": "Check deliverables"})
    assert mod.status_code == 200 and mod.json()["moderation_status"] == "suspended"
    assert not any(o["id"] == offer_id for o in client.get("/api/v1/marketplace/offers?include_demo=false").json()["items"])
    assert client.post(f"/api/v1/admin/commerce/offers/{offer_id}/moderate", headers=h_admin, json={"moderation_status": "approved", "note": "Approved"}).json()["moderation_status"] == "approved"


def test_settlement_payout_earnings_reconciliation_refund_and_csv_sanitization(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h_admin = _make_admin(client, SessionLocal, "p8b_admin2@vital.in")
    _, h_coach = _register(client, "p8b_coach2@vital.in", "Coach Vikram")
    _, h_c1 = _register(client, "p8b_c1@vital.in", "Meera Client")
    _, h_c2 = _register(client, "p8b_c2@vital.in", "Dev Client")

    coach_id = client.post("/api/v1/marketplace/coaches/apply", headers=h_coach, json={"display_name": "Vikram", "legal_name": "Vikram Fitness Pvt Ltd", "city": "Pune", "pan_number": "PQRSX6789K", "gstin": "27PQRSX6789K1Z2"}).json()["id"]
    client.post(f"/api/v1/admin/commerce/coaches/{coach_id}/review", headers=h_admin, json={"decision": "verified", "note": "OK"})
    offer_id = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "Strength Pass", "offer_type": "coach_pass", "prices": [{"amount_paise": 118_000}]}).json()["id"]

    enr1 = client.post("/api/v1/marketplace/enrollments", headers={**h_c1, "Idempotency-Key": "b2b-enr-1"}, json={"offer_id": offer_id})
    assert enr1.status_code == 201 and enr1.json()["financials"]["tax_breakdown"]["net_payout_paise"] == 96_524
    enr1_id, payout1_id = enr1.json()["id"], enr1.json()["financials"]["payout_id"]

    # Duplicate capture idempotency check
    with SessionLocal() as db:
        enr_obj = db.get(Enrollment, enr1_id)
        price_obj = db.get(OfferPrice, enr_obj.offer_price_id)
        dup = record_enrollment_settlement(db, enrollment=enr_obj, offer_price=price_obj, idempotency_key="different-key")
        assert dup["already_settled"] is True
        inv = db.query(Invoice).filter(Invoice.enrollment_id == enr1_id).one()
        assert inv.tax_details_json["sac_code"] == "999293" and inv.tax_details_json["seller_legal_name"] == "Vikram Fitness Pvt Ltd" and inv.tax_details_json["seller_gstin"] == "27PQRSX6789K1Z2"
        po = db.get(Payout, payout1_id)
        assert (po.eligible_at - po.created_at).days == 7 and po.status == "pending"
        entries = db.query(LedgerEntry).filter(LedgerEntry.enrollment_id == enr1_id).all()
        assert sum(e.amount_paise for e in entries if e.direction == "debit") == 118_000
        assert sum(e.amount_paise for e in entries if e.direction == "credit") == 118_000

    # Coach earnings endpoint + coach_payouts flag gate + hold -> release
    earn1 = client.get("/api/v1/coach-hub/earnings", headers=h_coach).json()
    assert earn1["summary"]["gross_amount_paise"] == 118_000 and earn1["summary"]["pending_payout_paise"] == 96_524 and earn1["summary"]["settled_payout_paise"] == 0
    assert client.put("/api/v1/admin/feature-flags/coach_payouts", headers=h_admin, json={"enabled": False}).status_code == 200
    assert client.post(f"/api/v1/admin/commerce/payouts/{payout1_id}/action", headers=h_admin, json={"action": "release", "note": "Blocked"}).status_code == 403
    assert client.put("/api/v1/admin/feature-flags/coach_payouts", headers=h_admin, json={"enabled": True}).status_code == 200

    assert client.post(f"/api/v1/admin/commerce/payouts/{payout1_id}/action", headers=h_admin, json={"action": "hold", "note": "Verify bank"}).json()["status"] == "held"
    rel = client.post(f"/api/v1/admin/commerce/payouts/{payout1_id}/action", headers=h_admin, json={"action": "release", "note": "Settled T+7"})
    assert rel.status_code == 200 and rel.json()["status"] == "settled" and rel.json()["provider_payout_id"]
    earn2 = client.get("/api/v1/coach-hub/earnings", headers=h_coach).json()
    assert earn2["summary"]["pending_payout_paise"] == 0 and earn2["summary"]["settled_payout_paise"] == 96_524

    # Second enrollment -> Refund reverses ledger cleanly + voids pending payout + preserves zero reconciliation discrepancy
    enr2 = client.post("/api/v1/marketplace/enrollments", headers={**h_c2, "Idempotency-Key": "b2b-enr-2"}, json={"offer_id": offer_id}).json()
    enr2_id = enr2["id"]
    assert client.get("/api/v1/admin/commerce/reconciliation", headers=h_admin).json()["discrepancy_paise"] == 0

    ref = client.post(f"/api/v1/admin/commerce/enrollments/{enr2_id}/refund", headers=h_admin, json={"reason": "7-day transparent cancellation"})
    assert ref.status_code == 200 and ref.json()["status"] == "refunded" and ref.json()["payout_status"] == "voided"
    assert client.post(f"/api/v1/admin/commerce/enrollments/{enr1_id}/refund", headers=h_admin, json={"reason": "Cannot void settled"}).status_code == 409

    rec = client.get("/api/v1/admin/commerce/reconciliation", headers=h_admin).json()
    assert rec["is_reconciled"] is True and rec["discrepancy_paise"] == 0 and rec["global_debits_paise"] == rec["global_credits_paise"]
    assert rec["active_enrollments_gross_paise"] == 118_000 and rec["cash_clearing_net_paise"] == 118_000 and rec["payment_transactions_captured_paise"] == 118_000

    # Admin listings & CSV formula-injection neutralization
    assert client.get("/api/v1/admin/commerce/ledger", headers=h_admin).json()["summary"]["balanced"] is True
    assert len(client.get("/api/v1/admin/commerce/invoices", headers=h_admin).json()["items"]) == 2
    assert len(client.get("/api/v1/admin/commerce/payouts", headers=h_admin).json()["items"]) == 2
    for raw, prefix in (("=cmd|'/C calc'!A0", "'=cmd"), ("+1+1", "'+1+1"), ("-2+3", "'-2+3"), ("@SUM(1+1)", "'@SUM")):
        assert sanitize_csv_cell(raw).startswith(prefix)
    with SessionLocal() as db:
        record_journal_entries(db, journal_id="j-csv-inj", lines=[LedgerLine("cash:clearing", "debit", 100, "=cmd|'/C calc'!A0"), LedgerLine("cash:clearing", "credit", 100, "@SUM(A1:A2)")])
    csv_text = client.get("/api/v1/admin/commerce/ledger/export.csv", headers=h_admin).text
    assert "'=cmd|'/C calc'!A0" in csv_text and "'@SUM(A1:A2)" in csv_text
    assert "Vikram Fitness Pvt Ltd" in client.get("/api/v1/admin/commerce/payouts/export.csv", headers=h_admin).text

    # Non-PAN Sec 206AA 5.00% TDS creates tax:tds_194o LedgerEntry balanced to gross
    _, h_nopan = _register(client, "p8b_nopan@vital.in", "NoPan Coach")
    nopan_cid = client.post("/api/v1/marketplace/coaches/apply", headers=h_nopan, json={"display_name": "NoPan", "legal_name": "=BadFormula LLC"}).json()["id"]
    client.post(f"/api/v1/admin/commerce/coaches/{nopan_cid}/review", headers=h_admin, json={"decision": "verified", "note": "No PAN"})
    np_offer_id = client.post("/api/v1/marketplace/offers", headers=h_nopan, json={"title": "Habit Pass", "offer_type": "coach_pass", "prices": [{"amount_paise": 100_000}]}).json()["id"]
    np_enr = client.post("/api/v1/marketplace/enrollments", headers={**h_c2, "Idempotency-Key": "b2b-nopan"}, json={"offer_id": np_offer_id}).json()
    assert np_enr["financials"]["tax_breakdown"]["tds_194o_paise"] == 5_000
    assert any(e["account_code"] == "tax:tds_194o" and e["amount_paise"] == 5_000 for e in client.get(f"/api/v1/admin/commerce/ledger?enrollment_id={np_enr['id']}", headers=h_admin).json()["items"])
    assert "'=BadFormula LLC" in client.get("/api/v1/admin/commerce/payouts/export.csv", headers=h_admin).text
    assert client.get("/api/v1/admin/commerce/reconciliation", headers=h_admin).json()["is_reconciled"] is True
