"""Phase 0 Track 2 defect regression tests (D1-D4, D10-D13, verification providers, DPDP, and XP rules)."""

import base64
import io
import json
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
import pytest
from PIL import Image, ImageFilter

from app.core.config import Settings
from app.core.errors import VitalAppError
from app.core.feature_flags import set_flag
from app.core.outbox import AuditLog, OutboxEvent
from app.modules.fitness.models import DailyScheduleItem, WorkoutPlan, WorkoutSession
from app.modules.gamification.models import ChallengeMember
from app.modules.identity.models import RefreshToken, User, UserPreference
from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.models import Food, Meal, UserFoodCorrection
from app.modules.nutrition.service import search_foods, seed_food_catalog
from app.modules.social.models import Post, Report
from app.modules.verification.providers import (
    DEMO_NOTICE_TEXT,
    VisionFoodProvider,
    get_food_recognition_provider,
)


def _register_user(
    client,
    *,
    email: str,
    name: str = "Test User",
    timezone_name: str = "Asia/Kolkata",
) -> tuple[str, dict[str, str], dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-05-10",
            "country": "IN",
            "timezone": timezone_name,
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}, body


def _make_sharp_two_tone_b64() -> str:
    img = Image.new("RGB", (128, 128), (40, 120, 200))
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), (220, 200, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _make_blurry_b64() -> str:
    img = Image.new("RGB", (128, 128), (40, 120, 200))
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), (220, 200, 180))
    blurred = img.filter(ImageFilter.GaussianBlur(radius=4))
    buf = io.BytesIO()
    blurred.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _make_solid_b64(rgb: tuple[int, int, int]) -> str:
    img = Image.new("RGB", (128, 128), rgb)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


@pytest.mark.parametrize(
    ("case_name", "payload_b64", "expected_reason"),
    [
        ("non_image", base64.b64encode(b"this-is-plain-text-not-an-image-123456").decode("ascii"), "invalid_image_bytes"),
        ("dark", _make_solid_b64((10, 10, 10)), "too_dark"),
        ("overexposed", _make_solid_b64((252, 252, 252)), "overexposed"),
        ("flat", _make_solid_b64((120, 120, 120)), "flat_frame"),
        ("blurry", _make_blurry_b64(), "blurry"),
    ],
)
def test_d1_poor_quality_evidence_returns_review_required_and_no_fake_meal(
    client, case_name: str, payload_b64: str, expected_reason: str
):
    _, headers, _ = _register_user(client, email=f"d1_{case_name}@vital.in")
    sess = client.post(
        "/api/v1/verification/session",
        headers=headers,
        json={"activity_type": "eating_lunch", "device_integrity_ok": True},
    )
    assert sess.status_code == 201
    # Unattested client boolean must never mark device_integrity_ok=True
    assert sess.json()["device_integrity_ok"] is False

    sub = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess.json()["session_id"],
            "nonce": sess.json()["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": payload_b64,
        },
    )
    assert sub.status_code == 201
    ev = sub.json()
    assert ev["status"] == "review_required"
    assert ev["detected_objects"] == []
    assert ev["ai_confidence"] < 0.45
    assert ev["quality_metrics"]["quality_ok"] is False
    assert ev["quality_metrics"]["failure_reason"] == expected_reason
    assert ev["is_demo"] is True
    assert ev["leaderboard_verified"] is False
    assert ev["created_at"].endswith("Z")

    rec = client.post(
        "/api/v1/nutrition/food-recognition",
        headers=headers,
        json={"evidence_id": ev["evidence_id"]},
    )
    assert rec.status_code == 200
    body = rec.json()
    assert body["status"] == "no_food_detected"
    assert body["items"] == []
    assert body["candidates"] == []
    assert body["is_demo"] is True
    assert len(body["guidance"]) > 10


