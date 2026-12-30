"""Phase 10 Stage B tests: consent-gated telemetry, Wellbeing Pulse, KPI dashboard, and rollout halt gate."""

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.encryption import pseudonymize_user_id
from app.core.feature_flags import set_flag
from app.core.outbox import AuditLog
from app.core.rate_limit import reset_rate_limiter
from app.modules.coach.models_v2 import VitaAiInvocationLog, VitaSafetyEscalation
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.identity.models import User
from app.modules.marketplace.models import Enrollment
from app.modules.nutrition.models import Meal
from app.modules.platform.models import NotificationPreference, Subscription
from app.modules.platform.models_analytics import TelemetryEvent, WellbeingPulse
from app.modules.social.models import Post, Report


def _reg(client: TestClient, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1994-06-15", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_admin(client: TestClient, SessionLocal: Any, user_id: str, email: str) -> dict[str, str]:
    with SessionLocal() as db:
        u = db.get(User, user_id)
        assert u is not None
        u.role = "admin"
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_telemetry_consent_gate_forbidden_keys_pseudonym_and_wellbeing_pulse(
    client: TestClient, test_db_session: Any, monkeypatch: Any
) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    u_id, hdrs = _reg(client, "telem_u1@vital.in", "Aarav")

    status_res = client.get("/api/v1/platform/telemetry/consent-status", headers=hdrs)
    assert status_res.status_code == 200
    assert status_res.json()["analytics_telemetry_granted"] is False
    assert status_res.json()["telemetry_ingestion_enabled"] is True

    dropped_ev = client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "today_screen_viewed", "locale": "hi", "properties": {"surface": "today"}})
    assert dropped_ev.status_code == 200 and dropped_ev.json()["accepted"] is False and dropped_ev.json()["reason"] == "consent_not_granted"

    dropped_pulse = client.post("/api/v1/platform/telemetry/wellbeing-pulse", headers=hdrs, json={"energy_score": 4, "calmness_score": 5, "locale": "hi", "local_date": "2026-12-29"})
    assert dropped_pulse.status_code == 200 and dropped_pulse.json()["accepted"] is False and dropped_pulse.json()["reason"] == "consent_not_granted"
    with SessionLocal() as db:
        assert db.query(TelemetryEvent).count() == 0 and db.query(WellbeingPulse).count() == 0

    for bad_name in ("TodayViewed", "bad-event", "singleword", "1_bad_prefix"):
        assert client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": bad_name}).status_code == 422

    for bad_props in ({"calories": 520}, {"nested": {"weight_kg": 71.2}}, {"items": [{"email": "leak@vital.in"}]}, {"notes": "dal rice"}, {"bodyFat": 18.5}):
        blocked = client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "meal_modal_opened", "properties": bad_props})
        assert blocked.status_code == 422 and blocked.json()["type"].endswith("/telemetry_health_or_pii_blocked")

    assert client.put("/api/v1/privacy/consents", headers=hdrs, json={"consent_type": "analytics_telemetry", "granted": True}).status_code == 200
    assert client.get("/api/v1/platform/telemetry/consent-status", headers=hdrs).json()["analytics_telemetry_granted"] is True

    with SessionLocal() as db:
        db.add(Subscription(user_id=u_id, plan_code="plus", status="active", price_inr=99))
        db.commit()

    ingested = client.post(
        "/api/v1/platform/telemetry/events", headers=hdrs,
        json={"event_name": "hydration_logged", "app_version": "1.0.2", "locale": "ta", "duration_ms": 85, "properties": {"surface": "today", "source": "quick_tap"}},
    )
    assert ingested.status_code == 200, ingested.text
    ibody, expected_pseudo = ingested.json(), pseudonymize_user_id(u_id)
    assert ibody["accepted"] is True and ibody["plan_tier"] == "plus"
    assert ibody["pseudonymous_user_id"] == expected_pseudo and ibody["pseudonymous_user_id"] != u_id

    assert client.post("/api/v1/platform/telemetry/wellbeing-pulse", headers=hdrs, json={"energy_score": 6, "calmness_score": 4}).status_code == 422
    pulse_res = client.post("/api/v1/platform/telemetry/wellbeing-pulse", headers=hdrs, json={"energy_score": 4, "calmness_score": 5, "locale": "ta", "local_date": "2026-12-29"})
    assert pulse_res.status_code == 200 and pulse_res.json()["accepted"] is True and pulse_res.json()["pseudonymous_user_id"] == expected_pseudo

    with SessionLocal() as db:
        set_flag(db, "telemetry_ingestion_enabled", False)
        set_flag(db, "wellbeing_pulse_enabled", False)
    assert client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "today_screen_viewed"}).json()["reason"] == "feature_disabled"
    assert client.post("/api/v1/platform/telemetry/wellbeing-pulse", headers=hdrs, json={"energy_score": 3, "calmness_score": 3}).json()["reason"] == "feature_disabled"
    with SessionLocal() as db:
        set_flag(db, "telemetry_ingestion_enabled", True)

    monkeypatch.setenv("VITAL_RATE_LIMIT_AUTH_PER_MINUTE", "2")
    get_settings.cache_clear()
    reset_rate_limiter()
    try:
        assert client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "today_screen_viewed"}).status_code == 200
        assert client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "today_screen_viewed"}).status_code == 200
        rl = client.post("/api/v1/platform/telemetry/events", headers=hdrs, json={"event_name": "today_screen_viewed"})
        assert rl.status_code == 429 and int(rl.headers["retry-after"]) >= 1
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
        reset_rate_limiter()


