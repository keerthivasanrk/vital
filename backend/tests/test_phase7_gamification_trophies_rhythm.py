"""Phase 7 Stage B1 tests: Trophies, Rank Perks, Rhythm, Daily Drop, Leagues, Flex Cards, Widgets."""

from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from app.core.feature_flags import set_flag
from app.modules.fitness.models import WorkoutSession
from app.modules.fitness.models_recovery import ReadinessCheckin, SleepLog
from app.modules.gamification.catalog import seed_gamification_catalog
from app.modules.gamification.catalog_trophies import COSMETIC_REWARD_CATALOG, TROPHY_CATALOG
from app.modules.gamification.models import (
    Achievement,
    LeaderboardSnapshot,
    LeagueStanding,
    Streak,
    XpLedger,
)
from app.modules.gamification.trophy_metrics import collect_user_trophy_metrics
from app.modules.gamification.xp_rules import compute_level_and_title
from app.modules.verification.models import ActivityEvidence, CaptureSession

BANNED_COPY = ("streak broken", "you lost your streak", "don't lose", "falling behind", "hurry", "last chance")


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1995-05-14", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _assert_clean_copy(payload: dict[str, Any]) -> None:
    text = str(payload).lower()
    for banned in BANNED_COPY:
        assert banned not in text


def test_levels_cosmetics_and_idempotent_partial_catalog_upsert(client, test_db_session):
    db, _ = test_db_session
    assert [compute_level_and_title(xp) for xp in (0, 600, 1350, 2850, 4350, 5850)] == [
        (1, "Beginner"), (5, "Mover"), (10, "Builder"), (20, "Athlete"), (30, "Elite"), (40, "Legend"),
    ]
    assert len(TROPHY_CATALOG) >= 64 and sum(1 for t in TROPHY_CATALOG if t.is_secret) >= 6
    assert len(COSMETIC_REWARD_CATALOG) == 12 and all(not r.is_competitive_advantage for r in COSMETIC_REWARD_CATALOG)

    uid, headers = _reg(client, "p7_cat@vital.in", "Aarav")
    assert {t.unlock_rule for t in TROPHY_CATALOG} <= set(collect_user_trophy_metrics(db, uid))
    db.add(Achievement(code="first_workout", category="consistency", name="Old", description="Old", xp_bonus=10))
    db.commit()
    seed_gamification_catalog(db)
    seed_gamification_catalog(db)

    ach_res = client.get("/api/v1/gamification/achievements", headers=headers)
    assert ach_res.status_code == 200
    body = ach_res.json()
    assert body["total_trophies"] >= 64 and body["unlocked_count"] == 0
    assert {"tier", "rarity", "is_secret", "icon_key", "target_value", "progress_value", "xp_bonus"} <= set(body["items"][0])

    rw_res = client.get("/api/v1/gamification/rewards", headers=headers).json()
    assert [lv["title"] for lv in rw_res["levels"]] == ["Beginner", "Mover", "Builder", "Athlete", "Elite", "Legend"]
    assert len(rw_res["items"]) == 12
    assert client.post("/api/v1/gamification/rewards/legend_frame/equip", headers=headers).status_code == 403
    eq = client.post("/api/v1/gamification/rewards/bronze_frame/equip", headers=headers)
    assert eq.status_code == 200 and eq.json()["equipped"] is True and eq.json()["is_competitive_advantage"] is False


