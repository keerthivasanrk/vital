"""Phase 8 Stage B2-A tests: Coach KYC, 5 offer types, MNT/supplement gates, ConsentGrant, Reviews, Coach Hub."""

from __future__ import annotations

import base64
from datetime import date

from app.core.outbox import AuditLog, OutboxEvent
from app.core.storage import storage
from app.modules.fitness.models import WorkoutPlan, WorkoutSession
from app.modules.fitness.models_recovery import ReadinessCheckin
from app.modules.health.models import HealthMeasurement
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.marketplace.models import CoachCredential, CoachMessageMeta, CoachProfile
from app.modules.nutrition.models import Meal
from app.modules.social.models import InboxMessage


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


def _apply_and_verify_coach(client, SessionLocal, email: str, *, dietitian: bool = False) -> tuple[str, dict[str, str], str]:
    uid, headers = _register(client, email, "Coach Kabir")
    assert client.post(
        "/api/v1/marketplace/coaches/apply",
        headers=headers,
        json={"display_name": "Kabir", "legal_name": "Kabir Wellness LLP", "pan_number": "BADPAN"},
    ).status_code == 422

    apply_res = client.post(
        "/api/v1/marketplace/coaches/apply",
        headers=headers,
        json={
            "display_name": "Coach Kabir", "legal_name": "Kabir Wellness LLP", "slug": f"kabir-{uid[:5]}",
            "headline": "Calisthenics and strength coaching", "specialties": ["calisthenics", "strength"],
            "languages": ["en", "hi"], "city": "Mumbai", "pan_number": "ABCDE1234F",
            "credentials": [{"credential_type": "cpt", "title": "ACE CPT", "issuer": "ACE", "issued_year": 2022}],
        },
    )
    assert apply_res.status_code == 200, apply_res.text
    body = apply_res.json()
    assert body["verification_status"] == "pending" and body["pan_last4"] == "234F" and body["pan_masked"] == "XXXXXX234F"
    assert "ABCDE1234F" not in apply_res.text

    cred_res = client.post(
        "/api/v1/marketplace/coaches/credentials",
        headers=headers,
        json={
            "credential_type": "cpt", "title": "CSCS", "issuer": "NSCA",
            "filename": "cscs.pdf", "content_base64": base64.b64encode(b"%PDF-1.4 cert").decode("ascii"),
        },
    )
    assert cred_res.status_code == 201, cred_res.text
    storage_key = cred_res.json()["document_storage_key"]
    assert storage_key and storage.read_bytes(bucket=storage.evidence_bucket, key=storage_key) == b"%PDF-1.4 cert"
    assert client.get("/api/v1/marketplace/coaches/me", headers=headers).json()["pan_last4"] == "234F"

    assert client.post("/api/v1/marketplace/offers", headers=headers, json={"title": "Blocked Pending", "offer_type": "coach_pass", "prices": [{"amount_paise": 99900}]}).status_code == 403
    assert client.get("/api/v1/coach-hub/clients", headers=headers).status_code == 403

    with SessionLocal() as db:
        coach = db.query(CoachProfile).filter(CoachProfile.user_id == uid).one()
        assert "ABCDE1234F" not in str(coach.disclosure_json)
        assert all("ABCDE1234F" not in str(a.details) for a in db.query(AuditLog).filter(AuditLog.actor_user_id == uid).all())
        coach.verification_status, coach.pan_verified = "verified", True
        db.get(User, uid).role = "verified_coach"
        if dietitian:
            db.add(CoachCredential(coach_id=coach.id, user_id=uid, credential_type="dietitian", title="RD", issuer="IDA", verification_status="verified"))
        db.commit()
        return uid, headers, coach.id


