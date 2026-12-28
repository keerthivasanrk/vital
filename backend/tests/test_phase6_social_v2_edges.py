"""Phase 6 Stage B1 edge-case tests: post/comment deletion, filters, Mux/Stream providers, blocks, SLAs."""

import httpx

from app.core.config import get_settings
from app.core.feature_flags import set_flag
from app.modules.social.models import Post


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1994-08-20",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_post_comment_reaction_delete_saved_and_community_filters(client):
    u1_id, h1 = _reg(client, "del_u1@vital.in", "Dev")
    u2_id, h2 = _reg(client, "del_u2@vital.in", "Naina")

    crews = client.get("/api/v1/social/crews", headers=h1).json()["items"]
    cid = crews[0]["id"]
    assert client.post(f"/api/v1/social/crews/{cid}/join", headers=h1).json()["joined"] is True

    p1 = client.post(
        "/api/v1/social/posts",
        headers=h1,
        json={"post_type": "flex", "caption": "Crew session done!", "visibility": "public", "community_id": cid},
    ).json()
    p2 = client.post(
        "/api/v1/social/posts",
        headers=h1,
        json={"post_type": "flex", "caption": "General walk", "visibility": "public"},
    ).json()

    assert client.post(f"/api/v1/social/posts/{p1['id']}/save", headers=h2).json()["saved"] is True
    assert client.post(f"/api/v1/social/posts/{p1['id']}/reaction", headers=h2, json={"reaction_type": "cheer"}).status_code == 200
    c = client.post(f"/api/v1/social/posts/{p1['id']}/comment", headers=h2, json={"content": "Great work!"}).json()

    saved_feed = client.get("/api/v1/social/feed?saved_only=true", headers=h2).json()["items"]
    assert [i["id"] for i in saved_feed] == [p1["id"]]
    comm_feed = client.get(f"/api/v1/social/feed?community_id={cid}", headers=h2).json()["items"]
    assert [i["id"] for i in comm_feed] == [p1["id"]]

    assert client.delete(f"/api/v1/social/posts/{p1['id']}/reaction", headers=h2).json()["removed"] is True
    assert client.delete(f"/api/v1/social/posts/{p1['id']}/comments/{c['id']}", headers=h1).status_code == 403
    assert client.delete(f"/api/v1/social/posts/{p1['id']}/comments/{c['id']}", headers=h2).json()["deleted"] is True
    assert client.delete(f"/api/v1/social/posts/{p2['id']}", headers=h2).status_code == 403
    assert client.delete(f"/api/v1/social/posts/{p2['id']}", headers=h1).json()["deleted"] is True
    assert client.get(f"/api/v1/social/posts/{p2['id']}", headers=h1).status_code == 404


def test_multipart_upload_mux_direct_upload_and_stream_chat_provider(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    _, h1 = _reg(client, "prov_u1@vital.in", "Karan")

    desc = client.post(
        "/api/v1/social/media/upload-url",
        headers=h1,
        json={"filename": "clip.mp4", "content_type": "video/mp4", "media_type": "video"},
    ).json()
    mp = client.post(
        "/api/v1/social/media/upload",
        headers=h1,
        data={"storage_key": desc["storage_key"], "upload_token": desc["upload_token"]},
        files={"file": ("clip.mp4", b"multipart-video-bytes", "video/mp4")},
    )
    assert mp.status_code == 200 and mp.json()["bytes_written"] == 21

    real_client = httpx.Client

    def _mock_mux(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(
            lambda req: httpx.Response(201, json={"data": {"id": "mux_up_99", "url": "https://storage.mux.com/upload/99"}})
        )
        return real_client(*args, **kwargs)

    monkeypatch.setattr(httpx, "Client", _mock_mux)
    monkeypatch.setenv("VITAL_CLIP_PROVIDER", "mux")
    monkeypatch.setenv("VITAL_MUX_TOKEN_ID", "mux_tok")
    monkeypatch.setenv("VITAL_MUX_TOKEN_SECRET", "mux_sec")
    monkeypatch.setenv("VITAL_CHAT_PROVIDER", "stream_chat")
    monkeypatch.setenv("VITAL_STREAM_CHAT_API_KEY", "stream_k")
    monkeypatch.setenv("VITAL_STREAM_CHAT_API_SECRET", "stream_secret_long_enough_for_hs256_jwt")
    get_settings.cache_clear()
    try:
        set_flag(db, "social_clips_external", True, actor_id="admin")
        set_flag(db, "stream_chat_sdk", True, actor_id="admin")
        mux_res = client.post(
            "/api/v1/social/media/upload-url",
            headers=h1,
            json={"filename": "mux.mp4", "content_type": "video/mp4", "media_type": "video"},
        )
        assert mux_res.status_code == 200 and mux_res.json()["provider"] == "mux"
        assert mux_res.json()["provider_asset_id"] == "mux_up_99"
        chat_cfg = client.get("/api/v1/social/inbox/chat-config", headers=h1)
        assert chat_cfg.status_code == 200 and chat_cfg.json()["stream_sdk_enabled"] is True
        assert chat_cfg.json()["stream_user_token"] is not None
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_blocks_conversation_decline_and_india_it_rules_report_tiers(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _reg(client, "sla_u1@vital.in", "Tina")
    u2_id, h2 = _reg(client, "sla_u2@vital.in", "Omar")

    assert client.post("/api/v1/social/friendships", headers=h1, json={"target_user_id": u2_id, "action": "request"}).status_code == 200
    assert client.post("/api/v1/social/friendships", headers=h2, json={"target_user_id": u1_id, "action": "accept"}).status_code == 200
    assert client.post(f"/api/v1/social/blocks/{u2_id}", headers=h1).json()["blocked"] is True
    assert client.get("/api/v1/social/friends", headers=h1).json()["friends"] == []

    target_post = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "flex", "caption": "Public post", "visibility": "public"}).json()
    csam_rep = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "post", "target_id": target_post["id"], "reason": "Suspected child sexual exploitation"}).json()
    assert csam_rep["priority_tier"] == "critical_child_safety"
    with SessionLocal() as db:
        assert db.get(Post, target_post["id"]).is_hidden is True

    p2 = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "flex", "caption": "Morning walk", "visibility": "public"}).json()
    sh_rep = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "post", "target_id": p2["id"], "reason": "Encouraging self-harm"}).json()
    assert sh_rep["priority_tier"] == "self_harm_ed" and "14416" in sh_rep["helpline_notice"]

    u3_id, h3 = _reg(client, "sla_u3@vital.in", "Zoya")
    conv = client.post("/api/v1/social/inbox/conversations", headers=h1, json={"participant_user_ids": [u3_id]}).json()
    assert client.post(f"/api/v1/social/inbox/conversations/{conv['id']}/respond", headers=h3, json={"action": "decline"}).json()["participant_status"] == "declined"
    assert client.get("/api/v1/social/inbox/conversations", headers=h3).json()["items"] == []

    std_rep = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "user", "target_id": u2_id, "reason": "Off topic commercial promo"}).json()
    assert std_rep["priority_tier"] == "standard_15d" and std_rep["sla_due_at"] is not None
