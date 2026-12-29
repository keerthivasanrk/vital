"""Phase 7 Stage A tests: config, feature flags, Alembic a8c4e7f2b904 roundtrip, compare_metadata, and DPDP."""

from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text

from app.core.config import Settings, get_settings
from app.core.database import Base
from app.core.feature_flags import is_enabled, list_flags
from app.modules.gamification.models import Achievement, Reward, Streak, UserAchievement
from app.modules.gamification.models_v2 import (
    DailyDropClaim,
    FlexCardExport,
    LeagueStanding,
    Season,
    UserReward,
)
from app.modules.platform.models import (
    Notification,
    NotificationDeliveryLog,
    NotificationPreference,
)

PHASE7_TABLES = {
    "user_rewards",
    "seasons",
    "league_standings",
    "daily_drop_claims",
    "flex_card_exports",
    "notification_delivery_logs",
}
PHASE7_ADDED_COLS: dict[str, set[str]] = {
    "achievements": {"tier", "is_secret", "icon_key", "unlock_rule", "target_value", "rarity"},
    "user_achievements": {"progress_value", "xp_awarded"},
    "streaks": {"weekly_goal_days", "grace_refill_month", "planned_recovery_days", "paused_at", "comeback_message"},
    "notifications": {"deep_link", "action_buttons", "delivery_channel", "push_status", "tone", "dismissed_at"},
    "notification_preferences": {
        "recovery_reminders", "weekly_weighin_reminders", "checkin_reminders",
        "battle_notifications", "coach_notifications", "daily_drop_notifications",
        "push_enabled", "daily_cap", "preferred_tone", "smart_suppression_enabled",
        "ignored_categories", "prime_prompt_shown",
    },
}