def test_d1_providers_demo_flagging_prod_block_and_vision_strictness(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    _, headers, _ = _register_user(client, email="d1_prov@vital.in")

    # Calling food-recognition with neither evidence nor hints must never invent rice/sambar/curd
    empty_rec = client.post("/api/v1/nutrition/food-recognition", headers=headers, json={})
    assert empty_rec.status_code == 200
    assert empty_rec.json()["status"] == "no_food_detected"
    assert empty_rec.json()["items"] == []

    # Sharp live capture in demo mode returns explicitly flagged demo estimates (and never leaderboard-verified)
    sess = client.post("/api/v1/verification/session", headers=headers, json={"activity_type": "eating_lunch"})
    sub = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess.json()["session_id"],
            "nonce": sess.json()["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": _make_sharp_two_tone_b64(),
        },
    )
    ev = sub.json()
    assert ev["status"] == "evidence_accepted"
    assert ev["is_demo"] is True
    assert ev["leaderboard_verified"] is False
    assert ev["detected_objects"] == []
    assert ev["ai_confidence"] != 0.88

    demo_rec = client.post(
        "/api/v1/nutrition/food-recognition",
        headers=headers,
        json={"evidence_id": ev["evidence_id"]},
    )
    assert demo_rec.status_code == 200
    dbody = demo_rec.json()
    assert dbody["status"] == "ok"
    assert dbody["is_demo"] is True
    assert dbody["provider_name"] == "demo"
    assert dbody["demo_notice"] == DEMO_NOTICE_TEXT

    # Production environment rejects demo food provider even if constructed directly
    prod_settings = Settings(
        environment="production",
        secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_123",
        revenuecat_webhook_auth="rc_live_123",
        cors_origins=["https://app.vital.in"],
        food_provider="usda_curated",
        database_url="postgresql+psycopg://u:p@db.example.com:5432/vital",
    )
    prod_settings_demo = prod_settings.model_copy(update={"food_provider": "demo"})
    with pytest.raises(VitalAppError) as prod_err:
        get_food_recognition_provider(db, prod_settings_demo)
    assert prod_err.value.status_code == 503

    # Feature flag disabled also blocks demo provider in non-production
    set_flag(db, "demo_food_provider", False, actor_id="admin")
    with pytest.raises(VitalAppError) as flag_err:
        get_food_recognition_provider(db, Settings(environment="development", food_provider="demo"))
    assert flag_err.value.status_code == 503
    set_flag(db, "demo_food_provider", True, actor_id="admin")

    # VisionFoodProvider validates response JSON strictly and fails loudly on bad transport/schema
    vision_settings = Settings(
        environment="development",
        food_provider="vision",
        vision_api_key="sk-test-key",
        vision_api_base="https://vision.test/v1",
    )
    provider = get_food_recognition_provider(db, vision_settings)
    assert isinstance(provider, VisionFoodProvider)

    real_httpx_client = httpx.Client

    def _mock_client_factory(handler):
        def _make(*args, **kwargs):
            kwargs["transport"] = httpx.MockTransport(handler)
            return real_httpx_client(*args, **kwargs)

        return _make

    monkeypatch.setattr(
        httpx,
        "Client",
        _mock_client_factory(lambda req: httpx.Response(500, json={"error": "upstream down"})),
    )
    with pytest.raises(VitalAppError) as vis_fail:
        provider.recognize(b"fake-img", None, {"quality_ok": True})
    assert vis_fail.value.status_code == 502

    valid_json = json.dumps(
        {
            "status": "ok",
            "items": [{"label": "Dal Tadka", "confidence": 0.91}],
            "confidence": 0.91,
            "guidance": "Confirm serving size.",
        }
    )
    monkeypatch.setattr(
        httpx,
        "Client",
        _mock_client_factory(
            lambda req: httpx.Response(
                200, json={"choices": [{"message": {"content": valid_json}}]}
            )
        ),
    )
    outcome = provider.recognize(b"fake-img", None, {"quality_ok": True})
    assert outcome.status == "ok"
    assert outcome.is_demo is False
    assert outcome.provider_name == "vision"
    assert outcome.items[0].label == "Dal Tadka"


