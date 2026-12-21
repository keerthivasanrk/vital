"""Tests for Identity, 18+ age gate, refresh rotation, onboarding, and Health Engine."""

from app.modules.health.engine import (
    arbitrate_objectives,
    calculate_bmi,
    calculate_bmr,
    calculate_nutrition_targets,
    calculate_tdee,
)


def test_age_gate_blocks_under_18(client):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "teen@example.com",
            "password": "StrongPassword123!",
            "display_name": "Teen User",
            "date_of_birth": "2012-01-01",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 400
    assert "18+" in res.json()["detail"]


def test_auth_refresh_rotation_and_reuse_detection(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "arjun@example.com",
            "password": "StrongPassword123!",
            "display_name": "Arjun",
            "date_of_birth": "1998-05-10",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    tokens = reg.json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # Rotate refresh token
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref.status_code == 200
    new_tokens = ref.json()
    assert new_tokens["refresh_token"] != tokens["refresh_token"]

    # Reuse of old refresh token must fail and revoke active family
    reuse = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert reuse.status_code == 401
    after_revocation = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]}
    )
    assert after_revocation.status_code == 401

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["display_name"] == "Arjun"


def test_deterministic_health_calculations_and_guardrails():
    # Example from Part 3.1: 175 cm, 85 kg -> BMI 27.76
    bmi = calculate_bmi(
        weight_kg=85.0,
        height_cm=175.0,
        country="IN",
        waist_cm=82.0,
        body_fat_pct=13.5,
    )
    assert bmi.bmi == 27.76
    assert bmi.category == "obese_asian_cutoff"
    assert bmi.standard_who_category == "overweight"
    assert any("muscle mass" in n.lower() or "lean" in n.lower() for n in bmi.safety_notes)

    # Mifflin-St Jeor & Katch-McArdle
    bmr_msj = calculate_bmr(weight_kg=85, height_cm=175, age_years=28, biological_sex="male")
    assert bmr_msj.equation == "mifflin_st_jeor_male"
    assert bmr_msj.bmr_kcal == 1808.75

    bmr_km = calculate_bmr(
        weight_kg=85, height_cm=175, age_years=28, biological_sex="male", body_fat_pct=14.0
    )
    assert bmr_km.equation == "katch_mcardle"

    tdee = calculate_tdee(bmr_kcal=bmr_msj.bmr_kcal, activity_level="moderately_active")
    assert tdee.activity_factor == 1.55

    # Underweight user requesting weight_loss should be blocked safely
    safe_targets = calculate_nutrition_targets(
        weight_kg=45.0,
        bmi=17.2,
        tdee_kcal=1650.0,
        primary_objective="weight_loss",
        biological_sex="female",
    )
    assert safe_targets.calorie_target_kcal == 1650
    assert any("blocked" in s.lower() for s in safe_targets.safety_adjustments)

    # Conflict arbitration
    primary, secondary, notes = arbitrate_objectives(
        "muscle_building", ["weight_loss", "calisthenics", "running"]
    )
    assert primary == "muscle_building"
    assert "weight_loss" not in secondary
    assert "calisthenics" in secondary
    assert len(notes) >= 2


def test_onboarding_goals_and_measurement_flow(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "priya@example.com",
            "password": "StrongPassword123!",
            "display_name": "Priya",
            "date_of_birth": "1997-08-15",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    st1 = client.post(
        "/api/v1/users/me/onboarding/stage",
        headers=headers,
        json={"stage": 1, "data": {"height_cm": 164, "biological_sex": "female"}},
    )
    assert st1.status_code == 200

    st5 = client.post(
        "/api/v1/users/me/onboarding/stage",
        headers=headers,
        json={"stage": 5, "data": {"training_preferences": {"calisthenics": "beginner"}}},
    )
    assert st5.status_code == 200
    assert st5.json()["onboarding_completed"] is True

    goal = client.post(
        "/api/v1/goals",
        headers=headers,
        json={
            "primary_objective": "muscle_building",
            "secondary_objectives": ["calisthenics", "improve_flexibility"],
            "experience_level": "beginner",
        },
    )
    assert goal.status_code == 201

    meas = client.post(
        "/api/v1/health/measurements",
        headers=headers,
        json={"weight_kg": 60.0, "waist_cm": 72.0, "activity_level": "moderately_active"},
    )
    assert meas.status_code == 201
    data = meas.json()
    assert data["metrics"]["bmi"] == 22.31
    assert data["targets"]["calorie_target_kcal"] > 1800

    hist = client.get("/api/v1/health/history?window_days=30", headers=headers)
    assert hist.status_code == 200
    assert len(hist.json()["records"]) == 2

