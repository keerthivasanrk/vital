"""Phase 4 Stage B1-B integration and unit tests for FLOW v2 hydration and REST recovery."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.core.outbox import OutboxEvent
from app.modules.fitness.models import ActivitySession
from app.modules.platform.notification_scheduler import compute_smart_hydration_schedule


def _register(client, email: str, name: str = "Kavya") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-07-12",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_flow_renal_cap_eah_bhi_electrolytes_undo_and_history(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _register(client, "flow_bhi@vital.in")

    assert client.post(
        "/api/v1/health/measurements",
        headers=h,
        json={"weight_kg": 95.0, "height_cm": 178.0, "activity_level": "moderately_active"},
    ).status_code == 201
    assert client.post("/api/v1/health/screening", headers=h, json={"conditions": ["kidney_disease"]}).status_code == 200

    today_renal = client.get("/api/v1/nutrition/hydration/today?hot_climate=true&exercise_minutes=90", headers=h)
    assert today_renal.status_code == 200
    body = today_renal.json()
    assert body["target_ml"] <= 2500
    assert body["conservative_mode"] is True
    assert body["hourly_clearance_cap_ml"] == 800
    assert "800 mL" in body["eah_caution_note"]
    assert any("renal" in n.lower() for n in body["conservative_notes"])
    assert "ors_electrolyte" in body["beverage_catalog"]

    clin = client.get("/api/v1/nutrition/hydration/today?clinician_limit_ml=1800", headers=h)
    assert clin.status_code == 200 and clin.json()["target_ml"] == 1800

    ors = client.post(
        "/api/v1/nutrition/hydration/log",
        headers={**h, "Idempotency-Key": "flow-ors-1"},
        json={"amount_ml": 500, "beverage_type": "ors_electrolyte", "note": "Post-run ORS"},
    )
    assert ors.status_code == 201
    assert ors.json()["hydration_factor"] == 1.15
    assert ors.json()["effective_ml"] == 575
    assert ors.json()["electrolytes"] == {"sodium_mg": 490.0, "potassium_mg": 156.0}

    tea = client.post("/api/v1/nutrition/hydration/log", headers=h, json={"amount_ml": 250, "beverage_type": "tea"})
    assert tea.status_code == 201 and tea.json()["hydration_factor"] == 0.92 and tea.json()["effective_ml"] == 230

    mid = client.get("/api/v1/nutrition/hydration/today", headers=h).json()
    assert mid["logged_ml"] == 750 and mid["effective_logged_ml"] == 805
    assert mid["electrolytes_today"] == {"sodium_mg": 490.0, "potassium_mg": 206.0}
    assert len(mid["timeline"]) == 2

    undone = client.delete(f"/api/v1/nutrition/hydration/log/{tea.json()['id']}", headers=h)
    assert undone.status_code == 200 and undone.json()["logged_ml"] == 500 and undone.json()["effective_logged_ml"] == 575
    assert len(undone.json()["timeline"]) == 1
    assert client.delete(f"/api/v1/nutrition/hydration/log/{tea.json()['id']}", headers=h).status_code == 404

    ist = ZoneInfo("Asia/Kolkata")
    ist_yesterday = datetime.now(ist).date() - timedelta(days=1)
    late_ist_utc = datetime.combine(ist_yesterday, datetime.max.time().replace(hour=23, minute=50), tzinfo=ist).astimezone(UTC)
    with SessionLocal() as db:
        db.add(
            ActivitySession(
                user_id=uid,
                activity_type="hydration",
                hydration_ml=300,
                beverage_type="buttermilk",
                hydration_factor=1.05,
                electrolytes_json={"sodium_mg": 168.0, "potassium_mg": 348.0},
                recorded_at=late_ist_utc,
            )
        )
        db.commit()

    hist = client.get("/api/v1/nutrition/hydration/history?days=7", headers=h)
    assert hist.status_code == 200
    by_day = {row["date"]: row for row in hist.json()["history"]}
    assert len(by_day) == 7
    assert by_day[ist_yesterday.isoformat()] == {"date": ist_yesterday.isoformat(), "logged_ml": 300, "effective_ml": 315, "entries_count": 1}


def test_flow_bottle_presets_crud_and_smart_reminders(client):
    _, h = _register(client, "flow_presets@vital.in")

    initial = client.get("/api/v1/nutrition/hydration/presets", headers=h)
    assert initial.status_code == 200
    assert {p["label"] for p in initial.json()["presets"]} >= {"Glass 250 mL", "Bottle 500 mL", "Sipper 750 mL"}

    created = client.post(
        "/api/v1/nutrition/hydration/presets",
        headers=h,
        json={"label": "Copper Flask", "volume_ml": 1000, "beverage_type": "water", "is_default": True},
    )
    assert created.status_code == 201
    preset_id = created.json()["preset"]["id"]

    updated = client.post(
        "/api/v1/nutrition/hydration/presets",
        headers=h,
        json={"id": preset_id, "label": "Copper Flask", "volume_ml": 950, "beverage_type": "buttermilk"},
    )
    assert updated.status_code == 201 and updated.json()["preset"]["volume_ml"] == 950
    assert updated.json()["preset"]["beverage_type"] == "buttermilk"

    deleted = client.delete(f"/api/v1/nutrition/hydration/presets/{preset_id}", headers=h)
    assert deleted.status_code == 200 and deleted.json()["deleted"] is True
    assert all(p["id"] != preset_id for p in deleted.json()["presets"])

    tz = ZoneInfo("Asia/Kolkata")
    quiet_res = compute_smart_hydration_schedule(
        now_local=datetime(2026, 12, 25, 23, 0, tzinfo=tz),
        logged_ml=500, target_ml=2400, last_log_local=None, workout_completed_recently=False,
        hot_climate=False, quiet_hours_start="22:30", quiet_hours_end="07:00", daily_cap=3, enabled=True,
    )
    assert quiet_res["scheduled_times"] == [] and "quiet_hours_active" in quiet_res["suppressed_reasons"]

    cooldown_res = compute_smart_hydration_schedule(
        now_local=datetime(2026, 12, 25, 11, 0, tzinfo=tz),
        logged_ml=500, target_ml=2400, last_log_local=datetime(2026, 12, 25, 10, 30, tzinfo=tz),
        workout_completed_recently=True, hot_climate=True, quiet_hours_start="22:30", quiet_hours_end="07:00", daily_cap=3, enabled=True,
    )
    assert "recent_log_cooldown" in cooldown_res["suppressed_reasons"]
    assert cooldown_res["post_workout_boost"] is True and cooldown_res["post_workout_boost_note"] is not None
    assert len(cooldown_res["scheduled_times"]) <= 3
    assert all("12:00" <= slot < "22:30" for slot in cooldown_res["scheduled_times"])

    goal_res = compute_smart_hydration_schedule(
        now_local=datetime(2026, 12, 25, 15, 0, tzinfo=tz),
        logged_ml=2500, target_ml=2400, last_log_local=None, workout_completed_recently=False,
        hot_climate=False, quiet_hours_start="22:30", quiet_hours_end="07:00", daily_cap=3, enabled=True,
    )
    assert goal_res["scheduled_times"] == [] and "goal_reached" in goal_res["suppressed_reasons"]

    assert client.post("/api/v1/nutrition/hydration/log", headers=h, json={"amount_ml": 300}).status_code == 201
    rem = client.get("/api/v1/nutrition/hydration/reminders", headers=h)
    assert rem.status_code == 200 and "recent_log_cooldown" in rem.json()["suppressed_reasons"]


def test_rest_sleep_readiness_protocols_and_planned_recovery_day(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h = _register(client, "rest_user@vital.in")

    s1 = client.post(
        "/api/v1/recovery/sleep",
        headers=h,
        json={"bedtime_utc": "2026-12-23T17:30:00Z", "wake_time_utc": "2026-12-24T01:30:00Z", "quality_1_to_5": 4},
    )
    assert s1.status_code == 201 and s1.json()["duration_hours"] == 8.0 and s1.json()["within_aasm_target"] is True

    s2 = client.post("/api/v1/recovery/sleep", headers=h, json={"duration_hours": 6.0, "quality_1_to_5": 3})
    assert s2.status_code == 201 and s2.json()["within_aasm_target"] is False

    sleep_list = client.get("/api/v1/recovery/sleep", headers=h)
    assert sleep_list.status_code == 200
    assert sleep_list.json()["summary"]["avg_duration_hours"] == 7.0
    assert sleep_list.json()["summary"]["within_target_count"] == 1
    assert (sleep_list.json()["summary"]["aasm_min_hours"], sleep_list.json()["summary"]["aasm_max_hours"]) == (7.0, 9.0)

    low_r = client.post(
        "/api/v1/recovery/readiness",
        headers=h,
        json={"sleep_hours": 4.0, "soreness_1_to_5": 5, "stress_1_to_5": 5, "resting_hr_delta": 8},
    )
    assert low_r.status_code == 201 and low_r.json()["band"] == "recover" and low_r.json()["score"] < 45
    assert low_r.json()["suggests_recovery_scale"] is True
    assert sum(low_r.json()["weights"].values()) == pytest.approx(1.0)
    assert "aasm-sleep-2015" in low_r.json()["source_ids"]

    high_r = client.post(
        "/api/v1/recovery/readiness",
        headers=h,
        json={"sleep_hours": 8.0, "soreness_1_to_5": 1, "stress_1_to_5": 1},
    )
    assert high_r.status_code == 201 and high_r.json()["band"] == "primed" and high_r.json()["suggests_recovery_scale"] is False
    assert sum(high_r.json()["weights"].values()) == pytest.approx(1.0)

    read_list = client.get("/api/v1/recovery/readiness", headers=h)
    assert read_list.status_code == 200 and read_list.json()["latest"]["id"] == high_r.json()["id"]

    sess = client.post("/api/v1/recovery/sessions", headers=h, json={"protocol_key": "box_breathing", "note": "Calm reset"})
    assert sess.status_code == 201 and sess.json()["category"] == "breathwork" and sess.json()["duration_minutes"] == 5
    assert sess.json()["momentum_counted"] is True
    assert client.post("/api/v1/recovery/sessions", headers=h, json={"protocol_key": "unknown_proto"}).status_code == 400

    with SessionLocal() as db:
        assert db.query(OutboxEvent).filter(OutboxEvent.aggregate_id == sess.json()["id"], OutboxEvent.event_type == "ACTIVITY_CAPTURED").count() == 1

    planned = client.post("/api/v1/recovery/planned-day", headers=h, json={"note": "Planned rest day after intense week"})
    assert planned.status_code == 200
    ov = planned.json()
    assert ov["is_planned_recovery_day"] is True and ov["recovery_grace_days_remaining"] == 2
    assert "box_breathing" in ov["protocol_catalog"]

    sched = client.get("/api/v1/planner/today", headers=h).json()["items"]
    rec_item = next(i for i in sched if i["activity_type"] == "recovery")
    assert rec_item["status"] == "done" and rec_item["title"] == "Planned Recovery Day"
    assert rec_item["details"]["is_planned_recovery_day"] is True
