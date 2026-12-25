"""Phase 4 Stage B2 tests: TRAIN v2 periodisation, 2-for-2 progression, PRs, analytics, and wearable sync."""

from datetime import timedelta

import pytest

from app.core.database import user_local_day_bounds
from app.core.feature_flags import set_flag
from app.core.outbox import OutboxEvent
from app.modules.fitness.models import ActivitySession, PersonalRecord, WorkoutSession
from app.modules.fitness.models_recovery import SleepLog
from app.modules.fitness.progression_engine import SKILL_TREE_CHAINS, evaluate_double_progression
from app.modules.gamification.xp_rules import VerificationTier


def _reg(client, email: str, name: str = "Arjun") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1995-08-18", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_modalities_weekly_materialization_deload_readiness_and_rebalance(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h = _reg(client, "train_plan@vital.in")

    for style in ("running", "cycling", "walking", "mobility", "sports", "gym", "calisthenics", "home", "yoga"):
        prop = client.post("/api/v1/workouts/plan/generate", headers=h, json={"training_style": style, "weekly_days": 4, "preview_only": True})
        assert prop.status_code == 200
        days = prop.json()["proposal"]["plan_structure"]
        assert len(days) == 4 and len({d["focus"] for d in days}) == 4
        assert all(len(d["exercises"]) >= 3 for d in days)

    base_gym = client.post("/api/v1/workouts/plan/confirm", headers=h, json={"training_style": "gym", "weekly_days": 4, "week_number": 1})
    assert base_gym.status_code == 201
    gym_body = base_gym.json()
    assert gym_body["is_deload"] is False and len(gym_body["weekly_session_ids"]) == 4
    base_sets_day0 = [ex["sets"] for ex in gym_body["plan"]["plan_structure"][0]["exercises"]]

    week_res = client.get("/api/v1/workouts/sessions/week", headers=h)
    assert week_res.status_code == 200
    week_sessions = week_res.json()["sessions"]
    assert len(week_sessions) == 4
    assert week_sessions[0]["id"] == gym_body["today_session_id"]
    assert [s["scheduled_date"] for s in week_sessions] == sorted(s["scheduled_date"] for s in week_sessions)

    # Low readiness (< 45) + Week 4 deload scaling (~0.55 sets, keeping all exercises)
    assert client.post("/api/v1/recovery/readiness", headers=h, json={"sleep_hours": 4.0, "soreness_1_to_5": 5, "stress_1_to_5": 5, "resting_hr_delta": 10}).status_code == 201
    deload_prop = client.post("/api/v1/workouts/plan/generate", headers=h, json={"training_style": "gym", "weekly_days": 4, "week_number": 4, "preview_only": True}).json()
    assert deload_prop["is_deload"] is True and deload_prop["readiness_adjustment"]["band"] == "recover"
    deload_sets_day0 = [ex["sets"] for ex in deload_prop["proposal"]["plan_structure"][0]["exercises"]]
    assert deload_sets_day0 == [max(1, round(s * 0.55)) for s in base_sets_day0]

    deload_conf = client.post("/api/v1/workouts/plan/confirm", headers=h, json={"training_style": "gym", "weekly_days": 4, "week_number": 4})
    assert deload_conf.status_code == 201
    assert deload_conf.json()["readiness_adjustment"]["band"] == "recover"

    with SessionLocal() as db:
        for old_sid in gym_body["weekly_session_ids"]:
            assert db.get(WorkoutSession, old_sid).status == "cancelled"

    week_deload = client.get("/api/v1/workouts/sessions/week", headers=h).json()["sessions"]
    assert len(week_deload) == 4 and all(s["is_deload"] is True for s in week_deload)
    assert week_deload[0]["readiness_adjusted"] is True

    # Dynamic rebalance ("update_weekly_plan") shifts active unstarted future sessions
    sched = client.get("/api/v1/planner/today", headers=h).json()["items"]
    wo_item = next(i for i in sched if i["activity_type"] == "workout")
    local_today, _, _ = user_local_day_bounds("Asia/Kolkata")
    target_start = local_today + timedelta(days=1)
    reb = client.post("/api/v1/planner/reschedule", headers=h, json={"schedule_item_id": wo_item["id"], "action": "update_weekly_plan", "target_date": str(target_start)})
    assert reb.status_code == 200 and reb.json()["details"]["rebalanced_count"] == 4
    rebalanced_week = client.get("/api/v1/workouts/sessions/week", headers=h).json()["sessions"]
    assert rebalanced_week[0]["scheduled_date"] == str(target_start)
    assert all(s["status"] == "rescheduled" for s in rebalanced_week)