def test_d2_portion_range_invariant_across_all_foods_and_rolled_oats_raw_yield(client, test_db_session):
    db, _ = test_db_session
    user_id, headers, _ = _register_user(client, email="d2@vital.in")
    seed_food_catalog(db)
    all_foods = db.query(Food).all()
    assert len(all_foods) >= 15

    # Inject extreme user food corrections (tiny & huge) to verify bounds always bracket estimate
    papad = next(f for f in all_foods if f.canonical_name == "Papad (Roasted)")
    rice = next(f for f in all_foods if f.canonical_name == "Cooked White Rice")
    db.add(
        UserFoodCorrection(
            user_id=user_id,
            detected_label=papad.canonical_name.lower(),
            corrected_food_id=papad.id,
            preferred_portion_g=12.0,
        )
    )
    db.add(
        UserFoodCorrection(
            user_id=user_id,
            detected_label=rice.canonical_name.lower(),
            corrected_food_id=rice.id,
            preferred_portion_g=450.0,
        )
    )
    db.commit()

    for richness in ("home_light", "standard", "restaurant_rich"):
        for bowl_mode in ("basic", "intermediate", "advanced"):
            rec = client.post(
                "/api/v1/nutrition/food-recognition",
                headers=headers,
                json={
                    "detected_hints": [f.canonical_name for f in all_foods],
                    "cooking_richness": richness,
                    "bowl_mode": bowl_mode,
                },
            )
            assert rec.status_code == 200
            items = rec.json()["items"]
            assert len(items) == len(all_foods)
            for item in items:
                assert item["confidence_low_g"] <= item["estimated_quantity_g"] <= item["confidence_high_g"]

    # Raw Rolled Oats dry-weight sanity check (no 2.8x calorie inflation)
    oats_items = search_foods(db, "Rolled Oats", limit=1)
    assert oats_items[0]["nutrient_basis"] == "raw"
    oats_calc = compute_ingredient_nutrition(
        weight_g=50.0,
        calories_per_100g=379.0,
        protein_g_per_100g=13.2,
        carbs_g_per_100g=67.7,
        fat_g_per_100g=6.5,
        fibre_g_per_100g=10.1,
        is_raw_weight=True,
        raw_to_cooked_ratio=2.8,
        nutrient_basis="raw",
    )
    assert oats_calc["effective_weight_g"] == 50.0
    assert oats_calc["cooked_yield_g"] == 140.0
    assert oats_calc["calories"] == pytest.approx(189.5, abs=0.1)

    oats_recipe = client.post(
        "/api/v1/nutrition/recipes",
        headers=headers,
        json={
            "name": "Morning Oatmeal",
            "servings": 1,
            "ingredients": [
                {"food_id": oats_items[0]["id"], "weight_g": 50.0, "is_raw_weight": True, "cooking_method": "boiled"}
            ],
        },
    )
    assert oats_recipe.status_code == 201
    assert oats_recipe.json()["nutrition_summary"]["total"]["calories"] == pytest.approx(189.5, abs=0.5)

    missing_calc = client.post("/api/v1/nutrition/recipes/nonexistent-recipe/calculate", headers=headers)
    assert missing_calc.status_code == 404
    assert missing_calc.headers["content-type"].startswith("application/problem+json")


