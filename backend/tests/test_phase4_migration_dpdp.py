"""Phase 4 Stage B1-A tests: Alembic d5e8a3b9c210 roundtrip, Base.metadata parity, and DPDP export/erasure."""

from datetime import UTC, date, datetime
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app.core.config import get_settings
from app.core.database import Base
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    PersonalRecord,
    WorkoutPlan,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.models_recovery import (
    HydrationPreset,
    ReadinessCheckin,
    RecoverySession,
    SleepLog,
    WearableSyncEvent,
)

PHASE4_TABLES = {
    "hydration_presets",
    "sleep_logs",
    "readiness_checkins",
    "recovery_sessions",
    "wearable_sync_events",
}

PHASE4_ADDED_COLS: dict[str, set[str]] = {
    "exercises": {"setup_cues", "common_mistakes", "contraindications", "pose_key"},
    "workout_sessions": {"session_notes", "perceived_rpe", "readiness_adjusted", "is_deload"},
    "workout_sets": {"rpe", "rir", "is_pr"},
    "activity_sessions": {
        "beverage_type",
        "hydration_factor",
        "electrolytes_json",
        "external_sync_id",
        "sync_provider",
        "note",
    },
}


def _register(client, email: str, name: str = "Riya") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1996-05-14",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _seed_fitness_recovery_rows(db, uid: str, prefix: str) -> str:
    bed = datetime(2026, 12, 23, 17, 30, tzinfo=UTC)
    wake = datetime(2026, 12, 24, 1, 0, tzinfo=UTC)
    d = date(2026, 12, 24)
    db.add(HydrationPreset(user_id=uid, label=f"{prefix} Copper Tumbler", volume_ml=300, beverage_type="water", is_default=True))
    db.add(SleepLog(user_id=uid, log_date=d, bedtime_utc=bed, wake_time_utc=wake, duration_hours=7.5, quality_1_to_5=4))
    db.add(
        ReadinessCheckin(
            user_id=uid,
            checkin_date=d,
            sleep_hours=7.5,
            soreness_1_to_5=2,
            stress_1_to_5=2,
            resting_hr_delta=-1,
            score=84,
            band="ready",
            recommendation="Proceed with scheduled progression.",
            inputs_json={"sleep_score": 90},
        )
    )
    db.add(RecoverySession(user_id=uid, protocol_key="hip_mobility_10", category="mobility", duration_minutes=10, note=f"{prefix} flow"))
    db.add(WearableSyncEvent(user_id=uid, provider="health_connect", external_id=f"{prefix}-ext-1", data_kind="sleep", payload_hash=f"{prefix}hash64"))
    plan = WorkoutPlan(
        user_id=uid,
        title=f"{prefix} Calisthenics",
        primary_objective="calisthenics",
        training_style="calisthenics",
        weekly_days=4,
        session_minutes=45,
        plan_structure=[{"day": 1, "focus": "Push", "exercises": []}],
    )
    db.add(plan)
    db.flush()
    ws = WorkoutSession(
        user_id=uid,
        plan_id=plan.id,
        scheduled_date=d,
        title=f"{prefix} Push Day",
        training_style="calisthenics",
        planned_exercises=[],
        status="completed",
        session_notes="Controlled tempo",
        perceived_rpe=7.5,
        readiness_adjusted=True,
        is_deload=False,
    )
    db.add(ws)
    db.flush()
    db.add(WorkoutSet(session_id=ws.id, exercise_name="Standard Push-Up", set_number=1, reps=15, weight_kg=0.0, rpe=8.0, rir=2, is_pr=True))
    db.add(PersonalRecord(user_id=uid, exercise_name="Standard Push-Up", record_type="reps", value=15.0))
    db.add(
        DailyScheduleItem(
            user_id=uid,
            schedule_date=d,
            scheduled_time="08:00",
            activity_type="hydration",
            title=f"{prefix} Morning Hydration",
            status="done",
            details={"beverage_type": "buttermilk"},
        )
    )
    db.add(
        ActivitySession(
            user_id=uid,
            activity_type="hydration",
            hydration_ml=250,
            beverage_type="buttermilk",
            hydration_factor=1.1,
            electrolytes_json={"sodium_mg": 120},
            external_sync_id=f"{prefix}-act-1",
            sync_provider="manual",
            note="Post walk",
        )
    )
    db.commit()
    return ws.id