def test_session_prefill_double_progression_multiprs_analytics_and_cardio(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "train_prog@vital.in")

    # Complete 2 sessions hitting top reps on Bench (6-10), Squat (6-10), Incline Push-Up (8-12), while failing 1 set on Lat Pulldown (10-12)
    for idx in range(2):
        gen = client.post("/api/v1/workouts/plan/confirm", headers=h, json={"training_style": "gym", "weekly_days": 3})
        sid = gen.json()["today_session_id"]
        upd = client.put(
            f"/api/v1/workouts/sessions/{sid}",
            headers=h,
            json={
                "status": "completed",
                "session_notes": f"Strong session {idx + 1}",
                "perceived_rpe": 8.0,
                "sets": [
                    {"exercise_name": "Barbell Bench Press", "set_number": 1, "reps": 10, "weight_kg": 60.0, "rpe": 8.0, "rir": 2},
                    {"exercise_name": "Barbell Back Squat", "set_number": 1, "reps": 10, "weight_kg": 100.0, "rpe": 8.5, "rir": 1},
                    {"exercise_name": "Incline Push-Up", "set_number": 1, "reps": 12, "weight_kg": 0.0},
                    {"exercise_name": "Lat Pulldown", "set_number": 1, "reps": 12 if idx == 0 else 9, "weight_kg": 50.0},
                    {"exercise_name": "Plank Hold", "set_number": 1, "reps": 0, "weight_kg": 0.0, "duration_seconds": 60 + idx * 15},
                ],
            },
        )
        assert upd.status_code == 200
        if idx == 0:
            types = {pr["record_type"] for pr in upd.json()["new_prs"]}
            assert {"weight_kg", "estimated_1rm_kg", "max_reps", "hold_seconds"} <= types
            assert upd.json()["session_notes"] == "Strong session 1"
            assert upd.json()["perceived_rpe"] == 8.0
            assert all(s["is_pr"] is True for s in upd.json()["sets"])

    # Create fresh session and inspect Day 1 + Day 2 prefill & 2-for-2 progression recommendations
    fresh = client.post("/api/v1/workouts/plan/confirm", headers=h, json={"training_style": "gym", "weekly_days": 3})
    fresh_sid = fresh.json()["today_session_id"]
    lower_sid = fresh.json()["weekly_session_ids"][1]
    detail = client.get(f"/api/v1/workouts/sessions/{fresh_sid}", headers=h)
    assert detail.status_code == 200
    dbody = detail.json()
    assert dbody["previous_sets_by_exercise"]["Barbell Bench Press"][0]["weight_kg"] == 60.0
    assert dbody["progression_recommendations"][0]["recommended_weight_kg"] == 62.5

    lower_detail = client.get(f"/api/v1/workouts/sessions/{lower_sid}", headers=h)
    assert lower_detail.status_code == 200
    lbody = lower_detail.json()
    assert lbody["previous_sets_by_exercise"]["Barbell Back Squat"][0]["weight_kg"] == 100.0
    assert lbody["progression_recommendations"][0]["increment_kg"] == 5.0

    with SessionLocal() as db:
        recs = evaluate_double_progression(
            db, uid,
            [
                {"name": "Barbell Bench Press", "reps": "6-10"},
                {"name": "Barbell Back Squat", "reps": "6-10"},
                {"name": "Incline Push-Up", "reps": "8-12", "progression_chain": "pushups"},
                {"name": "Lat Pulldown", "reps": "10-12"},
            ],
        )
    by_ex = {r["exercise_name"]: r for r in recs}
    assert by_ex["Barbell Bench Press"]["increment_kg"] == 2.5 and by_ex["Barbell Bench Press"]["recommended_weight_kg"] == 62.5
    assert by_ex["Barbell Back Squat"]["increment_kg"] == 5.0 and by_ex["Barbell Back Squat"]["recommended_weight_kg"] == 105.0
    assert by_ex["Incline Push-Up"]["recommendation_type"] == "advance_progression"
    assert by_ex["Incline Push-Up"]["next_exercise_name"] == "Standard Push-Up"
    assert "Lat Pulldown" not in by_ex

    # Run/cycle pace & distance PRs (lower sec/km is faster!) + activity history
    r1 = client.post("/api/v1/workouts/activities", headers=h, json={"activity_type": "running", "duration_minutes": 30, "distance_km": 5.0})
    assert r1.status_code == 201 and r1.json()["pace_sec_per_km"] == 360.0
    r2 = client.post("/api/v1/workouts/activities", headers=h, json={"activity_type": "running", "duration_minutes": 15, "distance_km": 3.0})
    assert r2.status_code == 201 and r2.json()["pace_sec_per_km"] == 300.0
    r3 = client.post("/api/v1/workouts/activities", headers=h, json={"activity_type": "running", "duration_minutes": 65, "distance_km": 10.0})
    assert r3.status_code == 201 and r3.json()["pace_sec_per_km"] == 390.0
    assert client.post("/api/v1/workouts/activities", headers=h, json={"activity_type": "cycling", "duration_minutes": 40, "distance_km": 20.0}).status_code == 201

    prs = {(p["exercise_name"], p["record_type"]): p["value"] for p in client.get("/api/v1/workouts/personal-records", headers=h).json()}
    assert prs[("Barbell Bench Press", "estimated_1rm_kg")] == pytest.approx(80.0, abs=0.1)
    assert prs[("running", "distance_km")] == 10.0
    assert prs[("running", "fastest_pace_sec_per_km")] == 300.0

    hist = client.get("/api/v1/workouts/activities/history?days=14&activity_type=running", headers=h)
    assert hist.status_code == 200
    assert hist.json()["summary"]["count"] == 3 and hist.json()["summary"]["total_distance_km"] == 18.0
    assert all(it["activity_type"] == "running" for it in hist.json()["items"])

    # Training analytics: weekly primary muscle volume, Epley 1RM, consistency, and 8 skill trees
    an = client.get("/api/v1/workouts/analytics?days=30", headers=h)
    assert an.status_code == 200
    ab = an.json()
    assert ab["weekly_set_volume"]["chest"]["sets"] == 4
    assert ab["weekly_set_volume"]["chest"]["recommended_range"] == "10-20 sets/wk"
    assert ab["estimated_1rms"]["Barbell Back Squat"]["estimated_1rm_kg"] == pytest.approx(133.3, abs=0.1)
    assert len(ab["consistency_calendar"]) >= 1
    assert set(SKILL_TREE_CHAINS) == set(ab["calisthenics_skill_trees"].keys())
    push_rungs = {r["name"]: r for r in ab["calisthenics_skill_trees"]["pushups"]["rungs"]}
    assert push_rungs["Incline Push-Up"]["completed"] is True and push_rungs["Standard Push-Up"]["unlocked"] is True