def test_secret_trophy_masking_and_single_xp_award(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, headers = _reg(client, "p7_secret@vital.in", "Diya")

    before = {i["code"]: i for i in client.get("/api/v1/gamification/achievements", headers=headers).json()["items"]}
    sec_before = before["secret_beverage_explorer"]
    assert sec_before["is_secret"] is True and sec_before["unlocked"] is False
    assert sec_before["name"] == "Secret Trophy" and sec_before["icon_key"] == "secret_lock"

    assert client.post("/api/v1/nutrition/hydration/log", headers=headers, json={"amount_ml": 250, "beverage_type": "water"}).status_code == 201
    assert client.post("/api/v1/nutrition/hydration/log", headers=headers, json={"amount_ml": 200, "beverage_type": "tea"}).status_code == 201

    after = client.get("/api/v1/gamification/achievements", headers=headers).json()
    sec_after = {i["code"]: i for i in after["items"]}["secret_beverage_explorer"]
    assert sec_after["unlocked"] is True and sec_after["name"] == "BHI Beverage Explorer" and sec_after["icon_key"] == "tea_cup"
    _ = client.get("/api/v1/gamification/achievements", headers=headers)

    with SessionLocal() as db:
        rows = db.query(XpLedger).filter(XpLedger.user_id == uid, XpLedger.source_event_key == "trophy:secret_beverage_explorer").all()
        assert len(rows) == 1 and rows[0].xp_amount == sec_after["xp_bonus"]


def test_rhythm_goal_monthly_refill_recovery_pass_comeback_and_guardrail(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, headers = _reg(client, "p7_rhythm@vital.in", "Kabir")
    tz = ZoneInfo("Asia/Kolkata")
    local_today = datetime.now(tz).date()

    with SessionLocal() as db:
        db.add(Streak(user_id=uid, category="consistency", current_count=6, longest_count=6, recovery_grace_days_remaining=0, grace_refill_month="2020-01", last_active_date=local_today - timedelta(days=3)))
        db.commit()

    paused = client.get("/api/v1/gamification/rhythm", headers=headers)
    assert paused.status_code == 200
    pb = paused.json()
    _assert_clean_copy(pb)
    assert pb["status"] == "paused" and pb["recovery_passes_remaining"] == 2
    assert pb["comeback_message"] == "Rhythm paused — ready for one small step today?"
    assert pb["weekly_goal_days"] == 5

    assert client.put("/api/v1/gamification/rhythm/goal", headers=headers, json={"weekly_goal_days": 2}).status_code == 422
    assert client.put("/api/v1/gamification/rhythm/goal", headers=headers, json={"weekly_goal_days": 4}).json()["weekly_goal_days"] == 4

    pass1 = client.post("/api/v1/gamification/rhythm/recovery-pass", headers={**headers, "Idempotency-Key": "rp-1"})
    assert pass1.status_code == 200 and pass1.json()["recovery_passes_remaining"] == 1 and pass1.json()["rhythm_days"] == 6
    pass2 = client.post("/api/v1/gamification/rhythm/recovery-pass", headers={**headers, "Idempotency-Key": "rp-2"})
    assert pass2.status_code == 200 and pass2.json()["recovery_passes_remaining"] == 1 and pass2.json()["already_applied"] is True
    with SessionLocal() as db:
        st_row = db.query(Streak).filter(Streak.user_id == uid, Streak.category == "consistency").first()
        st_row.recovery_grace_days_remaining = 0
        db.commit()
    with SessionLocal() as db:
        from app.core.outbox import AuditLog

        db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "RHYTHM_RECOVERY_PASS_USED").delete()
        db.commit()
    assert client.post("/api/v1/gamification/rhythm/recovery-pass", headers={**headers, "Idempotency-Key": "rp-3"}).status_code == 409

    u2_id, h2 = _reg(client, "p7_guard@vital.in", "Rhea")
    with SessionLocal() as db:
        for d in range(5):
            db.add(WorkoutSession(user_id=u2_id, scheduled_date=local_today - timedelta(days=d), title=f"Heavy {d}", training_style="gym", status="completed"))
        db.add(SleepLog(user_id=u2_id, log_date=local_today, bedtime_utc=datetime.now(UTC) - timedelta(hours=5), wake_time_utc=datetime.now(UTC), duration_hours=4.8, quality_1_to_5=2))
        db.add(ReadinessCheckin(user_id=u2_id, checkin_date=local_today, sleep_hours=4.8, soreness_1_to_5=5, stress_1_to_5=4, score=38, band="recover", recommendation="Prioritize recovery today."))
        db.commit()

    guard = client.get("/api/v1/gamification/rhythm", headers=h2).json()
    _assert_clean_copy(guard)
    assert guard["overtraining_guardrail"]["triggered"] is True
    assert "RecoverySession" in guard["overtraining_guardrail"]["notice"]

    rest = client.post("/api/v1/recovery/planned-day", headers=h2, json={"note": "Listening to body"})
    assert rest.status_code == 200
    rest_rhythm = client.get("/api/v1/gamification/rhythm", headers=h2).json()
    assert rest_rhythm["is_planned_recovery_day_today"] is True and rest_rhythm["today_momentum_pct"] == 100

    u3_id, h3 = _reg(client, "p7_wsrest@vital.in", "Sia")
    with SessionLocal() as db:
        db.add(WorkoutSession(user_id=u3_id, scheduled_date=local_today, title="Planned Recovery Walk", training_style="recovery", status="scheduled"))
        db.commit()
    ws_rhythm = client.get("/api/v1/gamification/rhythm", headers=h3).json()
    assert ws_rhythm["is_planned_recovery_day_today"] is True and ws_rhythm["today_momentum_pct"] == 100


def test_daily_drop_leagues_flex_cards_and_widget_snapshot(client, test_db_session):
    _, SessionLocal = test_db_session
    u_in, h_in = _reg(client, "p7_in@vital.in", "Meera")
    u_out, h_out = _reg(client, "p7_out@vital.in", "PrivateUser")
    assert client.put("/api/v1/users/me/settings", headers=h_in, json={"show_on_leaderboards": True}).status_code == 200

    assert client.get("/api/v1/gamification/daily-drop", headers=h_in).json()["eligible"] is False
    assert client.post("/api/v1/gamification/daily-drop/claim", headers=h_in).status_code == 400
    assert client.post("/api/v1/nutrition/hydration/log", headers=h_in, json={"amount_ml": 400, "beverage_type": "water"}).status_code == 201
    assert client.post("/api/v1/nutrition/hydration/log", headers=h_out, json={"amount_ml": 400, "beverage_type": "water"}).status_code == 201

    with SessionLocal() as db:
        set_flag(db, "daily_drop_enabled", False, actor_id="admin")
    assert client.post("/api/v1/gamification/daily-drop/claim", headers=h_in).status_code == 503
    with SessionLocal() as db:
        set_flag(db, "daily_drop_enabled", True, actor_id="admin")

    d1 = client.post("/api/v1/gamification/daily-drop/claim", headers={**h_in, "Idempotency-Key": "drop-k1"})
    assert d1.status_code == 200 and d1.json()["xp_awarded"] == 20
    d_replay = client.post("/api/v1/gamification/daily-drop/claim", headers={**h_in, "Idempotency-Key": "drop-k1"})
    assert d_replay.status_code == 200 and d_replay.json()["total_xp"] == d1.json()["total_xp"]
    assert client.post("/api/v1/gamification/daily-drop/claim", headers={**h_in, "Idempotency-Key": "drop-k2"}).status_code == 409

    with SessionLocal() as db:
        now = datetime.now(UTC)
        cap = CaptureSession(user_id=u_in, activity_type="walking", nonce="p7n1", device_integrity_ok=True, expires_at=now + timedelta(minutes=10))
        db.add(cap)
        db.flush()
        db.add(ActivityEvidence(user_id=u_in, session_id=cap.id, activity_type="walking", storage_bucket="vital-evidence-private", storage_key="u/p7.jpg", sha256_hash="a" * 64, phash_hex="0123456789abcdef", status="evidence_accepted", ai_confidence=0.95, is_demo=False, provider_name="openai_vision", created_at=now))
        db.add(XpLedger(user_id=u_in, activity_code="weekly_consistency", source_event_key="wk:p7", xp_amount=220, created_at=datetime.combine(datetime.now(ZoneInfo("Asia/Kolkata")).date(), time(10, 0), tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(UTC)))
        db.commit()

    lg = client.get("/api/v1/gamification/leagues", headers=h_in).json()
    _assert_clean_copy(lg)
    assert lg["opted_in"] is True and [e["user_id"] for e in lg["entries"]] == [u_in]
    assert lg["my_standing"]["division"] in {"Pace", "Stride", "Peak", "Open"}
    assert client.get("/api/v1/gamification/leagues", headers=h_out).json()["my_standing"] is None
    with SessionLocal() as db:
        assert db.query(LeagueStanding).filter(LeagueStanding.user_id == u_out).count() == 0
        assert db.query(LeaderboardSnapshot).filter(LeaderboardSnapshot.category == "weekly_league").count() == 1

    for kind in ("pr", "rhythm", "level", "league", "battle"):
        fc = client.post("/api/v1/gamification/flex-cards", headers=h_in, json={"card_kind": kind, "template_key": "aura_dark"})
        assert fc.status_code == 201 and fc.json()["hide_body_weight"] is True
        assert fc.json()["verification_tier"] == "T2_camera_attested"
    assert len(client.get("/api/v1/gamification/flex-cards", headers=h_in).json()["items"]) == 5

    with SessionLocal() as db:
        db.add(WorkoutSession(user_id=u_in, scheduled_date=datetime.now(ZoneInfo("Asia/Kolkata")).date(), title="Upper Body Mobility", training_style="home", status="in_progress"))
        db.commit()

    snap = client.get("/api/v1/gamification/widgets/snapshot", headers=h_in).json()
    assert snap["no_numbers_mode"] is False and snap["hydration_ml"] == 400 and snap["momentum_pct"] is not None
    assert snap["active_workout_title"] == "Upper Body Mobility" and snap["active_workout_status"] == "in_progress"
    assert client.put("/api/v1/users/me/settings", headers=h_in, json={"no_numbers_mode": True}).status_code == 200
    snap_nn = client.get("/api/v1/gamification/widgets/snapshot", headers=h_in).json()
    assert snap_nn["no_numbers_mode"] is True and snap_nn["hydration_ml"] is None and snap_nn["momentum_pct"] is None and snap_nn["rhythm_days"] is None