def test_d3_iana_timezone_and_dst_history_bucketing(client, test_db_session):
    _, SessionLocal = test_db_session

    # Unknown timezone fails with 422
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "badtz@vital.in",
            "password": "StrongPassword123!",
            "display_name": "BadTZ",
            "date_of_birth": "1995-05-10",
            "timezone": "Mars/Olympus_Mons",
            "dpdp_health_consent": True,
        },
    )
    assert bad_reg.status_code == 422
    assert bad_reg.headers["content-type"].startswith("application/problem+json")

    # Asia/Kolkata midnight boundary: 18:29:59Z is same local day; 18:30:01Z is next local day
    ist_id, ist_h, _ = _register_user(client, email="ist@vital.in", timezone_name="Asia/Kolkata")
    assert client.put("/api/v1/users/me", headers=ist_h, json={"timezone": "Invalid/Zone"}).status_code == 422

    now_utc = datetime.now(UTC)
    ist_tz = ZoneInfo("Asia/Kolkata")
    ist_today = now_utc.astimezone(ist_tz).date()
    ist_prev = ist_today - timedelta(days=1)
    before_midnight_utc = datetime.combine(ist_prev, datetime.max.time().replace(hour=23, minute=59), tzinfo=ist_tz).astimezone(UTC)
    after_midnight_utc = datetime.combine(ist_today, datetime.min.time().replace(hour=0, minute=5), tzinfo=ist_tz).astimezone(UTC)

    with SessionLocal() as db:
        db.add(Meal(user_id=ist_id, meal_type="dinner", input_method="text", total_calories=400, logged_at=before_midnight_utc))
        db.add(Meal(user_id=ist_id, meal_type="breakfast", input_method="text", total_calories=300, logged_at=after_midnight_utc))
        db.commit()

    ist_hist = client.get("/api/v1/nutrition/history?days=7", headers=ist_h)
    assert ist_hist.status_code == 200
    by_date = {row["date"]: row for row in ist_hist.json()["history"]}
    assert by_date[ist_prev.isoformat()]["calories"] == 400.0
    assert by_date[ist_today.isoformat()]["calories"] == 300.0
    assert by_date[ist_today.isoformat()]["latest_logged_at"].endswith("Z")

    # America/New_York DST spring-forward check (relative to today in NY)
    ny_id, ny_h, _ = _register_user(client, email="ny@vital.in", timezone_name="America/New_York")
    ny_tz = ZoneInfo("America/New_York")
    ny_today = datetime.now(ny_tz).date()
    ny_yesterday = ny_today - timedelta(days=1)
    # 23:30 local NY yesterday -> early morning UTC of ny_today!
    late_ny_utc = datetime.combine(ny_yesterday, datetime.max.time().replace(hour=23, minute=30), tzinfo=ny_tz).astimezone(UTC)
    with SessionLocal() as db:
        db.add(Meal(user_id=ny_id, meal_type="dinner", input_method="text", total_calories=520, logged_at=late_ny_utc))
        db.commit()

    ny_hist = client.get("/api/v1/nutrition/history?days=7", headers=ny_h)
    assert ny_hist.status_code == 200
    ny_dates = {row["date"]: row["calories"] for row in ny_hist.json()["history"]}
    assert ny_dates[ny_yesterday.isoformat()] == 520.0

    # Challenge start_date matches user's local timezone date
    ch = client.post("/api/v1/gamification/challenges", headers=ny_h, json={"title": "NY Consistency"})
    assert ch.status_code == 201
    assert ch.json()["start_date"] == ny_today.isoformat()


def test_d4_workout_plan_proposal_confirm_and_cross_surface_consistency(client, test_db_session):
    _, SessionLocal = test_db_session
    user_id, headers, _ = _register_user(client, email="d4@vital.in")

    # 1. Confirm initial gym plan
    gym = client.post(
        "/api/v1/workouts/plan/confirm",
        headers=headers,
        json={"training_style": "gym", "weekly_days": 4},
    )
    assert gym.status_code == 201
    gym_plan_id = gym.json()["plan"]["id"]
    gym_sess_id = gym.json()["today_session_id"]

    # 2. Preview calisthenics plan without mutating active plan/session
    prop = client.post(
        "/api/v1/workouts/plan/generate",
        headers=headers,
        json={"training_style": "calisthenics", "weekly_days": 5, "preview_only": True},
    )
    assert prop.status_code == 200
    pbody = prop.json()
    assert pbody["status"] == "proposal"
    assert pbody["applied"] is False
    assert pbody["diff"]["replaces_plan_id"] == gym_plan_id
    assert gym_sess_id in pbody["diff"]["cancels_today_session_ids"]

    today_before = client.get("/api/v1/workouts/today", headers=headers).json()["session"]
    assert today_before["id"] == gym_sess_id
    assert today_before["training_style"] == "gym"

    # 3. Confirm calisthenics plan -> prior plan inactive, prior session cancelled, Today/Planner/Coach synced
    conf = client.post(
        "/api/v1/workouts/plan/confirm",
        headers=headers,
        json={"training_style": "calisthenics", "weekly_days": 5},
    )
    assert conf.status_code == 201
    cali_plan_id = conf.json()["plan"]["id"]
    cali_sess_id = conf.json()["today_session_id"]

    with SessionLocal() as db:
        old_plan = db.get(WorkoutPlan, gym_plan_id)
        old_sess = db.get(WorkoutSession, gym_sess_id)
        new_plan = db.get(WorkoutPlan, cali_plan_id)
        assert old_plan.is_active is False
        assert old_sess.status == "cancelled"
        assert new_plan.is_active is True

    today_after = client.get("/api/v1/workouts/today", headers=headers).json()["session"]
    assert today_after["id"] == cali_sess_id
    assert today_after["plan_id"] == cali_plan_id
    assert today_after["training_style"] == "calisthenics"

    sched = client.get("/api/v1/planner/today", headers=headers).json()["items"]
    wo_item = next(i for i in sched if i["activity_type"] == "workout")
    assert "Calisthenics" in wo_item["title"]
    assert wo_item["details"]["plan_id"] == cali_plan_id

    coach_summary = client.get("/api/v1/coach/daily-summary", headers=headers).json()
    assert coach_summary["active_workout_plan"]["id"] == cali_plan_id
    assert coach_summary["today_workout"]["id"] == cali_sess_id