def test_phase4_alembic_roundtrip_and_metadata_parity(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase4_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()

    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    try:
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE4_TABLES.issubset(set(insp.get_table_names()))
        for table_name, expected_cols in PHASE4_ADDED_COLS.items():
            assert expected_cols.issubset({c["name"] for c in insp.get_columns(table_name)})
        assert "uq_wearable_sync_user_ext" in {u["name"] for u in insp.get_unique_constraints("wearable_sync_events")}
        eng.dispose()

        command.downgrade(cfg, "c4d1e8a2f709")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE4_TABLES & set(insp.get_table_names()))
        for table_name, removed_cols in PHASE4_ADDED_COLS.items():
            assert not (removed_cols & {c["name"] for c in insp.get_columns(table_name)})
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert set(Base.metadata.tables.keys()).issubset(set(insp.get_table_names()))
        for table_name, table in Base.metadata.tables.items():
            migrated_cols = {c["name"]: c for c in insp.get_columns(table_name)}
            model_cols = {c.name: c for c in table.columns}
            assert set(migrated_cols.keys()) == set(model_cols.keys()), f"Column mismatch on {table_name}"
            if table_name in PHASE4_TABLES or table_name in PHASE4_ADDED_COLS:
                for col_name, col_obj in model_cols.items():
                    assert migrated_cols[col_name]["nullable"] == col_obj.nullable, f"Nullability mismatch on {table_name}.{col_name}"
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_and_erasure_covers_phase4_and_fitness_tables(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "dpdp_p4_u1@vital.in", "Asha")
    u2_id, _ = _register(client, "dpdp_p4_u2@vital.in", "Vikram")

    with SessionLocal() as db:
        u1_ws_id = _seed_fitness_recovery_rows(db, u1_id, "u1")
        u2_ws_id = _seed_fitness_recovery_rows(db, u2_id, "u2")

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    bundle = exp.json()["data"]
    assert len(bundle["hydration_presets"]) == 1 and bundle["hydration_presets"][0]["label"] == "u1 Copper Tumbler"
    assert len(bundle["sleep_logs"]) == 1 and bundle["sleep_logs"][0]["duration_hours"] == 7.5
    assert len(bundle["readiness_checkins"]) == 1 and bundle["readiness_checkins"][0]["band"] == "ready"
    assert len(bundle["recovery_sessions"]) == 1 and bundle["recovery_sessions"][0]["protocol_key"] == "hip_mobility_10"
    assert len(bundle["wearable_sync_events"]) == 1 and bundle["wearable_sync_events"][0]["external_id"] == "u1-ext-1"
    assert len(bundle["workout_plans"]) == 1 and bundle["workout_plans"][0]["title"] == "u1 Calisthenics"
    assert len(bundle["workout_sets"]) == 1 and bundle["workout_sets"][0]["is_pr"] is True
    assert len(bundle["personal_records"]) == 1 and bundle["personal_records"][0]["value"] == 15.0
    assert len(bundle["daily_schedule_items"]) == 1 and bundle["daily_schedule_items"][0]["title"] == "u1 Morning Hydration"
    assert "user" in bundle and "utensil_presets" in bundle

    erase = client.delete("/api/v1/privacy/account", headers=h1)
    assert erase.status_code == 200 and erase.json()["status"] == "completed"

    with SessionLocal() as db:
        for model in (
            HydrationPreset,
            SleepLog,
            ReadinessCheckin,
            RecoverySession,
            WearableSyncEvent,
            WorkoutPlan,
            WorkoutSession,
            PersonalRecord,
            DailyScheduleItem,
            ActivitySession,
        ):
            assert db.query(model).filter(model.user_id == u1_id).count() == 0
            assert db.query(model).filter(model.user_id == u2_id).count() == 1
        assert db.query(WorkoutSet).filter(WorkoutSet.session_id == u1_ws_id).count() == 0
        assert db.query(WorkoutSet).filter(WorkoutSet.session_id == u2_ws_id).count() == 1