def _register(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1996-05-14", "country": "IN", "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _seed_phase7_rows(db, uid: str, season: Season, ach: Achievement, reward: Reward, prefix: str) -> None:
    now = datetime.now(UTC)
    db.add(UserAchievement(user_id=uid, achievement_id=ach.id, progress_value=7, xp_awarded=50))
    db.add(Streak(user_id=uid, category="consistency", current_count=4, longest_count=9, weekly_goal_days=5, grace_refill_month="2026-12", planned_recovery_days=1, paused_at=now, comeback_message="Ready for a calm reset."))
    db.add(UserReward(user_id=uid, reward_id=reward.id, equipped_slot="frame", is_equipped=True))
    db.add(LeagueStanding(season_id=season.id, user_id=uid, week_key="2026-W52", division="Open", weekly_xp=240, healthy_days=5, rank_position=2, promoted=True))
    db.add(DailyDropClaim(user_id=uid, local_date=date(2026, 12, 28), drop_kind="xp_spark", reward_code=reward.code, xp_awarded=20, idempotency_key=f"{prefix}-drop-1"))
    db.add(FlexCardExport(user_id=uid, template_key="aura_dark", card_kind="rhythm_milestone", title=f"{prefix} Rhythm", metric_summary="5 Healthy Days", hide_body_weight=True, verification_tier="T2_camera_attested"))
    notif = Notification(user_id=uid, category="recovery", title=f"{prefix} Gentle Check-in", body="Rest counts at 100%.", deep_link="/today", action_buttons=[{"label": "Open", "route": "/today"}], delivery_channel="push", push_status="sent", tone="gentle")
    db.add(notif)
    db.flush()
    db.add(NotificationPreference(user_id=uid, recovery_reminders=True, weekly_weighin_reminders=False, daily_cap=4, preferred_tone="gentle", smart_suppression_enabled=True, ignored_categories={"social": 1}, prime_prompt_shown=True))
    db.add(NotificationDeliveryLog(user_id=uid, notification_id=notif.id, category="recovery", channel="push", status="delivered", tone="gentle"))
    db.commit()


def test_phase7_settings_defaults_and_production_guards():
    dev = Settings()
    assert dev.push_provider == "local_log"
    assert dev.expo_push_access_token == ""
    assert dev.onesignal_app_id == "" and dev.onesignal_api_key == ""
    assert dev.notifications_daily_cap_hard_limit == 8
    assert Settings(push_provider="Expo_Push").push_provider == "expo_push"
    with pytest.raises(ValidationError):
        Settings(push_provider="invalid_push")

    prod_base = dict(
        environment="production",
        secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_secret_123",
        revenuecat_webhook_auth="rc_live_secret_123",
        cors_origins=["https://app.vital.in"],
        food_provider="usda_curated",
        billing_provider="razorpay",
        razorpay_key_id="rzp_live_key_123",
        razorpay_key_secret="rzp_live_key_sec_123",
        database_url="postgresql+psycopg://u:p@db.example.com:5432/vital",
    )
    with pytest.raises(ValidationError, match="OneSignal"):
        Settings(**prod_base, push_provider="onesignal")
    with pytest.raises(ValidationError, match="notifications_daily_cap_hard_limit"):
        Settings(**prod_base, notifications_daily_cap_hard_limit=0)
    ok_prod = Settings(**prod_base, push_provider="onesignal", onesignal_app_id="app-1", onesignal_api_key="key-1")
    assert ok_prod.push_provider == "onesignal"


def test_phase7_feature_flags_seeded_and_env_overridable(test_db_session, monkeypatch):
    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    expected_defaults = {
        "notifications_global_kill_switch": False,
        "notifications_push_enabled": True,
        "gamification_seasons_leagues": True,
        "daily_drop_enabled": True,
        "flex_card_skia": True,
        "widgets_live_activities": False,
    }
    assert set(expected_defaults) <= set(flags)
    for key, val in expected_defaults.items():
        assert is_enabled(db, key) is val

    monkeypatch.setenv("VITAL_FEATURE_FLAG_NOTIFICATIONS_GLOBAL_KILL_SWITCH", "true")
    monkeypatch.setenv("VITAL_FEATURE_FLAG_WIDGETS_LIVE_ACTIVITIES", "true")
    assert is_enabled(db, "notifications_global_kill_switch") is True
    assert is_enabled(db, "widgets_live_activities") is True


def test_phase7_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase7_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    try:
        command.upgrade(cfg, "f9b2c5d4e103")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.begin() as conn:
            conn.execute(text("INSERT INTO users (id, email, password_hash, role, is_active, is_adult_verified, onboarding_stage, onboarding_completed, created_at, updated_at) VALUES ('u-pre', 'pre@vital.in', 'hash', 'user', 1, 1, 0, 0, '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z')"))
            conn.execute(text("INSERT INTO achievements (id, code, category, name, description, xp_bonus) VALUES ('ach-pre', 'pre_ach', 'consistency', 'Pre Ach', 'Pre desc', 25)"))
            conn.execute(text("INSERT INTO streaks (id, user_id, category, current_count, longest_count, recovery_grace_days_remaining) VALUES ('str-pre', 'u-pre', 'consistency', 2, 3, 2)"))
            conn.execute(text("INSERT INTO notifications (id, user_id, category, title, body, is_read, delivered_at) VALUES ('not-pre', 'u-pre', 'workout', 'Pre', 'Body', 0, '2026-12-27T00:00:00Z')"))
            conn.execute(text("INSERT INTO notification_preferences (user_id, workout_reminders, meal_reminders, hydration_reminders, social_notifications, quiet_hours_start, quiet_hours_end) VALUES ('u-pre', 1, 1, 1, 1, '22:30', '07:00')"))
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE7_TABLES.issubset(set(insp.get_table_names()))
        for tbl, cols in PHASE7_ADDED_COLS.items():
            assert cols.issubset({c["name"] for c in insp.get_columns(tbl)})
        assert "uq_seasons_code" in {u["name"] for u in insp.get_unique_constraints("seasons")}
        assert "uq_daily_drop_claims_idempotency_key" in {u["name"] for u in insp.get_unique_constraints("daily_drop_claims")}
        assert "uq_daily_drop_user_date" in {u["name"] for u in insp.get_unique_constraints("daily_drop_claims")}
        with eng.connect() as conn:
            ach_row = conn.execute(text("SELECT tier, target_value FROM achievements WHERE id='ach-pre'")).fetchone()
            assert ach_row == ("bronze", 1)
            pref_row = conn.execute(text("SELECT daily_cap, weekly_weighin_reminders, preferred_tone FROM notification_preferences WHERE user_id='u-pre'")).fetchone()
            assert pref_row[0] == 4 and pref_row[1] in (0, False) and pref_row[2] == "gentle"
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()

        command.downgrade(cfg, "f9b2c5d4e103")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE7_TABLES & set(insp.get_table_names()))
        for tbl, cols in PHASE7_ADDED_COLS.items():
            assert not (cols & {c["name"] for c in insp.get_columns(tbl)})
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        for tbl, table_obj in Base.metadata.tables.items():
            migrated = {c["name"]: c for c in insp.get_columns(tbl)}
            model_cols = {c.name: c for c in table_obj.columns}
            assert set(migrated.keys()) == set(model_cols.keys()), f"Column mismatch on {tbl}"
            if tbl in PHASE7_TABLES or tbl in PHASE7_ADDED_COLS:
                for col_name, col_obj in model_cols.items():
                    assert migrated[col_name]["nullable"] == col_obj.nullable, f"{tbl}.{col_name}"
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_and_erasure_covers_phase7_gamification_and_notifications(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "dpdp_p7_u1@vital.in", "Asha")
    u2_id, _ = _register(client, "dpdp_p7_u2@vital.in", "Vikram")

    with SessionLocal() as db:
        season = Season(code="s1_aura", title="Season 1: Aura", theme_key="aura_core", start_date=date(2026, 12, 1), end_date=date(2026, 12, 31), is_active=True, cosmetic_reward_code="aura_frame_s1")
        ach = Achievement(code="p7_trophy", category="consistency", name="Calm Rhythm", description="5 active days", xp_bonus=50, tier="silver", is_secret=False, icon_key="spark", unlock_rule="rhythm_days", target_value=5, rarity="rare")
        rw = Reward(code="aura_frame_s1", title="Aura Gold Frame", reward_type="frame", required_level=2)
        db.add_all([season, ach, rw])
        db.flush()
        _seed_phase7_rows(db, u1_id, season, ach, rw, "u1")
        _seed_phase7_rows(db, u2_id, season, ach, rw, "u2")

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    bundle = exp.json()["data"]
    assert bundle["streaks"][0]["weekly_goal_days"] == 5 and bundle["streaks"][0]["planned_recovery_days"] == 1
    assert bundle["user_achievements"][0]["tier"] == "silver" and bundle["user_achievements"][0]["progress_value"] == 7
    assert bundle["user_rewards"][0]["is_equipped"] is True and bundle["user_rewards"][0]["equipped_slot"] == "frame"
    assert bundle["league_standings"][0]["season_code"] == "s1_aura" and bundle["league_standings"][0]["promoted"] is True
    assert bundle["daily_drop_claims"][0]["xp_awarded"] == 20
    assert bundle["flex_card_exports"][0]["hide_body_weight"] is True
    assert bundle["notifications"][0]["delivery_channel"] == "push"
    assert bundle["notification_preferences"]["weekly_weighin_reminders"] is False
    assert bundle["notification_preferences"]["daily_cap"] == 4
    assert bundle["notification_delivery_logs"][0]["status"] == "delivered"

    erase = client.delete("/api/v1/privacy/account", headers=h1)
    assert erase.status_code == 200 and erase.json()["status"] == "completed"

    with SessionLocal() as db:
        for model in (
            UserAchievement, Streak, UserReward, LeagueStanding, DailyDropClaim,
            FlexCardExport, Notification, NotificationPreference, NotificationDeliveryLog,
        ):
            assert db.query(model).filter(model.user_id == u1_id).count() == 0
            assert db.query(model).filter(model.user_id == u2_id).count() == 1
