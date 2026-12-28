"""Phase 6 Stage B1 tests: Social v2, Media/Clips, Ranking, Stories, Chasers, Inbox/WS, Crews, Cold-Start, Moderation."""

import base64
import hashlib
import hmac
import json
import time

import pytest
from starlette.websockets import WebSocketDisconnect

from app.core.config import get_settings
from app.modules.social.models import Post, PostMedia


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str], str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-03-14",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    tok = res.json()["access_token"]
    return res.json()["user_id"], {"Authorization": f"Bearer {tok}"}, tok


def test_media_upload_signed_hydration_and_mux_webhook(client, test_db_session, monkeypatch):
    _, SessionLocal = test_db_session
    u1_id, h1, _ = _reg(client, "clip_u1@vital.in", "Aarav")

    desc = client.post(
        "/api/v1/social/media/upload-url",
        headers=h1,
        json={"filename": "pullups.mp4", "content_type": "video/mp4", "media_type": "video"},
    )
    assert desc.status_code == 200
    d = desc.json()
    assert d["provider"] == "local" and d["storage_bucket"] == "vital-social-public"

    up = client.post(
        "/api/v1/social/media/upload",
        headers=h1,
        json={
            "storage_key": d["storage_key"],
            "upload_token": d["upload_token"],
            "content_base64": base64.b64encode(b"fake-mp4-stream-bytes").decode("ascii"),
        },
    )
    assert up.status_code == 200 and up.json()["bytes_written"] == 21

    post = client.post(
        "/api/v1/social/posts",
        headers=h1,
        json={
            "post_type": "clip",
            "caption": "Strict pull-up set!",
            "visibility": "public",
            "media_keys": [{"storage_key": d["storage_key"], "media_type": "video", "duration_seconds": 14.0}],
        },
    )
    assert post.status_code == 201
    media_item = post.json()["media"][0]
    assert media_item["duration_seconds"] == 14.0
    fetched = client.get(media_item["url"])
    assert fetched.status_code == 200 and fetched.content == b"fake-mp4-stream-bytes"

    # Mux HMAC-SHA256 webhook verification & idempotent PostMedia status update
    monkeypatch.setenv("VITAL_MUX_WEBHOOK_SECRET", "mux_secret_test_123")
    get_settings.cache_clear()
    try:
        with SessionLocal() as db:
            db.add(PostMedia(post_id=post.json()["id"], media_type="video", storage_bucket="mux", storage_key="mux/uploads/up_1", provider_asset_id="up_1", status="processing"))
            db.commit()
        raw = json.dumps({"id": "mux_evt_1", "type": "video.asset.ready", "data": {"upload_id": "up_1", "duration": 18.5, "playback_ids": [{"id": "pb_1"}]}}).encode("utf-8")
        assert client.post("/api/v1/webhooks/mux", content=raw, headers={"Mux-Signature": "t=1,v1=bad"}).status_code == 401
        ts = str(int(time.time()))
        sig = hmac.new(b"mux_secret_test_123", f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
        ok = client.post("/api/v1/webhooks/mux", content=raw, headers={"Mux-Signature": f"t={ts},v1={sig}"})
        assert ok.status_code == 200 and ok.json()["updated_media"] == 1
        with SessionLocal() as db:
            row = db.query(PostMedia).filter(PostMedia.post_id == post.json()["id"], PostMedia.storage_bucket == "mux").first()
            assert row.status == "ready" and row.provider_asset_id == "pb_1"
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_post_privacy_wellbeing_ranking_mutes_and_story_views(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1, _ = _reg(client, "rank_u1@vital.in", "Meera")
    u2_id, h2, _ = _reg(client, "rank_u2@vital.in", "Rohan")
    u3_id, h3, _ = _reg(client, "rank_u3@vital.in", "Kavya")

    assert client.post(f"/api/v1/social/follow/{u2_id}", headers=h1).status_code == 200
    assert client.post(f"/api/v1/social/follow/{u3_id}", headers=h1).status_code == 200

    meal = client.post(
        "/api/v1/social/posts",
        headers=h2,
        json={"post_type": "meal", "caption": "Dal chawal lunch", "visibility": "public", "achievement_card": {"title": "Balanced Meal", "calories": 520, "protein_g": 22}},
    )
    assert meal.status_code == 201 and meal.json()["macros_visible"] is False

    priv_prog = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "progress_photo", "caption": "Month 1 check-in"})
    assert priv_prog.status_code == 201 and priv_prog.json()["visibility"] == "private"
    assert client.get(f"/api/v1/social/posts/{priv_prog.json()['id']}", headers=h1).status_code == 403

    pub_prog = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "transformation", "caption": "Posture check", "visibility": "friends", "blur_preview": True})
    assert pub_prog.status_code == 201 and pub_prog.json()["blur_preview"] is True

    # Negative/low wellbeing_score post is down-ranked below healthy meal post
    shame = client.post("/api/v1/social/posts", headers=h3, json={"post_type": "general", "caption": "Check out guaranteed weight loss at http://bit.ly/spam1", "visibility": "public"})
    assert shame.status_code == 201 and shame.json()["wellbeing_score"] < 1.0
    with SessionLocal() as db:
        db.get(Post, meal.json()["id"]).wellbeing_score = 1.0
        db.commit()

    feed_ids = [p["id"] for p in client.get("/api/v1/social/feed", headers=h1).json()["items"]]
    assert feed_ids.index(meal.json()["id"]) < feed_ids.index(shame.json()["id"])
    meal_item = next(p for p in client.get("/api/v1/social/feed", headers=h1).json()["items"] if p["id"] == meal.json()["id"])
    assert "calories" not in (meal_item["achievement_card"] or {})

    # Story creation, deduplicated StoryView, author-only views list, and silent Mute filtering
    story = client.post("/api/v1/social/stories", headers=h3, json={"title": "Morning Walk", "visibility": "public", "stickers": ["Rhythm"]})
    assert story.status_code == 201
    sid = story.json()["id"]
    assert client.post(f"/api/v1/social/stories/{sid}/view", headers=h1).json()["view_count"] == 1
    assert client.post(f"/api/v1/social/stories/{sid}/view", headers=h1).json()["view_count"] == 1
    assert client.get(f"/api/v1/social/stories/{sid}/views", headers=h1).status_code == 403
    assert len(client.get(f"/api/v1/social/stories/{sid}/views", headers=h3).json()["items"]) == 1

    assert client.post(f"/api/v1/social/mutes/{u3_id}", headers=h1).status_code == 200
    assert all(p["user_id"] != u3_id for p in client.get("/api/v1/social/feed", headers=h1).json()["items"])
    assert all(s["user_id"] != u3_id for s in client.get("/api/v1/social/stories", headers=h1).json())
    assert len(client.get("/api/v1/social/mutes", headers=h1).json()["items"]) == 1
    assert client.delete(f"/api/v1/social/mutes/{u3_id}", headers=h1).status_code == 200


