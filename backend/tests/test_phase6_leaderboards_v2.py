"""Phase 6 Stage B2 tests: category leaderboards with global/friends/city scopes and transparent verification tiers."""

from datetime import UTC, datetime, timedelta

from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import WearableSyncEvent
from app.modules.gamification.models import Streak
from app.modules.verification.models import ActivityEvidence, CaptureSession


def _reg(client, email: str, name: str, city: str | None = None, opt_in: bool = True) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1994-06-15",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    if city is not None:
        assert client.put("/api/v1/users/me", headers=h, json={"location_city": city}).status_code == 200
    if opt_in:
        assert client.put("/api/v1/users/me/settings", headers=h, json={"show_on_leaderboards": True}).status_code == 200
    return res.json()["user_id"], h


def _add_ev(db, *, uid: str, act_type: str, nonce: str, provider: str, is_demo: bool = False) -> str:
    now = datetime.now(UTC)
    cap = CaptureSession(user_id=uid, activity_type=act_type, nonce=nonce, device_integrity_ok=True, expires_at=now + timedelta(minutes=15))
    db.add(cap)
    db.flush()
    ev = ActivityEvidence(
        user_id=uid, session_id=cap.id, activity_type=act_type, storage_bucket="vital-evidence-private",
        storage_key=f"users/{uid}/{nonce}.jpg", sha256_hash=nonce.ljust(64, "0")[:64], phash_hex="abcdef0123456789",
        status="evidence_accepted", ai_confidence=0.94, is_demo=is_demo, provider_name=provider, created_at=now,
    )
    db.add(ev)
    db.flush()
    return ev.id


def test_leaderboard_scopes_global_friends_city_and_opt_in(client):
    u1_id, h1 = _reg(client, "lb_u1@vital.in", "Asha", city="Bengaluru", opt_in=True)
    u2_id, h2 = _reg(client, "lb_u2@vital.in", "Vikram", city="bengaluru ", opt_in=True)
    u3_id, h3 = _reg(client, "lb_u3@vital.in", "Neha", city="Mumbai", opt_in=True)
    u4_id, h4 = _reg(client, "lb_u4@vital.in", "HiddenUser", city="Bengaluru", opt_in=False)
    u5_id, h5 = _reg(client, "lb_u5@vital.in", "NoCity", city=None, opt_in=True)

    assert client.post("/api/v1/social/friendships", headers=h1, json={"target_user_id": u3_id, "action": "request"}).status_code == 200
    assert client.post("/api/v1/social/friendships", headers=h3, json={"target_user_id": u1_id, "action": "accept"}).status_code == 200

    assert client.post("/api/v1/workouts/activities", headers=h1, json={"activity_type": "walking", "steps": 4000}).status_code == 201
    assert client.post("/api/v1/workouts/activities", headers=h2, json={"activity_type": "walking", "steps": 7000}).status_code == 201
    assert client.post("/api/v1/workouts/activities", headers=h3, json={"activity_type": "walking", "steps": 6000}).status_code == 201
    assert client.post("/api/v1/workouts/activities", headers=h4, json={"activity_type": "walking", "steps": 15000}).status_code == 201

    assert client.get("/api/v1/gamification/leaderboards?category=walking&scope=friends").status_code == 401
    assert client.get("/api/v1/gamification/leaderboards?category=walking&scope=city").status_code == 401

    glob = client.get("/api/v1/gamification/leaderboards?category=walking&scope=global").json()
    assert [e["user_id"] for e in glob["entries"]] == [u2_id, u3_id, u1_id, u5_id]
    assert u4_id not in [e["user_id"] for e in glob["entries"]]

    friends = client.get("/api/v1/gamification/leaderboards?category=walking&scope=friends", headers=h1).json()
    assert [e["user_id"] for e in friends["entries"]] == [u3_id, u1_id]

    city = client.get("/api/v1/gamification/leaderboards?category=walking&scope=city", headers=h1).json()
    assert city["city"] == "Bengaluru"
    assert [e["user_id"] for e in city["entries"]] == [u2_id, u1_id]

    no_city = client.get("/api/v1/gamification/leaderboards?category=walking&scope=city", headers=h5).json()
    assert no_city["city"] is None and no_city["entries"] == []

    # Blocking removes blocked peer from friends & global leaderboards for viewer
    assert client.post(f"/api/v1/social/blocks/{u3_id}", headers=h1).status_code == 200
    friends_after_block = client.get("/api/v1/gamification/leaderboards?category=walking&scope=friends", headers=h1).json()
    assert [e["user_id"] for e in friends_after_block["entries"]] == [u1_id]


