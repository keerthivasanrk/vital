"""Phase 0 Track 2 defect regression tests (D11-D13 missions, workout transitions, hydration)."""

import base64
import io
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from PIL import Image

from app.core.outbox import OutboxEvent
from app.modules.fitness.models import DailyScheduleItem


def _register_user(client, *, email: str) -> tuple[str, dict[str, str]]:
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
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_sharp_two_tone_b64() -> str:
    img = Image.new("RGB", (128, 128), (40, 120, 200))
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), (220, 200, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def test_d11_missions_workout_transitions_and_hydration_validation(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register_user(client, email="d11_m1@vital.in")

    sched_res = client.get("/api/v1/planner/today", headers=h1)
    assert sched_res.status_code == 200
    items = sched_res.json()["items"]
    assert all(i["status"] in {"upcoming", "due", "overdue", "skipped", "adapted", "done"} for i in items)

    with SessionLocal() as db:
        now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
        db_items = db.query(DailyScheduleItem).filter(DailyScheduleItem.user_id == u1_id).all()
        db_items[0].scheduled_time = (now_ist + timedelta(hours=2)).strftime("%H:%M")
        db_items[1].scheduled_time = now_ist.strftime("%H:%M")
        db_items[2].scheduled_time = (now_ist - timedelta(hours=3)).strftime("%H:%M")
        id_up = db_items[0].id if (now_ist + timedelta(hours=2)).date() == now_ist.date() else None
        id_due = db_items[1].id
        id_over = db_items[2].id if (now_ist - timedelta(hours=3)).date() == now_ist.date() else None
        db.commit()

    refreshed = {i["id"]: i["status"] for i in client.get("/api/v1/planner/today", headers=h1).json()["items"]}
    if id_up:
        assert refreshed[id_up] == "upcoming"
    assert refreshed[id_due] == "due"
    if id_over:
        assert refreshed[id_over] == "overdue"

    workout_item = next(i for i in items if i["activity_type"] == "workout")
    r1 = client.post("/api/v1/planner/reschedule", headers=h1, json={"schedule_item_id": workout_item["id"], "action": "shorter_session"})
    r2 = client.post("/api/v1/planner/reschedule", headers=h1, json={"schedule_item_id": workout_item["id"], "action": "shorter_session"})
    assert r1.status_code == 200 and r2.status_code == 200
    assert r2.json()["status"] == "adapted" and r2.json()["title"].count("20-min Express Home Session") == 1

    move_item = next(i for i in items if i["activity_type"] == "movement")
    comp = client.post(f"/api/v1/planner/today/{move_item['id']}/complete", headers={**h1, "Idempotency-Key": "comp-move-1"})
    assert comp.status_code == 200 and comp.json()["status"] == "done"
    assert comp.json()["verification_tier"] == "T0_self_report" and comp.json()["xp_awarded"] == 10 and comp.json()["battle_eligible"] is False
    assert client.post(f"/api/v1/planner/today/{move_item['id']}/skip", headers=h1).status_code == 409

    rec_item = next(i for i in items if i["activity_type"] == "recovery")
    sk = client.post(f"/api/v1/planner/today/{rec_item['id']}/skip", headers=h1)
    assert sk.status_code == 200 and sk.json()["status"] == "skipped"

    gen = client.post("/api/v1/workouts/plan/confirm", headers=h1, json={"training_style": "home", "weekly_days": 4})
    ws_id = gen.json()["today_session_id"]
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "completed"}).status_code == 200
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "completed"}).status_code == 200
    assert client.put(f"/api/v1/workouts/sessions/{ws_id}", headers=h1, json={"status": "scheduled"}).status_code == 409
    with SessionLocal() as db:
        assert db.query(OutboxEvent).filter(OutboxEvent.aggregate_id == ws_id, OutboxEvent.event_type == "WORKOUT_COMPLETED").count() == 1

    hyd_self = client.post("/api/v1/nutrition/hydration/log", headers={**h1, "Idempotency-Key": "hyd-self-1"}, json={"amount_ml": 350})
    assert hyd_self.status_code == 201 and hyd_self.json()["verification_label"] == "Self Reported"
    assert client.post("/api/v1/nutrition/hydration/log", headers={**h1, "Idempotency-Key": "hyd-self-1"}, json={"amount_ml": 350}).json()["id"] == hyd_self.json()["id"]
    assert client.post("/api/v1/nutrition/hydration/log", headers={**h1, "Idempotency-Key": "hyd-self-1"}, json={"amount_ml": 500}).status_code == 409
    assert client.post("/api/v1/nutrition/hydration/log", headers=h1, json={"amount_ml": 250, "evidence_id": "missing-ev"}).status_code == 404

    meal_sess = client.post("/api/v1/verification/session", headers=h1, json={"activity_type": "eating_lunch"}).json()
    meal_ev = client.post(
        "/api/v1/verification/submit",
        headers=h1,
        json={"session_id": meal_sess["session_id"], "nonce": meal_sess["nonce"], "capture_source": "in_app_camera", "image_base64": _make_sharp_two_tone_b64()},
    ).json()
    assert client.post("/api/v1/nutrition/hydration/log", headers=h1, json={"amount_ml": 250, "evidence_id": meal_ev["evidence_id"]}).status_code == 400
    assert client.post("/api/v1/gamification/award-activity", headers=h1, json={"activity_code": "complete_workout", "source_event_key": "mismatch:1", "evidence_id": meal_ev["evidence_id"]}).status_code == 400