def test_admin_analytics_dashboard_kpis_funnels_retention_and_rbac(
    client: TestClient, test_db_session: Any
) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    admin_id, _ = _reg(client, "adm_p10@vital.in", "Admin")
    u1_id, u1_hdrs = _reg(client, "kpi_u1@vital.in", "Diya")
    u2_id, _ = _reg(client, "kpi_u2@vital.in", "Arjun")
    del_id, _ = _reg(client, "kpi_del@vital.in", "Deleted")
    h_adm = _make_admin(client, SessionLocal, admin_id, "adm_p10@vital.in")

    assert client.get("/api/v1/admin/analytics/dashboard", headers=u1_hdrs).status_code == 403
    assert client.get("/api/v1/admin/analytics/rollouts", headers=u1_hdrs).status_code == 403

    now = datetime.now(UTC)
    with SessionLocal() as db:
        u1, u2, u_del = db.get(User, u1_id), db.get(User, u2_id), db.get(User, del_id)
        assert u1 is not None and u2 is not None and u_del is not None
        u1.created_at, u1.last_login_at, u1.onboarding_completed = now - timedelta(days=35), now, True
        u2.created_at, u2.last_login_at = now - timedelta(days=8), now - timedelta(days=8)
        u_del.deleted_at = now
        if u1.preferences is not None:
            u1.preferences.modalities = ["gym", "yoga"]
        if u2.preferences is not None:
            u2.preferences.modalities = ["running"]
        db.add_all([
            Subscription(user_id=u1_id, plan_code="plus", status="active", price_inr=99),
            Meal(user_id=u1_id, meal_type="lunch", logged_at=now),
            Meal(user_id=u1_id, meal_type="dinner", logged_at=now - timedelta(days=1)),
            Meal(user_id=u2_id, meal_type="breakfast", logged_at=now - timedelta(days=8)),
            WorkoutSession(user_id=u1_id, title="Push Day", status="completed", completed_at=now),
            ActivitySession(user_id=u1_id, activity_type="hydration", hydration_ml=500, recorded_at=now - timedelta(days=3)),
            ActivitySession(user_id=admin_id, activity_type="hydration", hydration_ml=500, recorded_at=now),
            Enrollment(client_user_id=u1_id, status="active", gross_amount_paise=100000),
            Enrollment(client_user_id=u2_id, status="refunded", gross_amount_paise=100000),
            Enrollment(client_user_id=u2_id, status="pending_payment", gross_amount_paise=100000),
            NotificationPreference(user_id=u1_id, push_enabled=False),
            Post(user_id=u1_id, caption="p1"), Post(user_id=u1_id, caption="p2"),
            Post(user_id=u2_id, caption="p3"), Post(user_id=u2_id, caption="p4"),
            Report(reporter_user_id=u1_id, target_type="post", target_id="x1", reason="spam"),
            VitaAiInvocationLog(user_id=u1_id, provider="deterministic", model="m1", estimated_cost_usd=0.06),
            VitaAiInvocationLog(user_id=u2_id, provider="deterministic", model="m1", estimated_cost_usd=0.02),
            VitaSafetyEscalation(user_id=u1_id, category="ed_safeguard", severity="high", trigger_code="ed_1", redacted_excerpt="redacted"),
            WellbeingPulse(pseudonymous_user_id=pseudonymize_user_id(u1_id), energy_score=4, calmness_score=5, locale="en", local_date=now.date().isoformat()),
            WellbeingPulse(pseudonymous_user_id=pseudonymize_user_id(u2_id), energy_score=2, calmness_score=3, locale="hi", local_date=now.date().isoformat()),
        ])
        db.commit()

    res = client.get("/api/v1/admin/analytics/dashboard", headers=h_adm)
    assert res.status_code == 200, res.text
    d = res.json()
    assert d["north_star"] == {"weekly_healthy_days_avg": 2.0, "active_healthy_users_7d": 2, "total_healthy_days_7d": 4}
    assert d["funnels"] == {
        "registered_users": 3, "onboarded_users": 1, "first_meal_users": 2,
        "first_workout_users": 1, "coach_enrolled_users": 1, "paid_users": 1,
        "onboarding_pct": 33.33, "activation_meal_pct": 66.67,
        "activation_workout_pct": 33.33, "paid_conversion_pct": 33.33,
    }
    assert d["retention"] == {
        "d1_pct": 50.0, "d1_cohort_size": 2, "d7_pct": 50.0, "d7_cohort_size": 2,
        "d30_pct": 100.0, "d30_cohort_size": 1, "modality_breakdown": {"gym": 1, "running": 1, "yoga": 1},
    }
    assert d["guardrails"] == {
        "notification_opt_out_rate_pct": 33.33, "moderation_report_rate_pct": 25.0,
        "enrollment_refund_rate_pct": 50.0, "safety_escalations_total": 1,
        "ai_cost_per_active_user_usd": 0.04, "wellbeing_pulse_count": 2,
        "wellbeing_avg_energy": 3.0, "wellbeing_avg_calmness": 4.0,
    }
    assert d["budgets"]["launch_crash_free_halt_pct"] == 99.5
    assert d["budgets"]["api_p95_read_budget_ms"] == 300 and d["budgets"]["api_p95_write_budget_ms"] == 500