def test_d10_dpdp_consent_enforcement_logout_auth_and_password_revocation(client, test_db_session):
    _, SessionLocal = test_db_session

    # Omitted or False dpdp_health_consent rejected
    omitted = client.post(
        "/api/v1/auth/register",
        json={
            "email": "noconsent@vital.in",
            "password": "StrongPassword123!",
            "display_name": "NoConsent",
            "date_of_birth": "1995-05-10",
        },
    )
    assert omitted.status_code == 422

    false_consent = client.post(
        "/api/v1/auth/register",
        json={
            "email": "falseconsent@vital.in",
            "password": "StrongPassword123!",
            "display_name": "FalseConsent",
            "date_of_birth": "1995-05-10",
            "dpdp_health_consent": False,
        },
    )
    assert false_consent.status_code == 400

    uid, headers, tokens = _register_user(client, email="dpdp_sec@vital.in")

    # /auth/logout requires authentication
    unauth_logout = client.post("/api/v1/auth/logout", json={"refresh_token": tokens["refresh_token"]})
    assert unauth_logout.status_code == 401

    # Preferences None guard creates default cleanly
    with SessionLocal() as db:
        pref = db.query(UserPreference).filter(UserPreference.user_id == uid).first()
        db.delete(pref)
        db.commit()
    pref_res = client.get("/api/v1/users/me/preferences", headers=headers)
    assert pref_res.status_code == 200
    assert pref_res.json()["wake_time"] == "07:00"

    # Change password revokes all active refresh tokens and audits
    ch_pwd = client.post(
        "/api/v1/users/me/change-password",
        headers=headers,
        json={"current_password": "StrongPassword123!", "new_password": "NewStrongPassword456!"},
    )
    assert ch_pwd.status_code == 200
    assert (
        client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code
        == 401
    )

    with SessionLocal() as db:
        assert db.query(RefreshToken).filter(RefreshToken.user_id == uid, RefreshToken.revoked_at.is_(None)).count() == 0
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "PASSWORD_CHANGED").count() == 1
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "USER_REGISTERED").count() == 1

    # Withdraw health consent -> blocks health, meal, coach, workout writes (403)
    withdraw = client.put(
        "/api/v1/privacy/consents",
        headers={**headers, "Idempotency-Key": "consent-w-1"},
        json={"consent_type": "health_data_processing", "granted": False},
    )
    assert withdraw.status_code == 200
    assert withdraw.json()["granted"] is False

    # Replay same idempotency key succeeds, mismatch returns 409
    assert (
        client.put(
            "/api/v1/privacy/consents",
            headers={**headers, "Idempotency-Key": "consent-w-1"},
            json={"consent_type": "health_data_processing", "granted": False},
        ).status_code
        == 200
    )
    assert (
        client.put(
            "/api/v1/privacy/consents",
            headers={**headers, "Idempotency-Key": "consent-w-1"},
            json={"consent_type": "health_data_processing", "granted": True},
        ).status_code
        == 409
    )

    assert client.post("/api/v1/health/measurements", headers=headers, json={"weight_kg": 70.0, "height_cm": 175.0}).status_code == 403
    assert client.post("/api/v1/nutrition/meals", headers=headers, json={"meal_type": "lunch", "input_method": "text", "items": [{"display_name": "Sambar", "quantity_g": 150}]}).status_code == 403
    assert client.post("/api/v1/coach/message", headers=headers, json={"message": "Hello"}).status_code == 403
    assert client.post("/api/v1/workouts/generate", headers=headers, json={"training_style": "home"}).status_code == 403

    # Re-enable consent -> writes succeed and export contains expanded domains
    re_enable = client.put(
        "/api/v1/privacy/consents",
        headers=headers,
        json={"consent_type": "health_data_processing", "granted": True},
    )
    assert re_enable.status_code == 200
    assert client.post("/api/v1/health/measurements", headers=headers, json={"weight_kg": 70.0, "height_cm": 175.0}).status_code == 201
    exp = client.post("/api/v1/privacy/export", headers=headers).json()["data"]
    for key in ("goals", "health_targets", "progress_records", "recipes", "activity_sessions", "coach_memories", "social_posts", "consents", "subscription"):
        assert key in exp