def test_private_follow_requests_remove_chaser_suggestions_and_showcase(client):
    u1_id, h1, _ = _reg(client, "priv_u1@vital.in", "Isha")
    u2_id, h2, _ = _reg(client, "priv_u2@vital.in", "Vikram")
    assert client.put("/api/v1/users/me/settings", headers=h2, json={"is_private_account": True}).status_code == 200
    assert client.post("/api/v1/goals", headers=h1, json={"primary_objective": "strength", "experience_level": "beginner"}).status_code == 201
    assert client.post("/api/v1/goals", headers=h2, json={"primary_objective": "strength", "experience_level": "beginner"}).status_code == 201

    sug = client.get("/api/v1/social/users/suggestions", headers=h1)
    assert sug.status_code == 200 and any(s["user_id"] == u2_id and s["shared_goal"] == "strength" for s in sug.json()["items"])

    req_f = client.post(f"/api/v1/social/follow/{u2_id}", headers=h1)
    assert req_f.status_code == 200 and req_f.json()["status"] == "pending" and req_f.json()["chasing"] is False
    assert client.get(f"/api/v1/social/users/{u2_id}/profile", headers=h1).json()["chasers_count"] == 0

    reqs = client.get("/api/v1/social/follow-requests", headers=h2).json()["items"]
    assert len(reqs) == 1
    acc = client.post(f"/api/v1/social/follow-requests/{reqs[0]['id']}/respond", headers=h2, json={"action": "accept"})
    assert acc.status_code == 200 and acc.json()["status"] == "accepted"

    showcase = client.get(f"/api/v1/social/users/{u2_id}/showcase", headers=h1)
    assert showcase.status_code == 200 and showcase.json()["deep_link"].startswith("vital://social/u/")
    assert client.delete(f"/api/v1/social/chasers/{u1_id}", headers=h2).json()["removed"] is True
    assert client.get(f"/api/v1/social/users/{u2_id}/profile", headers=h1).json()["chasers_count"] == 0