def test_staged_rollout_gate_active_completed_and_auto_halt(
    client: TestClient, test_db_session: Any
) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    admin_id, _ = _reg(client, "adm_roll@vital.in", "ReleaseAdmin")
    _, user_hdrs = _reg(client, "nonadm_roll@vital.in", "User")
    h_adm = _make_admin(client, SessionLocal, admin_id, "adm_roll@vital.in")

    assert client.post(
        "/api/v1/admin/analytics/rollouts", headers=user_hdrs,
        json={"version": "1.0.0", "channel": "production", "rollout_pct": 10, "crash_free_rate_pct": 99.8, "p95_read_ms": 120, "p95_write_ms": 220},
    ).status_code == 403

    r_ok = client.post("/api/v1/admin/analytics/rollouts", headers=h_adm, json={"version": "1.0.0", "channel": "production", "rollout_pct": 25, "crash_free_rate_pct": 99.8, "p95_read_ms": 180.0, "p95_write_ms": 290.0})
    assert r_ok.status_code == 200 and r_ok.json()["status"] == "active" and r_ok.json()["halt_reason"] is None

    r_halt = client.post("/api/v1/admin/analytics/rollouts", headers=h_adm, json={"version": "1.0.0", "channel": "production", "rollout_pct": 50, "crash_free_rate_pct": 99.1, "p95_read_ms": 180.0, "p95_write_ms": 290.0})
    assert r_halt.status_code == 200 and r_halt.json()["status"] == "halted" and "99.10% < 99.50%" in r_halt.json()["halt_reason"]

    r_lat = client.post("/api/v1/admin/analytics/rollouts", headers=h_adm, json={"version": "1.0.0", "channel": "staging", "rollout_pct": 100, "crash_free_rate_pct": 99.9, "p95_read_ms": 340.0, "p95_write_ms": 540.0})
    assert r_lat.status_code == 200 and r_lat.json()["status"] == "halted" and "p95_read_ms" in r_lat.json()["halt_reason"] and "p95_write_ms" in r_lat.json()["halt_reason"]

    r_done = client.post("/api/v1/admin/analytics/rollouts", headers=h_adm, json={"version": "1.0.1", "channel": "production", "rollout_pct": 100, "crash_free_rate_pct": 99.95, "p95_read_ms": 140.0, "p95_write_ms": 210.0})
    assert r_done.status_code == 200 and r_done.json()["status"] == "completed"

    listed = client.get("/api/v1/admin/analytics/rollouts", headers=h_adm)
    assert listed.status_code == 200 and listed.json()["total"] == 3 and listed.json()["gate_enabled"] is True
    with SessionLocal() as db:
        assert db.query(AuditLog).filter(AuditLog.action == "ROLLOUT_AUTO_HALTED").count() == 2
        assert db.query(AuditLog).filter(AuditLog.action == "ROLLOUT_EVALUATED").count() == 2