def test_wearable_sync_consent_gate_idempotency_and_t1_xp(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "wearable@vital.in")

    status_before = client.get("/api/v1/fitness/wearable-sync", headers=h)
    assert status_before.status_code == 200 and status_before.json()["consent_granted"] is False

    payload = {
        "provider": "health_connect",
        "items": [
            {"external_id": "hc-run-1", "data_kind": "running", "duration_minutes": 25, "distance_km": 4.0, "steps": 4800},
            {"external_id": "hc-sleep-1", "data_kind": "sleep", "sleep_hours": 7.8, "quality_1_to_5": 4},
            {"external_id": "hc-hyd-1", "data_kind": "hydration", "hydration_ml": 500},
        ],
    }
    blocked = client.post("/api/v1/fitness/wearable-sync", headers=h, json=payload)
    assert blocked.status_code == 403 and blocked.json()["type"].endswith("/consent_required")

    assert client.put("/api/v1/privacy/consents", headers=h, json={"consent_type": "sensor_health_sync", "granted": True}).status_code == 200

    synced = client.post("/api/v1/fitness/wearable-sync", headers=h, json=payload)
    assert synced.status_code == 201
    sbody = synced.json()
    assert sbody["synced_count"] == 3 and sbody["deduped_count"] == 0
    assert sbody["verification_tier"] == VerificationTier.T1_SENSOR.value and sbody["xp_awarded_total"] == 40

    dup = client.post("/api/v1/fitness/wearable-sync", headers=h, json=payload)
    assert dup.status_code == 201 and dup.json()["synced_count"] == 0 and dup.json()["deduped_count"] == 3 and dup.json()["xp_awarded_total"] == 0

    with SessionLocal() as db:
        acts = db.query(ActivitySession).filter(ActivitySession.user_id == uid, ActivitySession.sync_provider == "health_connect").all()
        assert len(acts) == 2 and all(a.sensor_supported is True for a in acts)
        assert db.query(SleepLog).filter(SleepLog.user_id == uid, SleepLog.source == "health_connect").count() == 1
        assert db.query(PersonalRecord).filter(PersonalRecord.user_id == uid, PersonalRecord.exercise_name == "running").count() == 2
        ev = db.query(OutboxEvent).filter(OutboxEvent.event_type == "ACTIVITY_CAPTURED", OutboxEvent.aggregate_id == acts[0].id).one()
        assert ev.payload["verification_tier"] == VerificationTier.T1_SENSOR.value

        set_flag(db, "wearable_health_sync", False, actor_id="admin")
    assert client.post("/api/v1/fitness/wearable-sync", headers=h, json=payload).status_code == 403
