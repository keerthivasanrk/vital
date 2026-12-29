"""Phase 0 Track 2 defect regression tests (D4 workout proposal/confirm and D10 DPDP consent/revocation)."""

from app.core.outbox import AuditLog
from app.modules.fitness.models import WorkoutPlan, WorkoutSession
from app.modules.identity.models import RefreshToken, UserPreference


def _register_user(client, *, email: str) -> tuple[str, dict[str, str], dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": "Test User",
            "date_of_birth": "1995-05-10",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}, body


def test_d4_workout_plan_proposal_confirm_and_cross_surface_consistency(client, test_db_session):
    _, SessionLocal = test_db_session
    _, headers, _ = _register_user(client, email="d4@vital.in")

    gym = client.post("/api/v1/workouts/plan/confirm", headers=headers, json={"training_style": "gym", "weekly_days": 4})
    assert gym.status_code == 201
    gym_plan_id = gym.json()["plan"]["id"]
    gym_sess_id = gym.json()["today_session_id"]

    prop = client.post(
        "/api/v1/workouts/plan/generate",
        headers=headers,
        json={"training_style": "calisthenics", "weekly_days": 5, "preview_only": True},
    )
    assert prop.status_code == 200
    pbody = prop.json()
    assert pbody["status"] == "proposal" and pbody["applied"] is False
    assert pbody["diff"]["replaces_plan_id"] == gym_plan_id
    assert gym_sess_id in pbody["diff"]["cancels_today_session_ids"]

    today_before = client.get("/api/v1/workouts/today", headers=headers).json()["session"]
    assert today_before["id"] == gym_sess_id and today_before["training_style"] == "gym"

    conf = client.post("/api/v1/workouts/plan/confirm", headers=headers, json={"training_style": "calisthenics", "weekly_days": 5})
    assert conf.status_code == 201
    cali_plan_id = conf.json()["plan"]["id"]
    cali_sess_id = conf.json()["today_session_id"]

    with SessionLocal() as db:
        assert db.get(WorkoutPlan, gym_plan_id).is_active is False
        assert db.get(WorkoutSession, gym_sess_id).status == "cancelled"
        assert db.get(WorkoutPlan, cali_plan_id).is_active is True

    today_after = client.get("/api/v1/workouts/today", headers=headers).json()["session"]
    assert today_after["id"] == cali_sess_id and today_after["plan_id"] == cali_plan_id and today_after["training_style"] == "calisthenics"

    sched = client.get("/api/v1/planner/today", headers=headers).json()["items"]
    wo_item = next(i for i in sched if i["activity_type"] == "workout")
    assert "Calisthenics" in wo_item["title"] and wo_item["details"]["plan_id"] == cali_plan_id

    coach_summary = client.get("/api/v1/coach/daily-summary", headers=headers).json()
    assert coach_summary["active_workout_plan"]["id"] == cali_plan_id and coach_summary["today_workout"]["id"] == cali_sess_id


def test_d10_dpdp_consent_enforcement_logout_auth_and_password_revocation(client, test_db_session):
    _, SessionLocal = test_db_session
    omitted = client.post("/api/v1/auth/register", json={"email": "noconsent@vital.in", "password": "StrongPassword123!", "display_name": "NoConsent", "date_of_birth": "1995-05-10"})
    assert omitted.status_code == 422

    false_consent = client.post("/api/v1/auth/register", json={"email": "falseconsent@vital.in", "password": "StrongPassword123!", "display_name": "FalseConsent", "date_of_birth": "1995-05-10", "dpdp_health_consent": False})
    assert false_consent.status_code == 400

    uid, headers, tokens = _register_user(client, email="dpdp_sec@vital.in")
    assert client.post("/api/v1/auth/logout", json={"refresh_token": tokens["refresh_token"]}).status_code == 401

    with SessionLocal() as db:
        db.delete(db.query(UserPreference).filter(UserPreference.user_id == uid).first())
        db.commit()
    pref_res = client.get("/api/v1/users/me/preferences", headers=headers)
    assert pref_res.status_code == 200 and pref_res.json()["wake_time"] == "07:00"

    ch_pwd = client.post("/api/v1/users/me/change-password", headers=headers, json={"current_password": "StrongPassword123!", "new_password": "NewStrongPassword456!"})
    assert ch_pwd.status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401

    with SessionLocal() as db:
        assert db.query(RefreshToken).filter(RefreshToken.user_id == uid, RefreshToken.revoked_at.is_(None)).count() == 0
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "PASSWORD_CHANGED").count() == 1
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "USER_REGISTERED").count() == 1

    withdraw = client.put("/api/v1/privacy/consents", headers={**headers, "Idempotency-Key": "consent-w-1"}, json={"consent_type": "health_data_processing", "granted": False})
    assert withdraw.status_code == 200 and withdraw.json()["granted"] is False
    assert client.put("/api/v1/privacy/consents", headers={**headers, "Idempotency-Key": "consent-w-1"}, json={"consent_type": "health_data_processing", "granted": False}).status_code == 200
    assert client.put("/api/v1/privacy/consents", headers={**headers, "Idempotency-Key": "consent-w-1"}, json={"consent_type": "health_data_processing", "granted": True}).status_code == 409

    assert client.post("/api/v1/health/measurements", headers=headers, json={"weight_kg": 70.0, "height_cm": 175.0}).status_code == 403
    assert client.post("/api/v1/nutrition/meals", headers=headers, json={"meal_type": "lunch", "input_method": "text", "items": [{"display_name": "Sambar", "quantity_g": 150}]}).status_code == 403
    assert client.post("/api/v1/coach/message", headers=headers, json={"message": "Hello"}).status_code == 403
    assert client.post("/api/v1/workouts/generate", headers=headers, json={"training_style": "home"}).status_code == 403

    re_enable = client.put("/api/v1/privacy/consents", headers=headers, json={"consent_type": "health_data_processing", "granted": True})
    assert re_enable.status_code == 200
    assert client.post("/api/v1/health/measurements", headers=headers, json={"weight_kg": 70.0, "height_cm": 175.0}).status_code == 201
    exp = client.post("/api/v1/privacy/export", headers=headers).json()["data"]
    for key in ("goals", "health_targets", "progress_records", "recipes", "activity_sessions", "coach_memories", "social_posts", "consents", "subscription"):
        assert key in exp
