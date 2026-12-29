"""Phase 6 Stage A tests: config, feature flags, Alembic f9b2c5d4e103 roundtrip, compare_metadata, and DPDP."""

from datetime import UTC, date, datetime, timedelta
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
from app.modules.gamification.models import Challenge, ChallengeInvite
from app.modules.social.models import (
    Community,
    Follow,
    InboxConversation,
    InboxMessage,
    InboxParticipant,
    Post,
    PostMedia,
    Report,
    Story,
)
from app.modules.social.models_v2 import (
    CrewSprint,
    CrewSprintScore,
    InboxMessageReaction,
    ModerationAppeal,
    SocialInvite,
    StoryView,
    UserMute,
)

PHASE6_TABLES = {
    "user_mutes", "story_views", "inbox_message_reactions", "crew_sprints",
    "crew_sprint_scores", "moderation_appeals", "social_invites", "challenge_invites",
}
PHASE6_ADDED_COLS: dict[str, set[str]] = {
    "follows": {"status"},
    "posts": {"macros_visible", "blur_preview", "is_sample", "wellbeing_score", "updated_at"},
    "post_media": {"thumbnail_key", "caption_vtt_key", "provider_asset_id", "duration_seconds", "status"},
    "reports": {"priority_tier", "sla_due_at", "resolved_at", "resolution_action", "resolution_note", "moderator_user_id"},
    "communities": {"invite_code", "is_official"},
    "challenges": {"visibility", "invite_code", "handicap_mode", "is_template"},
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


def _seed_phase6_rows(db, uid: str, peer_id: str, mod_id: str, prefix: str) -> dict[str, str]:
    now = datetime.now(UTC)
    db.add_all([Follow(follower_id=uid, followee_id=peer_id, status="pending"), UserMute(muter_user_id=uid, muted_user_id=peer_id)])
    post = Post(
        user_id=uid, post_type="meal", caption=f"{prefix} Dal", visibility="friends",
        macros_visible=False, blur_preview=True, is_sample=False, wellbeing_score=0.95,
    )
    db.add(post)
    db.flush()
    db.add(PostMedia(
        post_id=post.id, media_type="video", storage_bucket="vital-social-public",
        storage_key=f"{prefix}/clip.mp4", thumbnail_key=f"{prefix}/thumb.jpg",
        caption_vtt_key=f"{prefix}/cap.vtt", duration_seconds=12.5, status="ready",
    ))
    story = Story(user_id=peer_id, title=f"{prefix} Story", card_payload={"kcal": 0}, visibility="friends", expires_at=now + timedelta(hours=12))
    db.add(story)
    db.flush()
    db.add(StoryView(story_id=story.id, viewer_user_id=uid))

    conv = InboxConversation(is_group=False, created_by_user_id=uid)
    db.add(conv)
    db.flush()
    db.add_all([InboxParticipant(conversation_id=conv.id, user_id=uid, status="accepted"), InboxParticipant(conversation_id=conv.id, user_id=peer_id, status="pending")])
    msg = InboxMessage(conversation_id=conv.id, sender_user_id=uid, content=f"{prefix} hi")
    db.add(msg)
    db.flush()
    db.add(InboxMessageReaction(message_id=msg.id, user_id=uid, reaction="cheer"))

    comm = Community(name=f"{prefix} Crew", category="running", description="Crew", invite_code=f"{prefix}CREW", is_official=True)
    db.add(comm)
    db.flush()
    sprint = CrewSprint(community_id=comm.id, title=f"{prefix} Sprint", goal_type="healthy_days", target_score=21, start_date=date(2026, 12, 20), end_date=date(2026, 12, 27), tier_label="momentum")
    db.add(sprint)
    db.flush()
    db.add(CrewSprintScore(sprint_id=sprint.id, user_id=uid, points=14.0, healthy_days=4))

    ch = Challenge(creator_user_id=uid, title=f"{prefix} Battle", category="consistency", start_date=date(2026, 12, 20), end_date=date(2026, 12, 27), visibility="private", invite_code=f"{prefix}BAT", handicap_mode="improvement")
    db.add(ch)
    db.flush()
    db.add(ChallengeInvite(challenge_id=ch.id, inviter_user_id=uid, invitee_user_id=peer_id, status="pending"))

    rep = Report(reporter_user_id=uid, target_type="post", target_id=post.id, reason="check", status="resolved_hidden", priority_tier="urgent_24h", sla_due_at=now + timedelta(hours=24), resolved_at=now, resolution_action="hide_post", resolution_note="hidden", moderator_user_id=mod_id)
    db.add(rep)
    db.flush()
    appeal = ModerationAppeal(report_id=rep.id, appellant_user_id=uid, target_type="post", target_id=post.id, reason="Educational", status="overturned", reviewer_user_id=mod_id, resolution_note="Restored", sla_due_at=now + timedelta(days=15), resolved_at=now)
    db.add_all([appeal, SocialInvite(creator_user_id=uid, invite_type="crew", target_id=comm.id, code=f"{prefix}INV1")])
    db.commit()
    return {"post_id": post.id, "report_id": rep.id, "appeal_id": appeal.id}


def test_phase6_settings_defaults_and_production_guards():
    dev = Settings()
    assert dev.clip_provider == "local" and dev.chat_provider == "inhouse_ws"
    assert dev.moderation_provider == "deterministic"
    assert dev.grievance_officer_email == "grievance@vital.example"
    with pytest.raises(ValidationError):
        Settings(clip_provider="invalid_cdn")
    with pytest.raises(ValidationError):
        Settings(chat_provider="unsupported_chat")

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
    with pytest.raises(ValidationError, match="Mux"):
        Settings(**prod_base, clip_provider="mux")
    with pytest.raises(ValidationError, match="Stream Chat"):
        Settings(**prod_base, chat_provider="stream_chat")
    assert Settings(**prod_base).clip_provider == "local"


def test_phase6_feature_flags_seeded_and_env_overridable(test_db_session, monkeypatch):
    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    assert {"social_v2_crews", "social_clips_external", "stream_chat_sdk", "social_moderation_auto_filter"} <= set(flags)
    assert is_enabled(db, "social_v2_crews") is True and is_enabled(db, "social_moderation_auto_filter") is True
    assert is_enabled(db, "social_clips_external") is False and is_enabled(db, "stream_chat_sdk") is False
    monkeypatch.setenv("VITAL_FEATURE_FLAG_SOCIAL_CLIPS_EXTERNAL", "true")
    assert is_enabled(db, "social_clips_external") is True


def test_phase6_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase6_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    try:
        command.upgrade(cfg, "e8f1a4c3b902")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.begin() as conn:
            conn.execute(text("INSERT INTO communities (id, name, category, description, created_at) VALUES ('c-pre', 'Pre Crew', 'running', 'pre', '2026-12-26T00:00:00Z')"))
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE6_TABLES.issubset(set(insp.get_table_names()))
        for tbl, cols in PHASE6_ADDED_COLS.items():
            assert cols.issubset({c["name"] for c in insp.get_columns(tbl)})
        assert "uq_communities_invite_code" in {u["name"] for u in insp.get_unique_constraints("communities")}
        assert "uq_challenges_invite_code" in {u["name"] for u in insp.get_unique_constraints("challenges")}
        with eng.connect() as conn:
            row = conn.execute(text("SELECT is_official FROM communities WHERE id='c-pre'")).fetchone()
            assert row is not None and row[0] in (0, False)
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()

        command.downgrade(cfg, "e8f1a4c3b902")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE6_TABLES & set(insp.get_table_names()))
        for tbl, cols in PHASE6_ADDED_COLS.items():
            assert not (cols & {c["name"] for c in insp.get_columns(tbl)})
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        for tbl, table_obj in Base.metadata.tables.items():
            migrated = {c["name"]: c for c in insp.get_columns(tbl)}
            model_cols = {c.name: c for c in table_obj.columns}
            assert set(migrated.keys()) == set(model_cols.keys()), f"Column mismatch on {tbl}"
            if tbl in PHASE6_TABLES or tbl in PHASE6_ADDED_COLS:
                for col_name, col_obj in model_cols.items():
                    assert migrated[col_name]["nullable"] == col_obj.nullable, f"{tbl}.{col_name}"
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_and_erasure_covers_phase6_social_and_gamification_tables(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "dpdp_p6_u1@vital.in", "Ananya")
    u2_id, _ = _register(client, "dpdp_p6_u2@vital.in", "Rohan")
    mod_id, h_mod = _register(client, "dpdp_p6_mod@vital.in", "ModUser")

    with SessionLocal() as db:
        u1_ids = _seed_phase6_rows(db, u1_id, u2_id, mod_id, "u1")
        u2_ids = _seed_phase6_rows(db, u2_id, mod_id, mod_id, "u2")

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    bundle = exp.json()["data"]
    assert bundle["social_posts"][0]["blur_preview"] is True and bundle["social_posts"][0]["macros_visible"] is False
    assert bundle["social_follows"]["following_details"][0]["status"] == "pending"
    assert bundle["user_mutes"][0]["muted_user_id"] == u2_id and len(bundle["story_views"]) == 1
    assert bundle["inbox_message_reactions"][0]["reaction"] == "cheer" and bundle["crew_sprint_scores"][0]["healthy_days"] == 4
    assert bundle["challenge_invites"][0]["invitee_user_id"] == u2_id and bundle["moderation_appeals"][0]["status"] == "overturned"
    assert bundle["social_invites"][0]["code"] == "u1INV1" and bundle["social_reports"][0]["priority_tier"] == "urgent_24h"

    assert client.delete("/api/v1/privacy/account", headers=h1).status_code == 200
    assert client.delete("/api/v1/privacy/account", headers=h_mod).status_code == 200

    with SessionLocal() as db:
        assert db.query(Post).filter(Post.user_id == u1_id).count() == 0
        assert db.query(PostMedia).filter(PostMedia.post_id == u1_ids["post_id"]).count() == 0
        for model, col in (
            (UserMute, UserMute.muter_user_id), (StoryView, StoryView.viewer_user_id),
            (InboxMessageReaction, InboxMessageReaction.user_id), (CrewSprintScore, CrewSprintScore.user_id),
            (ChallengeInvite, ChallengeInvite.inviter_user_id), (ModerationAppeal, ModerationAppeal.appellant_user_id),
            (SocialInvite, SocialInvite.creator_user_id),
        ):
            assert db.query(model).filter(col == u1_id).count() == 0
        u2_rep, u2_app = db.get(Report, u2_ids["report_id"]), db.get(ModerationAppeal, u2_ids["appeal_id"])
        assert u2_rep is not None and u2_rep.moderator_user_id is None
        assert u2_app is not None and u2_app.reviewer_user_id is None
        assert db.query(CrewSprintScore).filter(CrewSprintScore.user_id == u2_id).count() == 1