def test_leaderboard_verified_only_and_transparent_verification_tiers(client, test_db_session):
    _, SessionLocal = test_db_session
    u_pose, _ = _reg(client, "tier_pose@vital.in", "PoseUser")
    u_cam, _ = _reg(client, "tier_cam@vital.in", "CamUser")
    u_sen, _ = _reg(client, "tier_sen@vital.in", "SensorUser")
    u_log, _ = _reg(client, "tier_log@vital.in", "LoggedUser")

    with SessionLocal() as db:
        ev_pose = _add_ev(db, uid=u_pose, act_type="walking", nonce="lb_pose", provider="movenet_pose")
        ev_cam = _add_ev(db, uid=u_cam, act_type="walking", nonce="lb_cam", provider="openai_vision")
        ev_demo = _add_ev(db, uid=u_log, act_type="walking", nonce="lb_demo", provider="demo", is_demo=True)

        # u_pose logs both a pose-verified and a lower sensor session -> highest tier pose_verified must stick
        db.add_all([
            ActivitySession(user_id=u_pose, activity_type="walking", steps=3000, evidence_id=ev_pose),
            ActivitySession(user_id=u_pose, activity_type="walking", steps=500, sensor_supported=True),
            ActivitySession(user_id=u_cam, activity_type="walking", steps=4000, evidence_id=ev_cam),
            ActivitySession(user_id=u_sen, activity_type="walking", steps=5000, sensor_supported=True),
            ActivitySession(user_id=u_log, activity_type="walking", steps=9000, evidence_id=ev_demo),
            Streak(user_id=u_pose, category="workout", current_count=5, longest_count=5),
            Streak(user_id=u_sen, category="workout", current_count=8, longest_count=8),
            Streak(user_id=u_log, category="workout", current_count=12, longest_count=12),
            WearableSyncEvent(user_id=u_sen, provider="health_connect", external_id="hc_1", data_kind="steps", payload_hash="h1"),
            WorkoutSession(user_id=u_cam, title="Cali", training_style="calisthenics", status="completed"),
        ])
        _add_ev(db, uid=u_cam, act_type="calisthenics", nonce="lb_cali_cam", provider="openai_vision")
        db.commit()

    walk_all = client.get("/api/v1/gamification/leaderboards?category=walking").json()["entries"]
    tiers_all = {e["user_id"]: (e["verification_tier"], e["leaderboard_verified"]) for e in walk_all}
    assert tiers_all == {
        u_pose: ("pose_verified", True),
        u_cam: ("camera_verified", True),
        u_sen: ("sensor_verified", True),
        u_log: ("logged", False),
    }

    walk_ver = client.get("/api/v1/gamification/leaderboards?category=walking&verified_only=true").json()["entries"]
    assert [e["user_id"] for e in walk_ver] == [u_sen, u_cam, u_pose]
    assert {e["user_id"]: e["score"] for e in walk_ver} == {u_sen: 5000, u_cam: 4000, u_pose: 3500}

    cons_ver = client.get("/api/v1/gamification/leaderboards?category=consistency&verified_only=true").json()["entries"]
    assert {e["user_id"]: e["verification_tier"] for e in cons_ver} == {
        u_sen: "sensor_verified",
        u_cam: "camera_verified",
        u_pose: "pose_verified",
    }

    cali_ver = client.get("/api/v1/gamification/leaderboards?category=calisthenics&verified_only=true").json()["entries"]
    assert [(e["user_id"], e["verification_tier"]) for e in cali_ver] == [(u_cam, "camera_verified")]
