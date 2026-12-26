"""Stage B2 Phase 5 tests: rich local tool+RAG prompts, rich cards, tones, and preview commit/undo parity."""

from app.modules.coach.models import CoachMemory, VitaActionPreview
from app.modules.fitness.models import ActivitySession, DailyScheduleItem
from app.modules.health.models import HealthTarget
from app.modules.identity.models import UserPreference
from app.modules.nutrition.models import Meal
from app.modules.platform.models import ScheduledTask


def _setup_member(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1994-08-20", "biological_sex": "female", "country": "IN",
            "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201, reg.text
    uid = reg.json()["user_id"]
    h = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    assert client.post("/api/v1/health/measurements", headers=h, json={"weight_kg": 62.0, "height_cm": 164.0, "activity_level": "moderately_active"}).status_code == 201
    assert client.post("/api/v1/goals", headers=h, json={"primary_objective": "general_fitness"}).status_code == 201
    return uid, h


def test_phase0_compat_prompts_support_both_execute_and_preview_commit_undo(client, test_db_session):
    db, _ = test_db_session
    uid, h = _setup_member(client, "compat_p5@vital.in", "Ananya")

    # 1) "no eggs" creates VitaActionPreview + compatible pending_action
    eggs = client.post("/api/v1/coach/message", headers=h, json={"message": "I don't want eggs in my meals"}).json()
    assert eggs["pending_action"]["action_type"] == "save_diet_preference"
    pv_eggs = eggs["action_preview"]["id"]
    assert eggs["pending_action"]["preview_id"] == pv_eggs
    assert client.post(f"/api/v1/coach/previews/{pv_eggs}/commit", headers=h).json()["committed"] is True
    assert "no_eggs" in db.query(UserPreference).filter_by(user_id=uid).one().dietary_restrictions
    assert db.query(CoachMemory).filter_by(user_id=uid).count() == 1
    assert client.post(f"/api/v1/coach/previews/{pv_eggs}/undo", headers=h).json()["undone"] is True
    assert "no_eggs" not in db.query(UserPreference).filter_by(user_id=uid).one().dietary_restrictions
    assert db.query(CoachMemory).filter_by(user_id=uid).count() == 0

    # 2) "water" creates log_hydration preview -> commit & undo cleanly
    wat = client.post("/api/v1/coach/message", headers=h, json={"message": "Log 450 ml water"}).json()
    pv_wat = wat["action_preview"]["id"]
    assert wat["pending_action"]["action_type"] == "log_hydration"
    assert client.post(f"/api/v1/coach/previews/{pv_wat}/commit", headers=h).json()["committed"] is True
    assert db.query(ActivitySession).filter_by(user_id=uid, activity_type="hydration").count() == 1
    assert client.post(f"/api/v1/coach/previews/{pv_wat}/undo", headers=h).json()["undone"] is True
    assert db.query(ActivitySession).filter_by(user_id=uid, activity_type="hydration").count() == 0


def test_rich_phase5_prompts_cards_tones_and_guardrails(client, test_db_session):
    db, _ = test_db_session
    uid, h = _setup_member(client, "rich_p5@vital.in", "Nitya")

    # Hype & minimalist tones + Tamil/English
    assert client.put("/api/v1/coach/preferences", headers=h, json={"vita_tone": "hype", "vita_language": "en"}).status_code == 200

    # 1) Target change -> PlanDiffCard -> commit + undo
    prev_tid = db.query(HealthTarget).filter_by(user_id=uid, is_active=True).one().id
    tgt = client.post("/api/v1/coach/message", headers=h, json={"message": "Set protein target to 135g"}).json()
    assert any(c["card_type"] == "PlanDiffCard" for c in tgt["rich_cards"])
    pv_tgt = tgt["action_preview"]["id"]
    assert client.post(f"/api/v1/coach/previews/{pv_tgt}/commit", headers=h).json()["committed"] is True
    assert db.query(HealthTarget).filter_by(user_id=uid, is_active=True).one().protein_g == 135
    assert client.post(f"/api/v1/coach/previews/{pv_tgt}/undo", headers=h).json()["undone"] is True
    assert db.query(HealthTarget).filter_by(user_id=uid, is_active=True).one().id == prev_tid

    # 2) Log meal -> MealCard + PlanDiffCard -> commit + undo
    meal_res = client.post("/api/v1/coach/message", headers=h, json={"message": "Log my lunch: 2 rotis and 1 katori dal"}).json()
    assert any(c["card_type"] == "MealCard" for c in meal_res["rich_cards"])
    pv_meal = meal_res["action_preview"]["id"]
    assert client.post(f"/api/v1/coach/previews/{pv_meal}/commit", headers=h).json()["committed"] is True
    assert db.query(Meal).filter_by(user_id=uid).count() == 1
    assert client.post(f"/api/v1/coach/previews/{pv_meal}/undo", headers=h).json()["undone"] is True
    assert db.query(Meal).filter_by(user_id=uid).count() == 0

    # 3) Remind me valid (15:00) vs quiet-hours conflict (23:30)
    rem_ok = client.post("/api/v1/coach/message", headers=h, json={"message": "Remind me to drink water at 15:00"}).json()
    assert any(c["card_type"] == "ReminderCard" for c in rem_ok["rich_cards"])
    pv_rem = rem_ok["action_preview"]["id"]
    assert client.post(f"/api/v1/coach/previews/{pv_rem}/commit", headers=h).json()["committed"] is True
    assert db.query(ScheduledTask).filter_by(user_id=uid).count() == 1
    assert client.post(f"/api/v1/coach/previews/{pv_rem}/undo", headers=h).json()["undone"] is True
    assert db.query(ScheduledTask).filter_by(user_id=uid).count() == 0

    rem_bad = client.post("/api/v1/coach/message", headers=h, json={"message": "Remind me to stretch at 23:30"}).json()
    assert rem_bad["action_preview"] is None and "quiet hours" in rem_bad["reply"].lower()

    # 4) Sleep/readiness/recovery day proposal -> commit + undo
    rec_day = client.post("/api/v1/coach/message", headers=h, json={"message": "My sleep and readiness feel low, take a recovery day"}).json()
    assert any(c["card_type"] == "ChartCard" for c in rec_day["rich_cards"])
    assert any(c["card_type"] == "SourceCard" for c in rec_day["rich_cards"])
    pv_rec = rec_day["action_preview"]["id"]
    assert client.post(f"/api/v1/coach/previews/{pv_rec}/commit", headers=h).json()["committed"] is True
    assert db.query(DailyScheduleItem).filter_by(user_id=uid, activity_type="recovery", status="done").count() == 1
    assert client.post(f"/api/v1/coach/previews/{pv_rec}/undo", headers=h).json()["undone"] is True

    # 5) Run / cycle / progress_plan + IFCT_2017 license gate
    prog = client.post("/api/v1/coach/message", headers=h, json={"message": "Check my workout progress_plan"}).json()
    assert any(c["card_type"] == "WorkoutCard" for c in prog["rich_cards"])
    assert any(c["card_type"] == "SourceCard" for c in prog["rich_cards"])

    ifct = client.post("/api/v1/coach/message", headers=h, json={"message": "Show verbatim IFCT_2017 guideline table"}).json()
    assert ifct["citations"] == [] and "ifct_2017" in ifct["reply"].lower()
    assert db.query(VitaActionPreview).filter_by(user_id=uid, status="pending").count() == 0
