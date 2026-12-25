"""Phase 2 end-to-end tests: migration round-trip, sample day, source DB, screening, Aura Plan, 13-step onboarding, and First Win."""

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app.core.config import get_settings
from app.core.outbox import OutboxEvent
from app.modules.fitness.models import ActivitySession
from app.modules.health.models import HealthMeasurement, HealthTarget, SourceRegistry
from app.modules.health.references import SCIENTIFIC_REFERENCES
from app.modules.identity.consents import OPTIONAL_DPDP_CONSENT_TYPES
from app.modules.identity.models import User
from app.modules.platform.models import NotificationPreference


def _register(client, email: str, name: str = "Aarav", *, sex: str = "male"):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1996-05-14",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.put("/api/v1/users/me", headers=headers, json={"biological_sex": sex}).status_code == 200
    return res.json()["user_id"], headers


def test_phase2_alembic_roundtrip_on_isolated_sqlite(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase2_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()

    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    try:
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert {"source_registry", "user_health_screenings"}.issubset(insp.get_table_names())
        meas_cols = {c["name"]: c for c in insp.get_columns("health_measurements")}
        assert meas_cols["weight_kg"]["nullable"] is True
        assert meas_cols["height_cm"]["nullable"] is True
        assert "no_numbers_mode" in {c["name"] for c in insp.get_columns("user_settings")}
        assert "dietary_pattern" in {c["name"] for c in insp.get_columns("user_preferences")}
        eng.dispose()

        command.downgrade(cfg, "a7c4e1b2d904")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert "source_registry" not in insp.get_table_names()
        assert "user_health_screenings" not in insp.get_table_names()
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        assert "source_registry" in inspect(eng).get_table_names()
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_sample_day_is_demo_readonly_and_references_backed_by_db(client, test_db_session):
    db, _ = test_db_session
    sample = client.get("/api/v1/health/sample-day")
    assert sample.status_code == 200
    body = sample.json()
    assert body["is_demo"] is True
    assert body["momentum_pct"] == 68
    assert any(m["status_label"] == "Still open" for m in body["missions"])
    assert body["flow"]["quick_add_preview_ml"] == 250
    assert body["fuel"]["calories_consumed"] > 0
    assert len(body["train"]["exercises"]) >= 2
    assert "not medical diagnosis" in body["non_diagnostic_notice"].lower()

    for model in (User, HealthMeasurement, HealthTarget, ActivitySession, OutboxEvent):
        assert db.query(model).count() == 0

    refs = client.get("/api/v1/health/scientific-references")
    assert refs.status_code == 200
    ref_list = refs.json()["references"]
    assert len(ref_list) == len(SCIENTIFIC_REFERENCES)
    assert len(ref_list) >= 19
    assert all(r["review_status"] == "pending_clinical_signoff" for r in ref_list)
    assert db.query(SourceRegistry).count() == len(SCIENTIFIC_REFERENCES)


@pytest.mark.parametrize(
    ("screening_payload", "expect_reasons", "expect_block_def", "expect_prot_cap"),
    [
        ({"pregnancy_or_breastfeeding": True}, {"pregnancy_or_breastfeeding"}, True, None),
        ({"conditions": ["kidney_disease"]}, {"kidney_renal"}, False, 0.9),
        ({"parq_responses": {"chest_pain": True}}, {"parq_cardiac_or_red_flag"}, True, None),
        ({"ed_safeguard_flag": True, "apply_no_numbers_suggestion": True}, {"ed_safeguard"}, True, None),
    ],
)
def test_screening_triggers_conservative_mode_and_guardrails(
    client, screening_payload: dict, expect_reasons: set[str], expect_block_def: bool, expect_prot_cap: float | None
):
    _, h = _register(client, f"scr_{'_'.join(expect_reasons)}@vital.in", sex="female")
    assert client.post("/api/v1/goals", headers=h, json={"primary_objective": "weight_loss"}).status_code == 201
    meas = client.post(
        "/api/v1/health/measurements",
        headers=h,
        json={"weight_kg": 72.0, "height_cm": 165.0, "activity_level": "moderately_active"},
    )
    assert meas.status_code == 201
    tdee_kcal = meas.json()["metrics"]["tdee_kcal"]

    scr = client.post("/api/v1/health/screening", headers=h, json=screening_payload)
    assert scr.status_code == 200
    sbody = scr.json()
    assert sbody["conservative_mode"] is True
    assert expect_reasons.issubset(set(sbody["conservative_reasons"]))
    assert sbody["block_deficit"] is expect_block_def
    assert sbody["max_protein_per_kg"] == expect_prot_cap

    plan = client.get("/api/v1/health/aura-plan", headers=h).json()
    assert plan["conservative_mode"] is True
    if screening_payload.get("ed_safeguard_flag"):
        assert plan["no_numbers_mode"] is True
        assert plan["calorie_range"] is None
        assert plan["active_target"]["calorie_target_kcal"] is None
        assert plan["explanations"]["calories"]["value"] is None
    elif expect_block_def:
        assert plan["active_target"]["calorie_target_kcal"] >= round(tdee_kcal)
        custom = client.put("/api/v1/health/targets/custom", headers=h, json={"calorie_target_kcal": 1400})
        assert custom.json()["calorie_target_kcal"] >= round(tdee_kcal)
    if expect_prot_cap is not None:
        custom_p = client.put("/api/v1/health/targets/custom", headers=h, json={"protein_g": 180})
        assert custom_p.json()["protein_g"] <= round(72.0 * expect_prot_cap) + 1


def test_aura_plan_explainers_and_prefer_not_to_say_baseline(client):
    _, h_num = _register(client, "auranum@vital.in", sex="male")
    assert client.post("/api/v1/goals", headers=h_num, json={"primary_objective": "weight_loss"}).status_code == 201
    assert client.post(
        "/api/v1/health/measurements",
        headers=h_num,
        json={"weight_kg": 76.0, "height_cm": 175.0, "waist_cm": 88.0, "activity_level": "moderately_active"},
    ).status_code == 201

    plan = client.get("/api/v1/health/aura-plan", headers=h_num).json()
    assert plan["engine_version"] == "vital-health-v2.0.0"
    assert plan["calorie_range"]["min"] < plan["active_target"]["calorie_target_kcal"] < plan["calorie_range"]["max"]
    assert "-5%" in plan["bmr_uncertainty_note"] and "-7%" in plan["bmr_uncertainty_note"]
    assert set(plan["explanations"].keys()) == {"calories", "protein_macros", "hydration", "activity_sleep", "body_context"}
    assert len(plan["references"]) >= 5
    assert plan["is_qualitative_baseline"] is False

    _, h_skip = _register(client, "auraskip@vital.in", sex="other")
    skip_m = client.post("/api/v1/health/measurements", headers=h_skip, json={"activity_level": "lightly_active"})
    assert skip_m.status_code == 201
    assert skip_m.json()["metrics"] is None
    assert skip_m.json()["targets"]["hydration_ml"] == 2000
    assert skip_m.json()["targets"]["daily_steps_target"] == 8000
    assert skip_m.json()["targets"]["calorie_range_min"] is None

    skip_plan = client.get("/api/v1/health/aura-plan", headers=h_skip).json()
    assert skip_plan["is_qualitative_baseline"] is True
    assert skip_plan["calorie_range"] is None
    assert skip_plan["metrics"] is None
    assert skip_plan["explanations"]["calories"]["value"] is None


def test_13_step_resumable_onboarding_consents_jain_and_first_win(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _register(client, "step13@vital.in", sex="female")

    consents = client.get("/api/v1/privacy/consents", headers=h).json()
    by_type = {c["consent_type"]: c for c in consents}
    assert by_type["health_data_processing"]["granted"] is True
    for opt in OPTIONAL_DPDP_CONSENT_TYPES:
        assert by_type[opt]["granted"] is False

    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 3, "step_key": "goal", "finalize": False, "data": {"primary_objective": "general_fitness"}}).status_code == 200
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 4, "step_key": "modalities", "finalize": False, "data": {"modalities": ["calisthenics", "yoga"]}}).status_code == 200
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 5, "step_key": "body_basics", "skipped": True, "finalize": False, "data": {}}).status_code == 200
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 6, "step_key": "food_profile", "finalize": False, "data": {"dietary_pattern": "jain"}}).status_code == 200
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 8, "step_key": "health_screening", "finalize": False, "data": {"ed_safeguard_flag": True, "no_numbers_mode": True, "hide_weight_trends": True}}).status_code == 200
    assert client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 9, "step_key": "reminders", "finalize": False, "data": {"notification_tone": "gentle", "daily_reminder_cap": 3, "quiet_hours_start": "22:00", "quiet_hours_end": "07:30", "social_notifications": False}}).status_code == 200
    st10 = client.post("/api/v1/users/me/onboarding/stage", headers=h, json={"stage": 10, "step_key": "consents", "finalize": False, "data": {"consents": {"photo_analysis": True}}})
    assert st10.status_code == 200
    assert st10.json()["onboarding_completed"] is False

    me = client.get("/api/v1/users/me", headers=h).json()
    assert me["onboarding_stage"] == 10
    assert me["modalities"] == ["calisthenics", "yoga"]
    assert me["dietary_pattern"] == "jain"
    assert me["no_numbers_mode"] is True
    assert me["hide_weight_trends"] is True
    assert me["daily_reminder_cap"] == 3
    assert "food_profile" in me["onboarding_draft"]["steps"]

    with SessionLocal() as db:
        npref = db.get(NotificationPreference, uid)
        assert npref is not None and npref.quiet_hours_start == "22:00" and npref.social_notifications is False

    recs = client.get("/api/v1/nutrition/recommendations", headers=h).json()["suggestions"]
    assert all("chicken" not in s["title"].lower() and "egg" not in s["title"].lower() for s in recs)

    fw1 = client.post("/api/v1/onboarding/first-win", headers=h, json={"choice": "log_water"})
    assert fw1.status_code == 200 and fw1.json()["awarded"] is True and fw1.json()["xp_awarded"] == 15
    assert fw1.json()["total_xp"] == 15 and fw1.json()["hydration_logged_ml"] == 250 and fw1.json()["onboarding_completed"] is True

    fw2 = client.post("/api/v1/onboarding/first-win", headers=h, json={"choice": "log_water"})
    assert fw2.status_code == 200 and fw2.json()["awarded"] is False and fw2.json()["xp_awarded"] == 0 and fw2.json()["total_xp"] == 15
    assert client.get("/api/v1/nutrition/hydration/today", headers=h).json()["logged_ml"] == 250

    _, h_mob = _register(client, "mob13@vital.in", sex="male")
    st13 = client.post("/api/v1/users/me/onboarding/stage", headers=h_mob, json={"stage": 13, "step_key": "first_win", "finalize": True, "data": {}})
    assert st13.status_code == 200 and st13.json()["onboarding_completed"] is True
    fw_mob = client.post("/api/v1/onboarding/first-win", headers=h_mob, json={"choice": "mobility_starter"})
    assert fw_mob.status_code == 200 and fw_mob.json()["awarded"] is True and fw_mob.json()["hydration_logged_ml"] == 0 and fw_mob.json()["xp_awarded"] == 15
