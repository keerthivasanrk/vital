"""Tests for Verification, Outbox Worker, Gamification, Social, AI Coach, Billing, DPDP, and Admin."""

import base64
import hashlib
import hmac
import io
import json

from PIL import Image

from app.core.config import get_settings
from app.modules.coach.models import CoachMemory, CoachMessage
from app.modules.health.models import HealthMeasurement
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.models import Meal
from app.modules.platform.models import DataExportJob
from app.modules.verification.models import ActivityEvidence
from app.workers.runner import process_pending_outbox


def _make_image_b64(color_a: tuple[int, int, int], color_b: tuple[int, int, int]) -> str:
    img = Image.new("RGB", (128, 128), color_a)
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), color_b)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _register(client, email: str, name: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-02-14",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    return reg.json()["user_id"], {"Authorization": f"Bearer {reg.json()['access_token']}"}


def test_camera_verification_anti_cheat_and_idempotent_xp_worker(client, test_db_session):
    _, SessionLocal = test_db_session
    _, headers = _register(client, "ananya@example.com", "Ananya")

    # 1. Start capture session
    cap = client.post("/api/v1/verification/session", headers=headers, json={"activity_type": "gym"})
    assert cap.status_code == 201
    sess = cap.json()

    # Gallery upload must be rejected
    img1 = _make_image_b64((40, 120, 200), (220, 200, 180))
    gal = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess["session_id"],
            "nonce": sess["nonce"],
            "capture_source": "gallery",
            "image_base64": img1,
        },
    )
    assert gal.status_code == 400

    # Valid live in-app camera submission
    sub = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess["session_id"],
            "nonce": sess["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": img1,
        },
    )
    assert sub.status_code == 201
    ev_data = sub.json()
    assert ev_data["status"] == "evidence_accepted"
    assert ev_data["is_private"] is True

    # Signed media URL serves private evidence
    media = client.get(ev_data["signed_media_url"])
    assert media.status_code == 200

    # Duplicate image in a second capture session triggers review_required
    cap2 = client.post("/api/v1/verification/session", headers=headers, json={"activity_type": "gym"})
    sub2 = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": cap2.json()["session_id"],
            "nonce": cap2.json()["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": img1,
        },
    )
    assert sub2.status_code == 201
    assert sub2.json()["status"] == "review_required"

    # Run async outbox worker -> awards 50 XP once for accepted evidence
    with SessionLocal() as db:
        processed = process_pending_outbox(db)
        assert processed >= 1

    gamif = client.get("/api/v1/gamification/profile", headers=headers)
    assert gamif.status_code == 200
    assert gamif.json()["total_xp"] == 50

    # Strict evidence enforcement on /gamification/award-activity
    no_ev = client.post(
        "/api/v1/gamification/award-activity",
        headers=headers,
        json={"activity_code": "complete_workout", "source_event_key": "manual:cheat_1"},
    )
    assert no_ev.status_code == 400

    missing_ev = client.post(
        "/api/v1/gamification/award-activity",
        headers=headers,
        json={
            "activity_code": "complete_workout",
            "source_event_key": "manual:cheat_2",
            "evidence_id": "nonexistent-evidence-id",
        },
    )
    assert missing_ev.status_code == 400

    review_ev = client.post(
        "/api/v1/gamification/award-activity",
        headers=headers,
        json={
            "activity_code": "complete_workout",
            "source_event_key": f"evidence:{sub2.json()['evidence_id']}",
            "evidence_id": sub2.json()["evidence_id"],
        },
    )
    assert review_ev.status_code == 400

    _, other_headers = _register(client, "other_user@example.com", "OtherUser")
    foreign_ev = client.post(
        "/api/v1/gamification/award-activity",
        headers=other_headers,
        json={
            "activity_code": "complete_workout",
            "source_event_key": "foreign:1",
            "evidence_id": ev_data["evidence_id"],
        },
    )
    assert foreign_ev.status_code == 403

    # Attempt duplicate XP award with same evidence key -> no duplicate XP
    dup_xp = client.post(
        "/api/v1/gamification/award-activity",
        headers=headers,
        json={
            "activity_code": "complete_workout",
            "source_event_key": f"evidence:{ev_data['evidence_id']}",
            "evidence_id": ev_data["evidence_id"],
        },
    )
    assert dup_xp.status_code == 200
    assert dup_xp.json()["awarded"] is False
    assert dup_xp.json()["total_xp"] == 50

    # Replay same evidence_id with a different source_event_key -> still no duplicate XP
    replay_xp = client.post(
        "/api/v1/gamification/award-activity",
        headers=headers,
        json={
            "activity_code": "complete_workout",
            "source_event_key": "replay:attempt_1",
            "evidence_id": ev_data["evidence_id"],
        },
    )
    assert replay_xp.status_code == 200
    assert replay_xp.json()["awarded"] is False
    assert replay_xp.json()["total_xp"] == 50


