"""Phase 6 Stage B2 tests: category-fair Battles, private invites, handicap scoring, settlement, and Crew Sprints."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.modules.fitness.models import ActivitySession, PersonalRecord, WorkoutSession
from app.modules.gamification.models import Challenge, ChallengeResult, XpLedger
from app.modules.verification.models import ActivityEvidence, CaptureSession


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-04-12",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _ist_utc(d, hour: int = 12) -> datetime:
    return datetime.combine(d, time(hour, 0), tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(UTC)


def _add_evidence(
    db, *, user_id: str, activity_type: str, nonce: str, provider_name: str, is_demo: bool = False,
    sensor_supported: bool = False, quality_metrics: dict[str, bool] | None = None, created_at: datetime | None = None,
) -> str:
    now = created_at or datetime.now(UTC)
    cap = CaptureSession(user_id=user_id, activity_type=activity_type, nonce=nonce, device_integrity_ok=True, expires_at=now + timedelta(minutes=15))
    db.add(cap)
    db.flush()
    ev = ActivityEvidence(
        user_id=user_id, session_id=cap.id, activity_type=activity_type, storage_bucket="vital-evidence-private",
        storage_key=f"users/{user_id}/{nonce}.jpg", sha256_hash=nonce.ljust(64, "0")[:64], phash_hex="0123456789abcdef",
        status="evidence_accepted", ai_confidence=0.95, is_demo=is_demo, provider_name=provider_name,
        sensor_supported=sensor_supported, quality_metrics=quality_metrics, created_at=now,
    )
    db.add(ev)
    db.flush()
    return ev.id


@pytest.mark.parametrize("bad_category", ["weight_loss", "calories", "fasting", "unknown_metric"])
def test_banned_and_unknown_battle_categories_rejected_422(client, bad_category):
    _, h1 = _reg(client, f"ban_{bad_category}@vital.in", "Aditi")
    res = client.post("/api/v1/gamification/challenges", headers=h1, json={"title": "Invalid Battle", "category": bad_category})
    assert res.status_code == 422
    assert res.json()["type"].endswith("/unsupported_battle_category")


def test_allowed_battle_categories_and_private_invites_workflow(client):
    u1_id, h1 = _reg(client, "bat_u1@vital.in", "Aarav")
    u2_id, h2 = _reg(client, "bat_u2@vital.in", "Meera")
    _, h3 = _reg(client, "bat_u3@vital.in", "Rohan")

    for cat in ("consistency", "steps", "hydration", "workouts", "calisthenics", "prs"):
        ok = client.post("/api/v1/gamification/challenges", headers=h1, json={"title": f"{cat.title()} 7d", "category": cat, "duration_days": 7})
        assert ok.status_code == 201
        assert ok.json()["visibility"] == "private" and ok.json()["handicap_mode"] == "improvement"

    priv = client.post(
        "/api/v1/gamification/challenges", headers=h1,
        json={"title": "Private Steps Duel", "category": "steps", "duration_days": 7, "invitee_user_ids": [u2_id]},
    )
    assert priv.status_code == 201
    cid, code = priv.json()["id"], priv.json()["invite_code"]
    assert code and code.startswith("BAT-")

    assert any(c["id"] == cid for c in client.get("/api/v1/gamification/challenges", headers=h1).json())
    assert any(c["id"] == cid for c in client.get("/api/v1/gamification/challenges", headers=h2).json())
    assert all(c["id"] != cid for c in client.get("/api/v1/gamification/challenges", headers=h3).json())
    assert client.post(f"/api/v1/gamification/challenges/{cid}/join", headers=h3).status_code == 403
    assert client.get(f"/api/v1/gamification/challenges/{cid}/standings", headers=h3).status_code == 403

    invs = client.get("/api/v1/gamification/challenges/invites", headers=h2).json()["items"]
    assert len(invs) == 1 and invs[0]["challenge_id"] == cid and invs[0]["status"] == "pending"
    assert client.post(f"/api/v1/gamification/challenges/invites/{invs[0]['id']}/respond", headers=h3, json={"action": "accept"}).status_code == 403

    dec = client.post(f"/api/v1/gamification/challenges/invites/{invs[0]['id']}/respond", headers=h2, json={"action": "decline"})
    assert dec.status_code == 200 and dec.json()["status"] == "declined" and dec.json()["joined"] is False
    acc = client.post(f"/api/v1/gamification/challenges/invites/{invs[0]['id']}/respond", headers=h2, json={"action": "accept"})
    assert acc.status_code == 200 and acc.json()["status"] == "accepted" and acc.json()["joined"] is True

    by_code = client.post("/api/v1/gamification/challenges/join-by-code", headers=h3, json={"invite_code": code.lower()})
    assert by_code.status_code == 200 and by_code.json()["joined"] is True and by_code.json()["challenge_id"] == cid
    assert len(client.get(f"/api/v1/gamification/challenges/{cid}/standings", headers=h3).json()["entries"]) == 3


def test_improvement_handicap_tiers_and_idempotent_battle_settlement(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _reg(client, "hc_u1@vital.in", "VetRunner")
    u2_id, h2 = _reg(client, "hc_u2@vital.in", "NewStarter")
    u3_id, h3 = _reg(client, "hc_u3@vital.in", "SensorWalker")
    u4_id, h4 = _reg(client, "hc_u4@vital.in", "DemoLogger")

    ch = client.post(
        "/api/v1/gamification/challenges", headers=h1,
        json={"title": "Fair Steps Sprint", "category": "steps", "duration_days": 7, "invitee_user_ids": [u2_id, u3_id, u4_id]},
    )
    assert ch.status_code == 201
    cid, code = ch.json()["id"], ch.json()["invite_code"]
    for hdr in (h2, h3, h4):
        assert client.post("/api/v1/gamification/challenges/join-by-code", headers=hdr, json={"invite_code": code}).status_code == 200

    with SessionLocal() as db:
        start_d = db.get(Challenge, cid).start_date
        base_dt, cur_dt = _ist_utc(start_d - timedelta(days=2)), _ist_utc(start_d)
        db.add_all([
            ActivitySession(user_id=u1_id, activity_type="walking", steps=10000, recorded_at=base_dt),
            ActivitySession(user_id=u2_id, activity_type="walking", steps=2000, recorded_at=base_dt),
            ActivitySession(user_id=u1_id, activity_type="walking", steps=12000, recorded_at=cur_dt),
            ActivitySession(user_id=u2_id, activity_type="walking", steps=4000, recorded_at=cur_dt),
            ActivitySession(user_id=u3_id, activity_type="walking", steps=3000, sensor_supported=True, recorded_at=cur_dt),
            ActivitySession(user_id=u4_id, activity_type="walking", steps=1500, recorded_at=cur_dt),
        ])
        _add_evidence(db, user_id=u1_id, activity_type="walking", nonce="n_pose", provider_name="movenet_pose", quality_metrics={"pose_verified": True}, created_at=cur_dt)
        _add_evidence(db, user_id=u2_id, activity_type="walking", nonce="n_cam", provider_name="openai_vision", created_at=cur_dt)
        _add_evidence(db, user_id=u4_id, activity_type="walking", nonce="n_demo", provider_name="demo", is_demo=True, sensor_supported=True, created_at=cur_dt)
        db.commit()

    standings = client.get(f"/api/v1/gamification/challenges/{cid}/standings", headers=h1)
    assert standings.status_code == 200
    entries = standings.json()["entries"]
    assert [e["user_id"] for e in entries] == [u3_id, u2_id, u4_id, u1_id]
    by_uid = {e["user_id"]: e for e in entries}
    assert by_uid[u2_id]["handicap_score"] == 200.0 and by_uid[u2_id]["improvement_pct"] == 100.0
    assert by_uid[u1_id]["handicap_score"] == 120.0 and by_uid[u1_id]["improvement_pct"] == 20.0
    assert by_uid[u1_id]["verification_tier"] == "pose_verified"
    assert by_uid[u2_id]["verification_tier"] == "camera_verified"
    assert by_uid[u3_id]["verification_tier"] == "sensor_verified"
    assert by_uid[u4_id]["verification_tier"] == "logged"

    assert client.post(f"/api/v1/gamification/challenges/{cid}/finalize", headers=h2).status_code == 403
    fin1 = client.post(f"/api/v1/gamification/challenges/{cid}/finalize", headers=h1)
    assert fin1.status_code == 200
    body1 = fin1.json()
    assert body1["is_active"] is False and body1["already_finalized"] is False
    assert "rhythm" in body1["summary"].lower() and "lose" not in body1["summary"].lower()
    assert body1["xp_awards"][u1_id]["xp_amount"] == 100 and body1["xp_awards"][u2_id]["xp_amount"] == 100
    assert body1["xp_awards"][u3_id]["xp_amount"] == 100 and body1["xp_awards"][u4_id]["xp_amount"] == 5

    fin2 = client.post(f"/api/v1/gamification/challenges/{cid}/finalize", headers=h1)
    assert fin2.status_code == 200 and fin2.json()["already_finalized"] is True
    with SessionLocal() as db:
        assert db.query(ChallengeResult).filter(ChallengeResult.challenge_id == cid).count() == 4
        assert db.query(XpLedger).filter(XpLedger.activity_code == "weekly_challenge", XpLedger.user_id == u1_id).count() == 1

    ch2 = client.post("/api/v1/gamification/challenges", headers=h1, json={"title": "PRs Cap Check", "category": "prs"}).json()
    with SessionLocal() as db:
        db.add(PersonalRecord(user_id=u1_id, exercise_name="Push-Up", record_type="reps", value=25, achieved_at=_ist_utc(db.get(Challenge, ch2["id"]).start_date)))
        db.commit()
    fin_cap = client.post(f"/api/v1/gamification/challenges/{ch2['id']}/finalize", headers=h1).json()
    assert fin_cap["xp_awards"][u1_id]["reason"] == "daily_xp_cap_reached"


def test_raw_battle_hydration_workouts_prs_and_crew_sprint(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _reg(client, "crew_b1@vital.in", "Kiran")
    u2_id, h2 = _reg(client, "crew_b2@vital.in", "Zoya")

    raw_hyd = client.post("/api/v1/gamification/challenges", headers=h1, json={"title": "Hydration Raw", "category": "hydration", "visibility": "public", "handicap_mode": "raw", "invitee_user_ids": [u2_id]}).json()
    assert client.post("/api/v1/gamification/challenges/join-by-code", headers=h2, json={"invite_code": raw_hyd["invite_code"]}).status_code == 200
    assert client.post("/api/v1/nutrition/hydration/log", headers=h1, json={"amount_ml": 500, "beverage_type": "water"}).status_code == 201
    assert client.post("/api/v1/nutrition/hydration/log", headers=h2, json={"amount_ml": 900, "beverage_type": "water"}).status_code == 201
    rows = client.get(f"/api/v1/gamification/challenges/{raw_hyd['id']}/standings", headers=h1).json()["entries"]
    assert [r["user_id"] for r in rows] == [u2_id, u1_id] and rows[0]["handicap_score"] == 900.0

    wo_bat = client.post("/api/v1/gamification/challenges", headers=h1, json={"title": "Workouts 7d", "category": "workouts", "visibility": "friends", "invitee_user_ids": [u2_id]}).json()
    assert client.post("/api/v1/gamification/challenges/join-by-code", headers=h2, json={"invite_code": wo_bat["invite_code"]}).status_code == 200
    with SessionLocal() as db:
        today = db.get(Challenge, raw_hyd["id"]).start_date
        db.add(WorkoutSession(user_id=u1_id, scheduled_date=today, title="Cali Flow", training_style="calisthenics", status="completed"))
        db.commit()
    wo_rows = client.get(f"/api/v1/gamification/challenges/{wo_bat['id']}/standings", headers=h1).json()["entries"]
    assert wo_rows[0]["user_id"] == u1_id and wo_rows[0]["current_value"] == 1.0

    crews = client.get("/api/v1/social/crews", headers=h1).json()["items"]
    cali_crew = next(c for c in crews if c["invite_code"] == "CALI-CLUB")
    assert client.post(f"/api/v1/social/crews/{cali_crew['id']}/join", headers=h1).json()["joined"] is True
    sprint = client.get(f"/api/v1/social/crews/{cali_crew['id']}/sprint", headers=h1).json()
    assert sprint["division"] in {"Open", "Bronze", "Silver", "Gold"}
    assert sprint["entries"][0]["user_id"] == u1_id and sprint["entries"][0]["healthy_days"] >= 1