def test_coach_kyc_supplement_rejection_mnt_gate_and_vital_discovery(client, test_db_session, monkeypatch):
    _, SessionLocal = test_db_session
    coach_uid, h_coach, coach_id = _apply_and_verify_coach(client, SessionLocal, "p8_coach_a@vital.in")

    for bad_title in ("Whey Supplement Pack", "Fat Burner Stack", "Natural SARM Cycle", "Oral Steroid Plan"):
        res = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": bad_title, "offer_type": "blueprint", "prices": [{"amount_paise": 99900}]})
        assert res.status_code == 422, f"Expected 422 for {bad_title}, got {res.status_code}"

    mnt_blocked = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "PCOS Nutrition Care", "offer_type": "coach_pass", "specialty": "clinical_nutrition", "tags": ["therapeutic"], "prices": [{"amount_paise": 249900}]})
    assert mnt_blocked.status_code == 403 and mnt_blocked.json()["type"].endswith("/verified_dietitian_credential_required")

    o_pass = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "Calisthenics Pass", "offer_type": "coach_pass", "specialty": "calisthenics", "modality": "calisthenics", "prices": [{"amount_paise": 149900}]})
    o_sess = client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "1:1 Form Check", "offer_type": "session", "specialty": "calisthenics", "prices": [{"billing_period": "one_time", "amount_paise": 69900}]})
    assert o_pass.status_code == 201 and o_pass.json()["billing_rail"] == "revenuecat_iap"
    assert o_sess.status_code == 201 and o_sess.json()["billing_rail"] == "razorpay_route"

    with SessionLocal() as db:
        db.add(CoachCredential(coach_id=coach_id, user_id=coach_uid, credential_type="dietitian", title="IDA RD", issuer="IDA", verification_status="verified"))
        db.commit()
    assert client.post("/api/v1/marketplace/offers", headers=h_coach, json={"title": "Clinical Nutrition Therapy", "offer_type": "coach_pass", "specialty": "medical_nutrition_therapy", "prices": [{"amount_paise": 249900}]}).status_code == 201

    seed_res = client.post("/api/v1/marketplace/seed", headers=h_coach)
    assert seed_res.status_code == 200 and seed_res.json()["is_demo"] is True
    assert any(c["slug"] == "vital" for c in client.get("/api/v1/marketplace/coaches?language=hi").json()["items"])
    vital_detail = client.get("/api/v1/marketplace/coaches/vital")
    assert vital_detail.status_code == 200
    vd = vital_detail.json()
    assert vd["is_demo"] is True and vd["seller_disclosure"]["seller_handle"] == "@vital"
    assert vd["seller_disclosure"]["zero_supplements_pledge"] is True and vd["seller_disclosure"]["grievance_contact"]
    assert {o["offer_type"] for o in vd["offers"]} == {"coach_pass", "crew", "blueprint", "sprint", "session"}
    assert len(client.get("/api/v1/marketplace/offers?offer_type=session&max_price_inr=700").json()["items"]) >= 2

    prod_env = {
        "VITAL_ENVIRONMENT": "production", "VITAL_SECRET_KEY": "prod-secret-key-at-least-32-characters-long",
        "VITAL_RAZORPAY_WEBHOOK_SECRET": "rzp_live_sec", "VITAL_REVENUECAT_WEBHOOK_AUTH": "rc_live_auth",
        "VITAL_CORS_ORIGINS": '["https://app.vital.in"]', "VITAL_FOOD_PROVIDER": "usda_curated",
        "VITAL_DATABASE_URL": "postgresql+psycopg://u:p@db.example.com:5432/vital",
        "VITAL_BILLING_PROVIDER": "razorpay", "VITAL_RAZORPAY_KEY_ID": "rzp_id", "VITAL_RAZORPAY_KEY_SECRET": "rzp_sec",
    }
    for k, v in prod_env.items():
        monkeypatch.setenv(k, v)
    from app.core.config import get_settings
    from app.core.security import create_access_token
    get_settings.cache_clear()
    try:
        prod_h = {"Authorization": f"Bearer {create_access_token(coach_uid, 'verified_coach')}"}
        assert client.post("/api/v1/marketplace/seed", headers=prod_h).status_code == 403
        prod_offers = client.get("/api/v1/marketplace/offers").json()["items"]
        assert prod_offers and all(not item["is_demo"] for item in prod_offers)
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_adult_enrollment_gate_unticked_consent_hub_scoping_and_reviews(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h_coach, coach_id = _apply_and_verify_coach(client, SessionLocal, "p8_coach_b@vital.in")
    offer_res = client.post(
        "/api/v1/marketplace/offers",
        headers=h_coach,
        json={"title": "Strength Blueprint", "offer_type": "blueprint", "max_active_clients": 1, "prices": [{"billing_period": "one_time", "amount_paise": 118000}]},
    )
    offer_id = offer_res.json()["id"]

    c_id, h_client = _register(client, "p8_member1@vital.in", "Aarav Client")
    _, h_other = _register(client, "p8_member2@vital.in", "Riya Other")
    with SessionLocal() as db:
        db.get(User, c_id).is_adult_verified = False
        db.query(UserProfile).filter(UserProfile.user_id == c_id).one().date_of_birth = date(2012, 1, 1)
        db.commit()
    minor_res = client.post("/api/v1/marketplace/enrollments", headers=h_client, json={"offer_id": offer_id})
    assert minor_res.status_code == 403 and minor_res.json()["type"].endswith("/adult_verification_required")

    with SessionLocal() as db:
        db.get(User, c_id).is_adult_verified = True
        db.query(UserProfile).filter(UserProfile.user_id == c_id).one().date_of_birth = date(1995, 4, 12)
        db.add(WorkoutSession(user_id=c_id, scheduled_date=date.today(), title="Push Day", status="completed"))
        db.add(Meal(user_id=c_id, meal_type="lunch", input_method="text", total_calories=650.0, total_protein_g=38.0))
        db.add(HealthMeasurement(user_id=c_id, weight_kg=74.5, height_cm=175.0))
        db.add(ReadinessCheckin(user_id=c_id, checkin_date=date.today(), sleep_hours=7.5, soreness_1_to_5=2, stress_1_to_5=2, score=82, band="prime", recommendation="Steady training"))
        db.commit()

    enr1 = client.post("/api/v1/marketplace/enrollments", headers={**h_client, "Idempotency-Key": "enr-k1"}, json={"offer_id": offer_id})
    assert enr1.status_code == 201, enr1.text
    enr_data = enr1.json()
    enr_id, grant_id = enr_data["id"], enr_data["consent_grant"]["id"]
    assert enr_data["status"] == "active" and enr_data["consent_grant"]["granted"] is False and enr_data["consent_grant"]["scopes"] == []
    assert enr_data["pricing_breakdown"]["total_paise"] == 118000 and enr_data["pricing_breakdown"]["gst_paise"] == 18000
    assert client.post("/api/v1/marketplace/enrollments", headers={**h_client, "Idempotency-Key": "enr-k1"}, json={"offer_id": offer_id}).json()["id"] == enr_id
    assert client.post("/api/v1/marketplace/enrollments", headers={**h_client, "Idempotency-Key": "enr-k1"}, json={"offer_id": offer_id, "billing_rail": "google_play_ucb"}).status_code == 409
    assert client.post("/api/v1/marketplace/enrollments", headers={**h_other, "Idempotency-Key": "enr-cap"}, json={"offer_id": offer_id}).status_code == 409
    assert len(client.get("/api/v1/marketplace/enrollments/me", headers=h_client).json()["items"]) == 1

    # Coach sees roster without metrics, and gets 403 consent_grant_required on summary & VITA draft
    roster = client.get("/api/v1/coach-hub/clients", headers=h_coach).json()["clients"]
    assert len(roster) == 1 and roster[0]["consent_granted"] is False and roster[0]["granted_scopes"] == []
    s_blocked = client.get(f"/api/v1/coach-hub/clients/{enr_id}/summary", headers=h_coach)
    assert s_blocked.status_code == 403 and s_blocked.json()["type"].endswith("/consent_grant_required")
    assert client.post(f"/api/v1/coach-hub/clients/{enr_id}/vita-assist-draft", headers=h_coach).status_code == 403

    # Grant ONLY ["workouts"] -> meals/measurements/checkins omitted
    g_res = client.put(f"/api/v1/marketplace/enrollments/{enr_id}/consent", headers=h_client, json={"granted": True, "scopes": ["workouts"], "duration_days": 30})
    assert g_res.status_code == 200 and g_res.json()["granted"] is True and g_res.json()["scopes"] == ["workouts"]
    summary = client.get(f"/api/v1/coach-hub/clients/{enr_id}/summary", headers=h_coach).json()
    assert summary["workouts"]["completed_sessions_7d"] == 1
    for forbidden_scope in ("meals", "measurements", "checkins"):
        assert forbidden_scope not in summary and forbidden_scope not in summary["sections"]

    # Grant meals + checkins -> verify scoped summaries, then grant measurements with no_numbers_mode=True
    client.put(f"/api/v1/marketplace/enrollments/{enr_id}/consent", headers=h_client, json={"granted": True, "scopes": ["meals", "checkins"]})
    mc_sum = client.get(f"/api/v1/coach-hub/clients/{enr_id}/summary", headers=h_coach).json()
    assert mc_sum["meals"]["avg_daily_calories"] == 650.0 and mc_sum["checkins"]["latest_readiness"]["band"] == "prime" and "workouts" not in mc_sum
    with SessionLocal() as db:
        db.query(UserSettings).filter(UserSettings.user_id == c_id).one().no_numbers_mode = True
        db.commit()
    client.put(f"/api/v1/marketplace/enrollments/{enr_id}/consent", headers=h_client, json={"granted": True, "scopes": ["workouts", "measurements"]})
    sum_num_hidden = client.get(f"/api/v1/coach-hub/clients/{enr_id}/summary", headers=h_coach).json()
    assert sum_num_hidden["measurements"]["numbers_hidden"] is True and "latest_weight_kg" not in sum_num_hidden["measurements"]

    draft = client.post(f"/api/v1/coach-hub/clients/{enr_id}/vita-assist-draft", headers=h_coach, json={"focus_area": "workouts"}).json()
    assert draft["is_ai_assisted"] is True and "Drafted with VITA Coach Assist · Coach review required" in draft["disclosure"]
    push = client.post(f"/api/v1/coach-hub/clients/{enr_id}/push-program", headers=h_coach, json={"title": "Week 1 Push", "plan_kind": "workout", "plan_payload": {"days": [{"day": 1, "focus": "Push"}]}, "note": "This will cure pain fast", "is_ai_assisted": True})
    assert push.status_code == 201 and push.json()["is_ai_assisted"] is True and push.json()["safety_filtered"] is True
    assert "cure pain" not in push.json()["client_summary"].lower() and "cannot diagnose, cure" in push.json()["client_summary"].lower()
    assert client.post(f"/api/v1/coach-hub/clients/{enr_id}/message-meta", headers=h_coach, json={"message_kind": "check_in", "content": "Steady progress!", "is_ai_assisted": False}).status_code == 201

    # 1-tap revoke locks Coach Hub immediately
    rev = client.post(f"/api/v1/marketplace/consents/{grant_id}/revoke", headers=h_client)
    assert rev.status_code == 200 and rev.json()["granted"] is False and rev.json()["revoked_at"] is not None
    assert client.get(f"/api/v1/coach-hub/clients/{enr_id}/summary", headers=h_coach).status_code == 403

    # Verified-client-only review gate
    assert client.post("/api/v1/marketplace/reviews", headers=h_other, json={"enrollment_id": enr_id, "rating": 5, "comment": "Fake"}).status_code == 403
    r_ok = client.post("/api/v1/marketplace/reviews", headers=h_client, json={"enrollment_id": enr_id, "rating": 5, "comment": "Supportive and clear"})
    assert r_ok.status_code == 201 and r_ok.json()["coach_avg_rating"] == 5.0 and r_ok.json()["coach_review_count"] == 1
    assert client.post("/api/v1/marketplace/reviews", headers=h_client, json={"enrollment_id": enr_id, "rating": 4, "comment": "Dup"}).status_code == 409
    assert len(client.get(f"/api/v1/marketplace/coaches/{coach_id}").json()["reviews"]) == 1

    with SessionLocal() as db:
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == c_id, AuditLog.action == "COACH_CONSENT_GRANT_UPDATED").count() == 3
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == c_id, AuditLog.action == "COACH_CONSENT_REVOKED").count() == 1
        assert db.query(CoachMessageMeta).filter(CoachMessageMeta.enrollment_id == enr_id, CoachMessageMeta.ai_drafted.is_(True)).count() == 2
        assert db.query(InboxMessage).filter(InboxMessage.message_type == "program_push").count() == 1
        assert db.query(WorkoutPlan).filter(WorkoutPlan.user_id == c_id, WorkoutPlan.is_active.is_(False)).count() == 1
        assert db.query(OutboxEvent).filter(OutboxEvent.event_type == "COACH_PROGRAM_PUSHED").count() == 1
