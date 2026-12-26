"""Phase 5 Stage A tests: Alembic e8f1a4c3b902 roundtrip, compare_metadata zero diffs, LLM settings, and DPDP coverage."""

from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, select

from app.core.config import Settings, get_settings
from app.core.database import Base
from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
    VitaActionPreview,
    VitaAiInvocationLog,
    VitaSafetyEscalation,
)
from app.modules.identity.models import UserPreference

PHASE5_TABLES = {
    "vita_action_previews",
    "vita_rag_chunks",
    "vita_ai_invocation_logs",
    "vita_safety_escalations",
}

PHASE5_ADDED_COLS: dict[str, set[str]] = {
    "user_preferences": {"vita_tone", "vita_language", "muted_insight_categories"},
    "coach_sessions": {"title", "locale", "tone", "updated_at"},
    "coach_messages": {"rich_cards", "citations", "tool_traces", "safety_flags"},
}


def _register(client, email: str, name: str) -> tuple[str, dict[str, str]]:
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


def _seed_phase5_coach_rows(db, uid: str, prefix: str) -> str:
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == uid))
    assert prefs is not None
    prefs.vita_tone = "direct"
    prefs.vita_language = "hi"
    prefs.muted_insight_categories = ["hydration"]

    sess = CoachSession(user_id=uid, title=f"{prefix} Nutrition Plan", locale="en", tone="direct")
    db.add(sess)
    db.flush()

    db.add(
        CoachMessage(
            session_id=sess.id,
            user_id=uid,
            role="assistant",
            content=f"{prefix} grounded answer",
            grounded_context={"local_date": "2026-12-26", "remaining_protein_g": 32},
            rich_cards=[{"card_type": "meal_options", "items": ["Moong Dal Chilla"]}],
            citations=[{"source_id": "icmr-nin-2024", "title": "ICMR-NIN 2024"}],
            tool_traces=[{"tool": "get_nutrition_next_meal", "status": "ok"}],
            safety_flags=[],
        )
    )
    db.add(CoachMemory(user_id=uid, memory_key=f"{prefix}_pref", memory_value="Avoids sugar", source="user_approved"))
    rec = Recommendation(
        user_id=uid, category="nutrition", title=f"{prefix} Protein Top-up", message="Add curd.", suggested_action={"protein_g": 12}
    )
    db.add(rec)
    db.flush()
    db.add(RecommendationOutcome(recommendation_id=rec.id, user_id=uid, outcome="accepted", feedback_note="Helpful"))
    db.add(
        VitaActionPreview(
            user_id=uid,
            session_id=sess.id,
            action_type="log_hydration",
            title=f"{prefix} Log 250 ml water",
            summary="Adds 250 ml self-reported water.",
            payload_json={"amount_ml": 250},
            rollback_payload_json={"delete_activity_id": f"{prefix}-act"},
            status="pending",
            idempotency_key=f"{prefix}-idem-1",
        )
    )
    db.add(
        VitaSafetyEscalation(
            user_id=uid,
            category="eating_disorder",
            severity="high",
            trigger_code="extreme_restriction",
            redacted_excerpt=f"{prefix} redacted snippet",
            conservative_activated=True,
            helpline_shown=True,
        )
    )
    log_row = VitaAiInvocationLog(
        user_id=uid, provider="deterministic", model="deterministic-v2", prompt_tokens=120, completion_tokens=45
    )
    db.add(log_row)
    db.commit()
    return log_row.id


def test_settings_llm_defaults_and_validation():
    defaults = Settings()
    assert defaults.llm_provider == "deterministic"
    assert defaults.llm_api_key is None
    assert defaults.llm_api_base is None
    assert defaults.llm_model == "gpt-4o-mini"
    assert defaults.llm_fallback_model == "gemini-2.5-flash-lite"
    assert defaults.llm_timeout_seconds == 15.0
    assert defaults.llm_daily_cost_cap_usd == 5.0

    openai_cfg = Settings(llm_provider="OpenAI")
    assert openai_cfg.llm_provider == "openai"
    with pytest.raises(ValidationError):
        Settings(llm_provider="unsupported_vendor")


def test_phase5_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase5_roundtrip.db"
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
        assert PHASE5_TABLES.issubset(set(insp.get_table_names()))
        for table_name, cols in PHASE5_ADDED_COLS.items():
            assert cols.issubset({c["name"] for c in insp.get_columns(table_name)})
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()

        command.downgrade(cfg, "d5e8a3b9c210")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE5_TABLES & set(insp.get_table_names()))
        for table_name, cols in PHASE5_ADDED_COLS.items():
            assert not (cols & {c["name"] for c in insp.get_columns(table_name)})
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        for table_name, table in Base.metadata.tables.items():
            migrated = {c["name"]: c for c in insp.get_columns(table_name)}
            model_cols = {c.name: c for c in table.columns}
            assert set(migrated.keys()) == set(model_cols.keys()), f"Column mismatch on {table_name}"
            if table_name in PHASE5_TABLES or table_name in PHASE5_ADDED_COLS:
                for col_name, col_obj in model_cols.items():
                    assert migrated[col_name]["nullable"] == col_obj.nullable, f"{table_name}.{col_name}"
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_and_erasure_covers_phase5_and_coach_tables(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "dpdp_p5_u1@vital.in", "Meera")
    u2_id, _ = _register(client, "dpdp_p5_u2@vital.in", "Kabir")

    with SessionLocal() as db:
        u1_log_id = _seed_phase5_coach_rows(db, u1_id, "u1")
        u2_log_id = _seed_phase5_coach_rows(db, u2_id, "u2")

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    bundle = exp.json()["data"]
    assert bundle["user_preferences"]["vita_tone"] == "direct"
    assert bundle["user_preferences"]["vita_language"] == "hi"
    assert bundle["user_preferences"]["muted_insight_categories"] == ["hydration"]
    assert bundle["coach_sessions"][0]["title"] == "u1 Nutrition Plan"
    msg = bundle["coach_messages"][0]
    assert msg["grounded_context"]["remaining_protein_g"] == 32
    assert msg["rich_cards"][0]["card_type"] == "meal_options"
    assert msg["citations"][0]["source_id"] == "icmr-nin-2024"
    assert bundle["coach_memories"][0]["memory_value"] == "Avoids sugar"
    assert bundle["recommendations"][0]["title"] == "u1 Protein Top-up"
    assert bundle["recommendation_outcomes"][0]["outcome"] == "accepted"
    assert bundle["vita_action_previews"][0]["title"] == "u1 Log 250 ml water"
    assert bundle["vita_safety_escalations"][0]["trigger_code"] == "extreme_restriction"

    erase = client.delete("/api/v1/privacy/account", headers=h1)
    assert erase.status_code == 200 and erase.json()["status"] == "completed"

    with SessionLocal() as db:
        for model in (
            CoachSession, CoachMessage, CoachMemory, Recommendation,
            RecommendationOutcome, VitaActionPreview, VitaSafetyEscalation, UserPreference,
        ):
            assert db.query(model).filter(model.user_id == u1_id).count() == 0
            assert db.query(model).filter(model.user_id == u2_id).count() == 1
        assert db.query(VitaAiInvocationLog).filter(VitaAiInvocationLog.user_id == u1_id).count() == 0
        u1_log = db.get(VitaAiInvocationLog, u1_log_id)
        assert u1_log is not None and u1_log.user_id is None
        u2_log = db.get(VitaAiInvocationLog, u2_log_id)
        assert u2_log is not None and u2_log.user_id == u2_id