def test_inbox_message_requests_link_warning_reactions_and_ws_chat(client):
    u1_id, h1, _ = _reg(client, "chat_u1@vital.in", "Nikhil")
    u2_id, h2, tok2 = _reg(client, "chat_u2@vital.in", "Pooja")
    u3_id, h3, _ = _reg(client, "chat_u3@vital.in", "Riya")

    assert client.put("/api/v1/users/me/settings", headers=h3, json={"allow_messages_from": "none"}).status_code == 200
    assert client.post("/api/v1/social/inbox/conversations", headers=h1, json={"participant_user_ids": [u3_id]}).status_code == 403

    # u2 defaults to allow_messages_from="chasers"; non-chaser u1 creates a pending message request
    conv = client.post("/api/v1/social/inbox/conversations", headers=h1, json={"participant_user_ids": [u2_id]})
    assert conv.status_code == 201 and conv.json()["recipient_status"] == "pending"
    cid = conv.json()["id"]
    assert client.post(f"/api/v1/social/inbox/conversations/{cid}/messages", headers=h2, json={"content": "Wait"}).status_code == 403

    assert client.post(f"/api/v1/social/inbox/conversations/{cid}/respond", headers=h2, json={"action": "accept"}).json()["participant_status"] == "accepted"
    assert client.post(f"/api/v1/social/inbox/conversations/{cid}/mute", headers=h2, json={"muted": True}).json()["is_muted"] is True
    assert client.get("/api/v1/social/inbox/chat-config", headers=h1).json()["ws_path"] == "/ws/chat"

    # Unauthenticated WS rejected with 1008
    with pytest.raises(WebSocketDisconnect) as ws_err, client.websocket_connect("/ws/chat") as bad_ws:
        bad_ws.receive_json()
    assert ws_err.value.code == 1008

    # Authenticated WS receives live message & reaction broadcasts + suspicious link warning
    with client.websocket_connect(f"/ws/chat?token={tok2}") as ws:
        assert ws.receive_json()["type"] == "chat.connected"
        sent = client.post(f"/api/v1/social/inbox/conversations/{cid}/messages", headers=h1, json={"content": "Join via http://bit.ly/fit-deal"})
        assert sent.status_code == 201 and sent.json()["link_warning"] is True
        live_msg = ws.receive_json()
        assert live_msg["type"] == "chat.message" and live_msg["message"]["id"] == sent.json()["id"]

        rxn = client.post(f"/api/v1/social/inbox/messages/{sent.json()['id']}/reaction", headers=h2, json={"reaction": "cheer"})
        assert rxn.status_code == 200
        assert ws.receive_json()["type"] == "chat.reaction"


def test_cold_start_crews_sprint_invites_and_moderation_slas(client):
    u1_id, h1, _ = _reg(client, "crew_u1@vital.in", "Arjun")
    u2_id, h2, _ = _reg(client, "crew_u2@vital.in", "Sana")

    # 0-friend user automatically gets @vital_team sample posts on For-You feed
    cold_feed = client.get("/api/v1/social/feed", headers=h1)
    assert cold_feed.status_code == 200 and len(cold_feed.json()["items"]) == 3
    assert all(p["is_sample"] is True and p["author_username"] == "vital_team" for p in cold_feed.json()["items"])
    assert client.post("/api/v1/social/cold-start/seed", headers=h1).json()["sample_posts_count"] == 3

    # Crews + Crew Sprint + SocialInvite
    crews = client.get("/api/v1/social/crews", headers=h1).json()["items"]
    cali = next(c for c in crews if c["invite_code"] == "CALI-CLUB")
    assert client.post("/api/v1/social/crews/join", headers=h1, json={"invite_code": "CALI-CLUB"}).json()["joined"] is True
    assert client.post("/api/v1/nutrition/hydration/log", headers=h1, json={"amount_ml": 400}).status_code == 201
    sprint = client.get(f"/api/v1/social/crews/{cali['id']}/sprint", headers=h1).json()
    assert sprint["division"] in {"Open", "Bronze", "Silver", "Gold"} and sprint["entries"][0]["healthy_days"] >= 1

    inv = client.post("/api/v1/social/invites", headers=h1, json={"invite_type": "crew", "target_id": cali["id"]}).json()
    acc = client.post(f"/api/v1/social/invites/{inv['code']}/accept", headers=h2)
    assert acc.status_code == 200 and acc.json()["accepted"] is True and acc.json()["xp_awarded"] == 15
    assert client.post(f"/api/v1/social/crews/{cali['id']}/leave", headers=h2).json()["joined"] is False

    # Moderation: CSAM/prohibited substance rejected 422; self-harm/ED auto-hidden with Tele-MANAS 14416; SLAs & appeals
    assert client.post("/api/v1/social/posts", headers=h1, json={"post_type": "general", "caption": "DM to buy steroids fast", "visibility": "public"}).status_code == 422
    sh = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "general", "caption": "Tips for pro-ana water fast 5 days", "visibility": "public"})
    assert sh.status_code == 201 and sh.json()["is_hidden"] is True and "14416" in sh.json()["safety_notice"]["helpline"]

    clean_post = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "flex", "caption": "Evening run done!", "visibility": "public"}).json()
    rep = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "post", "target_id": clean_post["id"], "reason": "Harassment and impersonation"}).json()
    assert rep["priority_tier"] == "urgent_24h"
    appeal = client.post("/api/v1/social/appeals", headers=h2, json={"report_id": rep["id"], "reason": "False alarm on workout post"})
    assert appeal.status_code == 201 and appeal.json()["status"] == "pending"
    assert client.get("/api/v1/social/moderation/my-status", headers=h2).status_code == 200
    assert "14416" in client.get("/api/v1/social/trust/grievance-officer").json()["tele_manas_helpline"]