def test_social_battles_coach_billing_dpdp_and_admin(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "kiran@example.com", "Kiran")
    u2_id, h2 = _register(client, "dev@example.com", "Dev")

    # Friendships & Flex post
    req = client.post("/api/v1/social/friendships", headers=h1, json={"target_user_id": u2_id, "action": "request"})
    assert req.status_code == 200
    acc = client.post("/api/v1/social/friendships", headers=h2, json={"target_user_id": u1_id, "action": "accept"})
    assert acc.status_code == 200

    post = client.post(
        "/api/v1/social/posts",
        headers=h1,
        json={
            "post_type": "flex",
            "caption": "Hit my bench press milestone!",
            "visibility": "friends",
            "achievement_card": {"title": "PERSONAL RECORD", "metric": "100 KG BENCH PRESS"},
        },
    )
    assert post.status_code == 201
    feed_u2 = client.get("/api/v1/social/feed", headers=h2)
    assert feed_u2.status_code == 200
    assert len(feed_u2.json()["items"]) == 1

    # 7-day Friend Battle
    ch = client.post(
        "/api/v1/gamification/challenges",
        headers=h1,
        json={"title": "7-Day Consistency Battle", "category": "consistency"},
    )
    assert ch.status_code == 201
    join = client.post(f"/api/v1/gamification/challenges/{ch.json()['id']}/join", headers=h2)
    assert join.status_code == 200

    # AI Coach
    coach_msg = client.post("/api/v1/coach/message", headers=h1, json={"message": "What should I eat for dinner?"})
    assert coach_msg.status_code == 200
    assert "protein" in coach_msg.json()["reply"].lower()

    recs = client.get("/api/v1/coach/recommendations", headers=h1)
    assert recs.status_code == 200
    rec_id = recs.json()["recommendations"][0]["id"]
    fb = client.post(
        "/api/v1/coach/feedback",
        headers=h1,
        json={"recommendation_id": rec_id, "outcome": "accepted"},
    )
    assert fb.status_code == 200

    # Razorpay webhook signature verification & subscription activation
    settings = get_settings()
    wh_payload = json.dumps(
        {"event_id": "evt_rzp_001", "event": "payment.captured", "user_id": u1_id, "plan_code": "plus", "payment_id": "pay_001"}
    ).encode("utf-8")
    sig = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), wh_payload, hashlib.sha256).hexdigest()
    wh_res = client.post(
        "/api/v1/webhooks/razorpay",
        content=wh_payload,
        headers={"X-Razorpay-Signature": sig, "Content-Type": "application/json"},
    )
    assert wh_res.status_code == 200
    sub_me = client.get("/api/v1/subscriptions/me", headers=h1)
    assert sub_me.json()["plan_code"] == "plus"

    # Admin RBAC blocked for regular user, allowed for admin
    assert client.get("/api/v1/admin/overview", headers=h1).status_code == 403
    with SessionLocal() as db:
        u1 = db.get(User, u1_id)
        u1.role = "admin"
        db.commit()
    _, admin_h = (
        u1_id,
        {
            "Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': 'kiran@example.com', 'password': 'StrongPassword123!'}).json()['access_token']}"
        },
    )
    admin_ov = client.get("/api/v1/admin/overview", headers=admin_h)
    assert admin_ov.status_code == 200
    assert admin_ov.json()["commercial"]["paid_subscriptions"] >= 1

    # Seed user 2 records before DPDP export & cascading purge
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h2, json={"stage": 1, "data": {"height_cm": 172}}).status_code == 200
    assert client.post("/api/v1/health/measurements", headers=h2, json={"weight_kg": 70.0, "height_cm": 172.0}).status_code == 201
    assert client.post(
        "/api/v1/nutrition/meals",
        headers=h2,
        json={"meal_type": "lunch", "input_method": "text", "items": [{"display_name": "Cooked White Rice", "quantity_g": 150}]},
    ).status_code == 201
    assert client.post("/api/v1/coach/message", headers=h2, json={"message": "How is my progress?"}).status_code == 200
    assert client.post("/api/v1/coach/memories", headers=h2, json={"memory_key": "goal_note", "memory_value": "Prefers morning workouts"}).status_code == 201

    # DPDP Data export & Account deletion
    exp = client.post("/api/v1/privacy/export", headers=h2)
    assert exp.status_code == 200
    assert exp.json()["status"] == "completed"
    bundle = exp.json()["data"]
    assert bundle["profile"]["display_name"] == "Dev"
    assert len(bundle["measurements"]) == 1
    assert bundle["measurements_count"] == 1
    assert len(bundle["meals"]) == 1
    assert bundle["meals_count"] == 1
    assert isinstance(bundle["workouts"], list)
    assert isinstance(bundle["xp_ledger"], list)

    del_res = client.delete("/api/v1/privacy/account", headers=h2)
    assert del_res.status_code == 200
    assert client.get("/api/v1/users/me", headers=h2).status_code == 401

    with SessionLocal() as db:
        u2_row = db.get(User, u2_id)
        assert u2_row is not None
        assert u2_row.is_active is False
        assert u2_row.deleted_at is not None
        assert u2_row.phone is None
        assert u2_row.email == f"deleted_{u2_id}@deleted.vital.local"
        assert db.query(UserProfile).filter(UserProfile.user_id == u2_id).count() == 0
        assert db.query(UserPreference).filter(UserPreference.user_id == u2_id).count() == 0
        assert db.query(HealthMeasurement).filter(HealthMeasurement.user_id == u2_id).count() == 0
        assert db.query(Meal).filter(Meal.user_id == u2_id).count() == 0
        assert db.query(CoachMessage).filter(CoachMessage.user_id == u2_id).count() == 0
        assert db.query(CoachMemory).filter(CoachMemory.user_id == u2_id).count() == 0
        assert db.query(ActivityEvidence).filter(ActivityEvidence.user_id == u2_id).count() == 0
        assert db.query(DataExportJob).filter(DataExportJob.user_id == u2_id).count() == 0