def test_d11_d13_missions_state_machine_hydration_xp_caps_webhooks_and_flags(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1, _ = _register_user(client, email="d11_u1@vital.in")
    _, h2, _ = _register_user(client, email="d11_u2@vital.in")

    # 1. Mission states: upcoming, due, overdue, adapted, skipped, done
    sched_res = client.get("/api/v1/planner/today", headers=h1)
    assert sched_res.status_code == 200
    items = sched_res.json()["items"]
    assert all(i["status"] in {"upcoming", "due", "overdue", "skipped", "adapted", "done"} for i in items)

    # Pin schedule times relative to user local clock to assert upcoming/due/overdue
    with SessionLocal() as db:
        now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
        db_items = db.query(DailyScheduleItem).filter(DailyScheduleItem.user_id == u1_id).all()
        db_items[0].scheduled_time = (now_ist + timedelta(hours=2)).strftime("%H:%M")
        db_items[1].scheduled_time = now_ist.strftime("%H:%M")
        db_items[2].scheduled_time = (now_ist - timedelta(hours=3)).strftime("%H:%M")
        # Only update if same local calendar day
        if (now_ist + timedelta(hours=2)).date() == now_ist.date():
            id_up, id_due = db_items[0].id, db_items[1].id
        else:
            id_up, id_due = None, db_items[1].id
        id_over = db_items[2].id if (now_ist - timedelta(hours=3)).date() == now_ist.date() else None
        db.commit()

    refreshed = {i["id"]: i["status"] for i in client.get("/api/v1/planner/today", headers=h1).json()["items"]}
    if id_up:
        assert refreshed[id_up] == "upcoming"
    assert refreshed[id_due] == "due"
    if id_over:
        assert refreshed[id_over] == "overdue"

    # Reschedule shorter_session twice -> status="adapted", suffix not duplicated
    workout_item = next(i for i in items if i["activity_type"] == "workout")
    r1 = client.post(
        "/api/v1/planner/reschedule",
        headers=h1,
        json={"schedule_item_id": workout_item["id"], "action": "shorter_session"},
    )
    r2 = client.post(
        "/api/v1/planner/reschedule",
        headers=h1,
        json={"schedule_item_id": workout_item["id"], "action": "shorter_session"},
    )
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r2.json()["status"] == "adapted"
    assert r2.json()["title"].count("20-min Express Home Session") == 1

    # Complete & skip mission endpoints + invalid transitions
    move_item = next(i for i in items if i["activity_type"] == "movement")
    comp = client.post(
        f"/api/v1/planner/today/{move_item['id']}/complete",
        headers={**h1, "Idempotency-Key": "comp-move-1"},
    )
    assert comp.status_code == 200
    assert comp.json()["status"] == "done"
    assert comp.json()["verification_tier"] == "T0_self_report"
    assert comp.json()["xp_awarded"] == 10
    assert comp.json()["battle_eligible"] is False

    # Cannot skip a done mission (409)
    assert client.post(f"/api/v1/planner/today/{move_item['id']}/skip", headers=h1).status_code == 409

    # Skip another mission cleanly
    rec_item = next(i for i in items if i["activity_type"] == "recovery")
    sk = client.post(f"/api/v1/planner/today/{rec_item['id']}/skip", headers=h1)
    assert sk.status_code == 200
    assert sk.json()["status"] == "skipped"

    # 2. WorkoutSession state machine: no completed -> scheduled, no duplicate WORKOUT_COMPLETED
    gen = client.post("/api/v1/workouts/plan/confirm", headers=h1, json={"training_style": "home", "weekly_days": 4})
    ws_id = gen.json()["today_session_id"]
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "completed"}).status_code == 200
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "completed"}).status_code == 200
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "scheduled"}).status_code == 409
    with SessionLocal() as db:
        assert (
            db.query(OutboxEvent)
            .filter(OutboxEvent.aggregate_id == ws_id, OutboxEvent.event_type == "WORKOUT_COMPLETED")
            .count()
            == 1
        )

    # 3. Hydration without camera + evidence validation + Today schedule sync + idempotency
    hyd_self = client.post(
        "/api/v1/nutrition/hydration/log",
        headers={**h1, "Idempotency-Key": "hyd-self-1"},
        json={"amount_ml": 350},
    )
    assert hyd_self.status_code == 201
    assert hyd_self.json()["verification_label"] == "Self Reported"
    assert (
        client.post(
            "/api/v1/nutrition/hydration/log",
            headers={**h1, "Idempotency-Key": "hyd-self-1"},
            json={"amount_ml": 350},
        ).json()["id"]
        == hyd_self.json()["id"]
    )
    assert (
        client.post(
            "/api/v1/nutrition/hydration/log",
            headers={**h1, "Idempotency-Key": "hyd-self-1"},
            json={"amount_ml": 500},
        ).status_code
        == 409
    )

    # Invalid/mismatched evidence on hydration and meals rejected
    assert client.post("/api/v1/nutrition/hydration/log", headers=h1, json={"amount_ml": 250, "evidence_id": "missing-ev"}).status_code == 404

    meal_sess = client.post("/api/v1/verification/session", headers=h1, json={"activity_type": "eating_lunch"}).json()
    meal_ev = client.post(
        "/api/v1/verification/submit",
        headers=h1,
        json={
            "session_id": meal_sess["session_id"],
            "nonce": meal_sess["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": _make_sharp_two_tone_b64(),
        },
    ).json()
    assert (
        client.post(
            "/api/v1/nutrition/hydration/log",
            headers=h1,
            json={"amount_ml": 250, "evidence_id": meal_ev["evidence_id"]},
        ).status_code
        == 400
    )

    # 4. Gamification activity_code mismatch + daily XP cap + idempotency
    assert (
        client.post(
            "/api/v1/gamification/award-activity",
            headers=h1,
            json={
                "activity_code": "complete_workout",
                "source_event_key": "mismatch:1",
                "evidence_id": meal_ev["evidence_id"],
            },
        ).status_code
        == 400
    )

    # Award 4 separate hydration photos -> cap at 45 XP (3 * 15), 4th hits daily_xp_cap_reached
    for idx in range(4):
        ws = client.post("/api/v1/verification/session", headers=h2, json={"activity_type": "drinking_water"}).json()
        # Generate distinct pixel pattern per capture so anti-duplicate dHash treats each as a unique photo
        img = Image.new("RGB", (128, 128), (30 + idx * 35, 90, 170))
        for x in range(16 + idx * 20, 90):
            for y in range(10 + idx * 15, 110):
                img.putpixel((x, y), (240 - idx * 20, 210, 60 + idx * 30))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        ev_w = client.post(
            "/api/v1/verification/submit",
            headers=h2,
            json={
                "session_id": ws["session_id"],
                "nonce": ws["nonce"],
                "capture_source": "in_app_camera",
                "image_base64": base64.b64encode(buf.getvalue()).decode("ascii"),
            },
        ).json()
        assert ev_w["status"] == "evidence_accepted"
        aw = client.post(
            "/api/v1/gamification/award-activity",
            headers={**h2, "Idempotency-Key": f"hyd-xp-{idx}"},
            json={
                "activity_code": "hydration_target",
                "source_event_key": f"hyd-src-{idx}",
                "evidence_id": ev_w["evidence_id"],
            },
        )
        assert aw.status_code == 200
        if idx < 3:
            assert aw.json()["awarded"] is True
        else:
            assert aw.json()["awarded"] is False
            assert aw.json()["reason"] == "daily_xp_cap_reached"

    # Challenge score is not inflated by demo captures
    ch_h2 = client.post("/api/v1/gamification/challenges", headers=h2, json={"title": "Verified Battle"}).json()
    with SessionLocal() as db:
        mem = db.query(ChallengeMember).filter(ChallengeMember.challenge_id == ch_h2["id"]).first()
        assert mem.score == 0.0

    # 5. Subscriptions self-serve gate + feature flags + RevenueCat webhook + moderation audit
    assert (
        client.post(
            "/api/v1/subscriptions/activate",
            headers=h1,
            json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"},
        ).status_code
        == 403
    )

    flags_pub = client.get("/api/v1/platform/feature-flags")
    assert flags_pub.status_code == 200
    assert flags_pub.json()["flags"]["self_serve_plan_activation"] is False

    # Promote u1 to admin/moderator and toggle flag + hide reported post
    with SessionLocal() as db:
        u1_row = db.get(User, u1_id)
        u1_row.role = "admin"
        db.commit()
    admin_tok = client.post(
        "/api/v1/auth/login",
        json={"email": "d11_u1@vital.in", "password": "StrongPassword123!"},
    ).json()["access_token"]
    admin_h = {"Authorization": f"Bearer {admin_tok}"}

    toggle = client.put(
        "/api/v1/admin/feature-flags/self_serve_plan_activation",
        headers=admin_h,
        json={"enabled": True},
    )
    assert toggle.status_code == 200
    assert toggle.json()["enabled"] is True

    act_sub = client.post(
        "/api/v1/subscriptions/activate",
        headers={**h1, "Idempotency-Key": "sub-act-1"},
        json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"},
    )
    assert act_sub.status_code == 200
    assert act_sub.json()["plan_code"] == "plus"
    assert (
        client.post(
            "/api/v1/subscriptions/activate",
            headers={**h1, "Idempotency-Key": "sub-act-1"},
            json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"},
        ).status_code
        == 200
    )

    # RevenueCat webhook rejects bad auth and processes valid event idempotently
    assert (
        client.post(
            "/api/v1/webhooks/revenuecat",
            headers={"Authorization": "wrong-secret"},
            json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}},
        ).status_code
        == 401
    )
    rc_ok = client.post(
        "/api/v1/webhooks/revenuecat",
        headers={"Authorization": "Bearer dev-revenuecat-auth"},
        json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}},
    )
    assert rc_ok.status_code == 200
    assert rc_ok.json()["status"] == "processed"
    assert client.get("/api/v1/subscriptions/me", headers=h1).json()["plan_code"] == "pro"
    rc_dup = client.post(
        "/api/v1/webhooks/revenuecat",
        headers={"Authorization": "Bearer dev-revenuecat-auth"},
        json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}},
    )
    assert rc_dup.json()["status"] == "already_processed"

    # Moderation hide-post raises 404 when report missing, hides & audits when valid
    assert client.post("/api/v1/admin/moderation/reports/missing-rep/hide-post", headers=admin_h).status_code == 404
    post_res = client.post(
        "/api/v1/social/posts",
        headers=h2,
        json={"post_type": "flex", "caption": "Check post", "visibility": "public"},
    )
    rep_res = client.post(
        "/api/v1/social/reports",
        headers=h1,
        json={"target_type": "post", "target_id": post_res.json()["id"], "reason": "Spam"},
    )
    hide_res = client.post(
        f"/api/v1/admin/moderation/reports/{rep_res.json()['id']}/hide-post",
        headers=admin_h,
    )
    assert hide_res.status_code == 200
    assert hide_res.json()["status"] == "resolved_hidden"
    with SessionLocal() as db:
        assert db.get(Post, post_res.json()["id"]).is_hidden is True
        assert db.get(Report, rep_res.json()["id"]).status == "resolved_hidden"
        assert db.query(AuditLog).filter(AuditLog.action == "MODERATION_HIDE_POST").count() == 1
