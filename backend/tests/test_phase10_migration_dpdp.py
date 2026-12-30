"""Phase 10 Stage A tests: launch config, flags, pseudonymizer, Alembic d9a3e5f1b208, and DPDP closure."""

from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError

from app.core import encryption as enc
from app.core.config import Settings, get_settings
from app.core.database import Base
from app.core.feature_flags import is_enabled, list_flags
from app.modules.platform.models_analytics import (
    ReleaseRolloutRecord,
    TelemetryEvent,
    WellbeingPulse,
)

PHASE10_TABLES = {"telemetry_events", "wellbeing_pulses", "release_rollouts"}


def _register(client, email: str, name: str) -> tuple[str, dict[str, str]]:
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
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_phase10_launch_settings_bounds_and_flags(test_db_session, monkeypatch):
    dev = Settings()
    assert dev.launch_crash_free_halt_pct == 99.5
    assert dev.api_p95_read_budget_ms == 300
    assert dev.api_p95_write_budget_ms == 500
    assert dev.telemetry_retention_days == 180

    for bad in (
        {"launch_crash_free_halt_pct": 89.9},
        {"launch_crash_free_halt_pct": 100.1},
        {"launch_crash_free_halt_pct": float("nan")},
        {"api_p95_read_budget_ms": 49},
        {"api_p95_write_budget_ms": 49},
        {"telemetry_retention_days": 0},
    ):
        with pytest.raises(ValidationError):
            Settings(**bad)

    bounded = Settings(
        launch_crash_free_halt_pct=90.0,
        api_p95_read_budget_ms=50,
        api_p95_write_budget_ms=50,
        telemetry_retention_days=1,
    )
    assert bounded.launch_crash_free_halt_pct == 90.0

    db, _ = test_db_session
    flags = {flag.key: flag for flag in list_flags(db)}
    for key in (
        "telemetry_ingestion_enabled",
        "wellbeing_pulse_enabled",
        "staged_rollout_gate_enabled",
        "locale_switcher_enabled",
    ):
        assert key in flags
        assert is_enabled(db, key) is True

    monkeypatch.setenv("VITAL_FEATURE_FLAG_TELEMETRY_INGESTION_ENABLED", "false")
    assert is_enabled(db, "telemetry_ingestion_enabled") is False


def test_pseudonymize_user_id_deterministic_keyed_and_non_reversible(monkeypatch):
    raw_id = "user-phase10-subject-42"
    digest_a1 = enc.pseudonymize_user_id(raw_id)
    digest_a2 = enc.pseudonymize_user_id(f"  {raw_id}  ")
    assert digest_a1 == digest_a2
    assert len(digest_a1) == 64 and all(ch in "0123456789abcdef" for ch in digest_a1)
    assert digest_a1 != raw_id and raw_id not in digest_a1

    assert enc.pseudonymize_user_id("user-phase10-subject-99") != digest_a1
    assert enc.pseudonymize_user_id(raw_id, key_material="alternate-hmac-key") != digest_a1

    monkeypatch.setenv("VITAL_FIELD_ENCRYPTION_KEY", "phase10-dedicated-hmac-secret-key")
    get_settings.cache_clear()
    try:
        assert enc.pseudonymize_user_id(raw_id) != digest_a1
    finally:
        monkeypatch.delenv("VITAL_FIELD_ENCRYPTION_KEY", raising=False)
        get_settings.cache_clear()

    with pytest.raises(enc.EmptyPseudonymSubjectError):
        enc.pseudonymize_user_id("   ")