def test_category_leaderboards_rank_by_metric_and_respect_opt_in(client):
    u1_id, h1 = _register(client, "walker@example.com", "WalkerOne")
    u2_id, h2 = _register(client, "caligirl@example.com", "CaliTwo")
    u3_id, h3 = _register(client, "private@example.com", "PrivateThree")

    # Opt-in u1 and u2; keep u3 opted out (default False)
    assert client.put("/api/v1/users/me/settings", headers=h1, json={"show_on_leaderboards": True}).status_code == 200
    assert client.put("/api/v1/users/me/settings", headers=h2, json={"show_on_leaderboards": True}).status_code == 200

    # u1: 6000 steps, 1 meal
    assert client.post("/api/v1/workouts/activities", headers=h1, json={"activity_type": "walking", "steps": 6000}).status_code == 201
    assert client.post(
        "/api/v1/nutrition/meals",
        headers=h1,
        json={"meal_type": "breakfast", "input_method": "text", "items": [{"display_name": "Cooked White Rice", "quantity_g": 100}]},
    ).status_code == 201

    # u2: 2000 steps, 2 meals, 1 completed calisthenics workout
    assert client.post("/api/v1/workouts/activities", headers=h2, json={"activity_type": "walking", "steps": 2000}).status_code == 201
    for mtype in ("lunch", "dinner"):
        assert client.post(
            "/api/v1/nutrition/meals",
            headers=h2,
            json={"meal_type": mtype, "input_method": "text", "items": [{"display_name": "Sambar", "quantity_g": 150}]},
        ).status_code == 201
    gen = client.post("/api/v1/workouts/generate", headers=h2, json={"training_style": "calisthenics", "weekly_days": 4})
    assert gen.status_code == 201
    sess_id = gen.json()["today_session_id"]
    assert client.put(f"/api/v1/workouts/sessions/{sess_id}", headers=h2, json={"status": "completed"}).status_code == 200

    # u3 (opted out): 15000 steps — must not appear on any leaderboard
    assert client.post("/api/v1/workouts/activities", headers=h3, json={"activity_type": "walking", "steps": 15000}).status_code == 201

    walking_lb = client.get("/api/v1/gamification/leaderboards?category=walking").json()
    assert [e["user_id"] for e in walking_lb["entries"]] == [u1_id, u2_id]
    assert [e["score"] for e in walking_lb["entries"]] == [6000, 2000]
    assert u3_id not in [e["user_id"] for e in walking_lb["entries"]]

    nutrition_lb = client.get("/api/v1/gamification/leaderboards?category=nutrition").json()
    assert [e["user_id"] for e in nutrition_lb["entries"]] == [u2_id, u1_id]
    assert [e["score"] for e in nutrition_lb["entries"]] == [2, 1]

    cali_lb = client.get("/api/v1/gamification/leaderboards?category=calisthenics").json()
    assert [e["user_id"] for e in cali_lb["entries"]] == [u2_id, u1_id]
    assert [e["score"] for e in cali_lb["entries"]] == [1, 0]

    consistency_lb = client.get("/api/v1/gamification/leaderboards?category=consistency").json()
    assert consistency_lb["category"] == "consistency"
    assert len(consistency_lb["entries"]) == 2

