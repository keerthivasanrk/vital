"""Phase 7 Stage B2 tests: Adaptive notification engine, actions, push providers, workers, and admin kill switch."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx

from app.core.outbox import AuditLog, OutboxEvent
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.identity.models import User, UserDevice
from app.modules.platform.models import (
    Notification,
    NotificationDeliveryLog,
    ScheduledTask,
)
from app.modules.platform.notification_engine import dispatch_notification
from app.modules.platform.push_provider import ExpoPushProvider, OneSignalPushProvider
from app.workers.runner import run_worker_cycle
from app.workers.scheduled_worker import process_due_scheduled_tasks


def _reg(client, email: str, name: str, *, lang: str = "en") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-05-14",
            "country": "IN",
            "preferred_language": lang,
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _promote_admin(client, SessionLocal, uid: str, email: str) -> dict[str, str]:
    with SessionLocal() as db:
        u = db.get(User, uid)
        assert u is not None
        u.role = "admin"
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_preferences_clamping_device_registration_and_schedule_preview(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "notif_pref@vital.in", "Meera", lang="ta")

    prefs = client.get("/api/v1/notifications/preferences", headers=h)
    assert prefs.status_code == 200
    assert prefs.json()["weekly_weighin_reminders"] is False
    assert prefs.json()["daily_cap"] == 4 and prefs.json()["hard_daily_cap_limit"] == 8

    assert client.put("/api/v1/notifications/preferences", headers=h, json={"quiet_hours_start": "25:99"}).status_code == 422

    upd = client.put(
        "/api/v1/notifications/preferences",
        headers=h,
        json={
            "weekly_weighin_reminders": True,
            "daily_cap": 20,
            "preferred_tone": "direct",
            "quiet_hours_start": "23:00",
            "quiet_hours_end": "06:30",
            "prime_prompt_shown": True,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["updated"] is True and upd.json()["daily_cap"] == 8
    assert upd.json()["preferred_tone"] == "direct" and upd.json()["prime_prompt_shown"] is True

    hyd_win = client.get("/api/v1/notifications/hydration-window", headers=h)
    assert hyd_win.status_code == 200 and hyd_win.json()["quiet_hours"] == {"start": "23:00", "end": "06:30"}

    d1 = client.post("/api/v1/notifications/register-device", headers=h, json={"platform": "android", "push_token": "ExponentPushToken[token123]"})
    d2 = client.post("/api/v1/notifications/register-device", headers=h, json={"platform": "android", "push_token": "ExponentPushToken[token123]", "integrity_verified": True})
    assert d1.status_code == 200 and d2.status_code == 200 and d1.json()["device_id"] == d2.json()["device_id"]
    with SessionLocal() as db:
        assert db.query(UserDevice).filter(UserDevice.user_id == uid).count() == 1

    prev = client.get("/api/v1/notifications/schedule-preview", headers=h)
    assert prev.status_code == 200
    pbody = prev.json()
    assert pbody["language"] == "ta" and pbody["daily_cap"] == 8
    assert len(pbody["items"]) == 5
    with SessionLocal() as db:
        assert db.query(Notification).filter(Notification.user_id == uid).count() == 0


def test_adaptive_suppressions_and_admin_kill_switch_metrics(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "notif_sup@vital.in", "Arjun", lang="hi")
    adm_id, _ = _reg(client, "notif_adm@vital.in", "AdminN")
    adm_h = _promote_admin(client, SessionLocal, adm_id, "notif_adm@vital.in")

    assert client.put("/api/v1/notifications/preferences", headers=h, json={"daily_cap": 2}).status_code == 200
    assert client.post("/api/v1/notifications/register-device", headers=h, json={"platform": "ios", "push_token": "ExponentPushToken[ios0001]"}).status_code == 200

    daytime_utc = datetime(2026, 12, 28, 6, 30, tzinfo=UTC)  # 12:00 IST
    night_utc = datetime(2026, 12, 28, 18, 30, tzinfo=UTC)  # 00:00 IST

    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        assert dispatch_notification(db, user, category="hydration", now_utc=night_utc).status == "suppressed_quiet"
        assert dispatch_notification(db, user, category="weigh_in", now_utc=daytime_utc).suppressed_reason == "category_opted_out"

    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        db.add(ActivitySession(user_id=uid, activity_type="hydration", hydration_ml=250, recorded_at=daytime_utc - timedelta(minutes=15)))
        db.add(WorkoutSession(user_id=uid, scheduled_date=daytime_utc.astimezone(ZoneInfo("Asia/Kolkata")).date(), title="Lift", training_style="gym", status="completed", completed_at=daytime_utc))
        db.commit()
        assert dispatch_notification(db, user, category="hydration", now_utc=daytime_utc).status == "suppressed_done"
        assert dispatch_notification(db, user, category="workouts", now_utc=daytime_utc).status == "suppressed_done"

        out1 = dispatch_notification(db, user, category="meals", now_utc=daytime_utc)
        assert out1.delivered is True and out1.language == "hi" and out1.channel == "push"
        for _ in range(4):
            d_out = dispatch_notification(db, user, category="social", now_utc=daytime_utc)
            if d_out.notification_id:
                break

    # Trigger 5 dismisses on social category -> suppressed_ignored backoff
    assert client.put("/api/v1/notifications/preferences", headers=h, json={"daily_cap": 8}).status_code == 200
    for idx in range(5):
        with SessionLocal() as db:
            user = db.get(User, uid)
            assert user is not None
            s_out = dispatch_notification(db, user, category="social", now_utc=daytime_utc)
            assert s_out.notification_id is not None, f"iteration {idx}"
        assert client.post(f"/api/v1/notifications/{s_out.notification_id}/action", headers=h, json={"action": "dismiss"}).status_code == 200

    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        assert dispatch_notification(db, user, category="social", now_utc=daytime_utc).status == "suppressed_ignored"

    # Cap enforcement check on fresh day (cap=2)
    assert client.put("/api/v1/notifications/preferences", headers=h, json={"daily_cap": 2}).status_code == 200
    fresh_day = datetime(2026, 12, 29, 6, 30, tzinfo=UTC)
    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        assert dispatch_notification(db, user, category="meals", now_utc=fresh_day).delivered is True
        assert dispatch_notification(db, user, category="recovery", now_utc=fresh_day).delivered is True
        assert dispatch_notification(db, user, category="check_ins", now_utc=fresh_day).status == "suppressed_cap"

    # Admin global kill switch & metrics
    assert client.post("/api/v1/admin/notifications/kill-switch", headers=h, json={"enabled": True, "note": "Unauth"}).status_code == 403
    ks = client.post("/api/v1/admin/notifications/kill-switch", headers=adm_h, json={"enabled": True, "note": "Maintenance window"})
    assert ks.status_code == 200 and ks.json()["enabled"] is True
    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        assert dispatch_notification(db, user, category="recovery", now_utc=fresh_day + timedelta(days=1)).status == "suppressed_kill_switch"
        assert db.query(AuditLog).filter(AuditLog.action == "NOTIFICATION_KILL_SWITCH_TOGGLED").count() == 1

    metrics = client.get("/api/v1/admin/notifications/metrics", headers=adm_h)
    assert metrics.status_code == 200
    mb = metrics.json()
    assert mb["registered_devices_count"] >= 1
    assert mb["flags"]["notifications_global_kill_switch"] is True
    assert mb["delivery_breakdown"]["delivered"] >= 3
    assert mb["delivery_breakdown"]["suppressed_quiet"] >= 1
    assert mb["delivery_breakdown"]["suppressed_cap"] >= 1
    assert mb["delivery_breakdown"]["suppressed_done"] >= 2
    assert mb["delivery_breakdown"]["suppressed_ignored"] >= 2
    assert mb["delivery_breakdown"]["suppressed_kill_switch"] >= 1


def test_notification_actions_workers_and_push_providers(client, test_db_session, monkeypatch):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "notif_act@vital.in", "Diya", lang="en")
    daytime_utc = datetime(2026, 12, 28, 6, 30, tzinfo=UTC)

    with SessionLocal() as db:
        user = db.get(User, uid)
        assert user is not None
        hyd_n = dispatch_notification(db, user, category="hydration", now_utc=daytime_utc)
        meal_n = dispatch_notification(db, user, category="meals", now_utc=daytime_utc)
        assert hyd_n.delivered and meal_n.delivered

    act_water = client.post(f"/api/v1/notifications/{hyd_n.notification_id}/action", headers=h, json={"action": "add_water_250ml"})
    assert act_water.status_code == 200 and act_water.json()["hydration_entry"]["amount_ml"] == 250
    assert client.get("/api/v1/nutrition/hydration/today", headers=h).json()["logged_ml"] == 250

    snooze = client.post(f"/api/v1/notifications/{meal_n.notification_id}/action", headers=h, json={"action": "snooze_30m"})
    assert snooze.status_code == 200 and snooze.json()["task_id"]

    with SessionLocal() as db:
        task = db.get(ScheduledTask, snooze.json()["task_id"])
        assert task is not None and task.status == "pending"
        assert process_due_scheduled_tasks(db, now_utc=datetime.now(UTC)) == 0
        task.scheduled_for = datetime.now(UTC) - timedelta(minutes=1)
        db.add(OutboxEvent(event_type="DAILY_DROP_CLAIMED", aggregate_type="daily_drop_claim", aggregate_id="dd1", payload={"user_id": uid, "xp_awarded": 20}))
        db.commit()

        # Simulate daytime so snoozed + outbox events deliver cleanly even if test runs during IST night
        monkeypatch.setattr("app.modules.platform.notification_suppression._is_in_quiet_hours", lambda *_a: False)
        counts = run_worker_cycle(db)
        assert counts["scheduled_processed"] == 1 and counts["outbox_processed"] >= 1
        assert db.get(ScheduledTask, snooze.json()["task_id"]).status == "processed"
        assert db.query(NotificationDeliveryLog).filter(NotificationDeliveryLog.user_id == uid, NotificationDeliveryLog.status == "delivered").count() >= 4

    assert client.post("/api/v1/notifications/read-all", headers=h).json()["updated_count"] >= 1

    # Wire-level HTTP tests for ExpoPushProvider and OneSignalPushProvider
    seen_urls: list[str] = []
    real_client = httpx.Client

    def _mock_client(*args, **kwargs):
        def _handler(req: httpx.Request) -> httpx.Response:
            seen_urls.append(str(req.url))
            if "fail" in req.content.decode("utf-8"):
                return httpx.Response(503, json={"error": "unavailable"})
            return httpx.Response(200, json={"data": [{"status": "ok"}]})

        kwargs["transport"] = httpx.MockTransport(_handler)
        return real_client(*args, **kwargs)

    monkeypatch.setattr(httpx, "Client", _mock_client)
    expo = ExpoPushProvider(access_token="exp-test")
    ok_res = expo.send(tokens=["ExponentPushToken[ok]"], title="Hi", body="Calm sip", deep_link="/today")
    fail_res = expo.send(tokens=["ExponentPushToken[fail]"], title="Hi", body="fail", deep_link="/today")
    assert ok_res.status == "sent" and ok_res.accepted_count == 1
    assert fail_res.status == "failed" and fail_res.failed_count == 1
    assert seen_urls[0] == "https://exp.host/--/api/v2/push/send"

    onesignal_unconf = OneSignalPushProvider(app_id="", api_key="")
    assert onesignal_unconf.send(tokens=["tok1"], title="Hi", body="Body", deep_link="/today").detail == "onesignal_unconfigured"