def test_phase10_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase10_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")
    try:
        command.upgrade(cfg, "c4f8a2d9e607")
        command.upgrade(cfg, "d9a3e5f1b208")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE10_TABLES.issubset(set(insp.get_table_names()))
        assert "uq_release_rollout_version_channel" in {
            uq["name"] for uq in insp.get_unique_constraints("release_rollouts")
        }
        assert {"ix_telemetry_events_pseudonymous_user_id", "ix_telemetry_events_event_name", "ix_telemetry_events_created_at"}.issubset(
            {ix["name"] for ix in insp.get_indexes("telemetry_events")}
        )
        assert {"ix_wellbeing_pulses_pseudonymous_user_id", "ix_wellbeing_pulses_created_at"}.issubset(
            {ix["name"] for ix in insp.get_indexes("wellbeing_pulses")}
        )
        with eng.begin() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
            conn.execute(
                text(
                    "INSERT INTO release_rollouts (id, version, channel, rollout_pct, crash_free_rate_pct, p95_read_ms, p95_write_ms, status, created_at, updated_at) "
                    "VALUES ('rr-1', '1.0.0', 'production', 25, 99.8, 120.0, 210.0, 'active', '2026-12-29T00:00:00Z', '2026-12-29T00:00:00Z')"
                )
            )
            with pytest.raises(IntegrityError):
                conn.execute(
                    text(
                        "INSERT INTO release_rollouts (id, version, channel, rollout_pct, crash_free_rate_pct, p95_read_ms, p95_write_ms, status, created_at, updated_at) "
                        "VALUES ('rr-2', '1.0.0', 'production', 50, 99.8, 120.0, 210.0, 'active', '2026-12-29T00:00:00Z', '2026-12-29T00:00:00Z')"
                    )
                )
        eng.dispose()

        command.downgrade(cfg, "c4f8a2d9e607")
        eng = create_engine(f"sqlite:///{db_file}")
        assert not (PHASE10_TABLES & set(inspect(eng).get_table_names()))
        eng.dispose()

        command.upgrade(cfg, "d9a3e5f1b208")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_and_erasure_closure_for_pseudonymous_analytics(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "p10_u1@vital.in", "Meera")
    u2_id, _ = _register(client, "p10_u2@vital.in", "Karthik")
    p1 = enc.pseudonymize_user_id(u1_id)
    p2 = enc.pseudonymize_user_id(u2_id)

    with SessionLocal() as db:
        now = datetime.now(UTC)
        db.add_all([
            TelemetryEvent(pseudonymous_user_id=p1, event_name="today_screen_viewed", app_version="1.0.0", locale="hi", plan_tier="free", duration_ms=110, properties_json={"surface": "today"}, created_at=now),
            TelemetryEvent(pseudonymous_user_id=p1, event_name="hydration_logged", app_version="1.0.0", locale="hi", plan_tier="free", duration_ms=140, properties_json={"source": "quick_tap"}, created_at=now + timedelta(seconds=1)),
            TelemetryEvent(pseudonymous_user_id=p2, event_name="today_screen_viewed", app_version="1.0.0", locale="ta", plan_tier="plus", duration_ms=95, properties_json={"surface": "today"}, created_at=now),
            WellbeingPulse(pseudonymous_user_id=p1, energy_score=4, calmness_score=5, locale="hi", local_date="2026-12-29", created_at=now),
            WellbeingPulse(pseudonymous_user_id=p2, energy_score=3, calmness_score=4, locale="ta", local_date="2026-12-29", created_at=now),
            ReleaseRolloutRecord(version="1.0.0", channel="production", rollout_pct=10, crash_free_rate_pct=99.9, p95_read_ms=120.0, p95_write_ms=210.0, status="active"),
        ])
        db.commit()

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    data = exp.json()["data"]
    assert [ev["event_name"] for ev in data["telemetry_events"]] == ["today_screen_viewed", "hydration_logged"]
    assert all(ev["pseudonymous_user_id"] == p1 for ev in data["telemetry_events"])
    assert len(data["wellbeing_pulses"]) == 1
    assert data["wellbeing_pulses"][0]["locale"] == "hi" and data["wellbeing_pulses"][0]["energy_score"] == 4

    erase = client.delete("/api/v1/privacy/account", headers=h1)
    assert erase.status_code == 200, erase.text
    assert erase.json()["derived_records_purged"] >= 3

    with SessionLocal() as db:
        assert db.query(TelemetryEvent).filter(TelemetryEvent.pseudonymous_user_id == p1).count() == 0
        assert db.query(WellbeingPulse).filter(WellbeingPulse.pseudonymous_user_id == p1).count() == 0
        assert db.query(TelemetryEvent).filter(TelemetryEvent.pseudonymous_user_id == p2).count() == 1
        assert db.query(WellbeingPulse).filter(WellbeingPulse.pseudonymous_user_id == p2).count() == 1
        assert db.query(ReleaseRolloutRecord).count() == 1
