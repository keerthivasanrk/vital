"""Phase 6 Stage B2 tests: Admin moderation SLA queue, 6-target previews/actions, appeals, and DPDP verification."""

from datetime import UTC, datetime, timedelta

from app.core.outbox import AuditLog
from app.modules.gamification.models import (
    Challenge,
    ChallengeInvite,
    ChallengeMember,
    ChallengeResult,
)
from app.modules.identity.models import RefreshToken, User
from app.modules.platform.models import Notification
from app.modules.social.models import Comment, InboxMessage, Post, Report, Story
from app.modules.social.models_v2 import ModerationAppeal


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str], str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1993-07-10",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    d = res.json()
    return d["user_id"], {"Authorization": f"Bearer {d['access_token']}"}, d["refresh_token"]


def _promote(client, SessionLocal, user_id: str, email: str, role: str) -> dict[str, str]:
    with SessionLocal() as db:
        u = db.get(User, user_id)
        assert u is not None
        u.role = role
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_moderation_rbac_sla_countdown_filters_and_masked_previews(client, test_db_session):
    _, SessionLocal = test_db_session
    mod_id, _, _ = _reg(client, "mod_q@vital.in", "ModOne")
    u1_id, h1, _ = _reg(client, "rep_u1@vital.in", "AuthorOne")
    u2_id, h2, _ = _reg(client, "rep_u2@vital.in", "ReporterOne")

    assert client.get("/api/v1/admin/moderation/reports", headers=h1).status_code == 403
    assert client.get("/api/v1/admin/moderation/appeals", headers=h1).status_code == 403
    h_mod = _promote(client, SessionLocal, mod_id, "mod_q@vital.in", "moderator")

    post = client.post("/api/v1/social/posts", headers=h1, json={"post_type": "flex", "caption": "Ping me at a@b.in or +919876543210", "visibility": "public"}).json()
    clip = client.post("/api/v1/social/posts", headers=h1, json={"post_type": "clip", "caption": "Clip check", "visibility": "public"}).json()
    story = client.post("/api/v1/social/stories", headers=h1, json={"title": "Story secret@x.com", "visibility": "public"}).json()
    comm = client.post(f"/api/v1/social/posts/{post['id']}/comment", headers=h1, json={"content": "Call 9876543210 now"}).json()
    conv = client.post("/api/v1/social/inbox/conversations", headers=h1, json={"participant_user_ids": [u2_id]}).json()
    assert client.post(f"/api/v1/social/inbox/conversations/{conv['id']}/respond", headers=h2, json={"action": "accept"}).status_code == 200
    msg = client.post(f"/api/v1/social/inbox/conversations/{conv['id']}/messages", headers=h1, json={"content": "DM me test@mail.com"}).json()

    r_post = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "post", "target_id": post["id"], "reason": "Harassment"}).json()
    r_clip = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "clip", "target_id": clip["id"], "reason": "Off topic"}).json()
    r_story = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "story", "target_id": story["id"], "reason": "Spam"}).json()
    r_comm = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "comment", "target_id": comm["id"], "reason": "Spam comment"}).json()
    r_msg = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "message", "target_id": msg["id"], "reason": "Unsolicited DM"}).json()
    r_user = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "user", "target_id": u1_id, "reason": "Impersonating someone"}).json()

    with SessionLocal() as db:
        overdue = db.get(Report, r_post["id"])
        overdue.sla_due_at = datetime.now(UTC) - timedelta(minutes=30)
        db.commit()

    all_reps = client.get("/api/v1/admin/moderation/reports?status=open", headers=h_mod).json()
    by_id = {r["id"]: r for r in all_reps}
    assert len(by_id) == 6
    assert by_id[r_post["id"]]["sla_breached"] is True and by_id[r_post["id"]]["sla_remaining_minutes"] == 0
    assert by_id[r_clip["id"]]["sla_breached"] is False and by_id[r_clip["id"]]["sla_remaining_minutes"] > 0

    assert "[redacted-email]" in by_id[r_post["id"]]["target_preview"]["snippet"]
    assert "[redacted-phone]" in by_id[r_post["id"]]["target_preview"]["snippet"]
    assert by_id[r_clip["id"]]["target_preview"]["target_type"] == "clip"
    assert "[redacted-email]" in by_id[r_story["id"]]["target_preview"]["snippet"]
    assert "[redacted-phone]" in by_id[r_comm["id"]]["target_preview"]["snippet"]
    assert by_id[r_msg["id"]]["target_preview"]["redacted_for_privacy"] is True
    assert "email" not in by_id[r_user["id"]]["target_preview"] and by_id[r_user["id"]]["target_preview"]["display_name"] == "AuthorOne"

    urgent = client.get("/api/v1/admin/moderation/reports?priority_tier=urgent_24h", headers=h_mod).json()
    assert {r["id"] for r in urgent} == {r_post["id"], r_user["id"]}


def test_moderation_actions_appeals_resolution_and_dpdp_completeness(client, test_db_session):
    _, SessionLocal = test_db_session
    admin_id, _, _ = _reg(client, "adm_m@vital.in", "AdminMod")
    h_adm = _promote(client, SessionLocal, admin_id, "adm_m@vital.in", "admin")
    u1_id, h1, _ = _reg(client, "app_u1@vital.in", "CreatorUser")
    u2_id, h2, _ = _reg(client, "app_u2@vital.in", "WatcherUser")

    post = client.post("/api/v1/social/posts", headers=h1, json={"post_type": "flex", "caption": "Post to hide", "visibility": "public"}).json()
    story = client.post("/api/v1/social/stories", headers=h1, json={"title": "Story to hide", "visibility": "public"}).json()
    comm = client.post(f"/api/v1/social/posts/{post['id']}/comment", headers=h1, json={"content": "Bad comment"}).json()
    conv = client.post("/api/v1/social/inbox/conversations", headers=h1, json={"participant_user_ids": [u2_id]}).json()
    assert client.post(f"/api/v1/social/inbox/conversations/{conv['id']}/respond", headers=h2, json={"action": "accept"}).status_code == 200
    msg = client.post(f"/api/v1/social/inbox/conversations/{conv['id']}/messages", headers=h1, json={"content": "Bad DM"}).json()
    post_csam = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "flex", "caption": "Clean post", "visibility": "public"}).json()

    rp_post = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "post", "target_id": post["id"], "reason": "Spam"}).json()
    rp_story = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "story", "target_id": story["id"], "reason": "Spam"}).json()
    rp_comm = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "comment", "target_id": comm["id"], "reason": "Spam"}).json()
    rp_msg = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "message", "target_id": msg["id"], "reason": "Spam"}).json()
    rp_adm = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "user", "target_id": admin_id, "reason": "Check"}).json()
    rp_csam = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "post", "target_id": post_csam["id"], "reason": "Suspected child sexual exploitation"}).json()

    assert client.post(f"/api/v1/admin/moderation/reports/{rp_adm['id']}/action", headers=h_adm, json={"action": "suspend_user", "note": "Admin guard"}).status_code == 403
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_post['id']}/hide-post", headers=h_adm).json()["status"] == "resolved_hidden"
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_story['id']}/action", headers=h_adm, json={"action": "hide_content", "note": "Hide story"}).status_code == 200
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_comm['id']}/action", headers=h_adm, json={"action": "hide_content", "note": "Hide comment"}).status_code == 200
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_msg['id']}/action", headers=h_adm, json={"action": "hide_content", "note": "Hide dm"}).status_code == 200
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_adm['id']}/action", headers=h_adm, json={"action": "dismiss", "note": "No violation"}).json()["status"] == "dismissed"
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_csam['id']}/action", headers=h_adm, json={"action": "escalate_csam", "note": "Escalated"}).status_code == 200

    appeal = client.post("/api/v1/social/appeals", headers=h1, json={"report_id": rp_post["id"], "reason": "Valid workout post"}).json()
    assert client.post(f"/api/v1/admin/moderation/reports/{rp_story['id']}/action", headers=h_adm, json={"action": "suspend_user", "note": "Pause account"}).status_code == 200
    with SessionLocal() as db:
        assert db.get(User, u1_id).is_active is False
        assert db.get(User, u2_id).is_active is False
        assert db.get(Comment, comm["id"]).content == "[Removed by moderation]"
        assert db.get(InboxMessage, msg["id"]).content == "[Removed by moderation]"
        assert db.get(Story, story["id"]).visibility == "private"
        assert all(t.revoked_at is not None for t in db.query(RefreshToken).filter_by(user_id=u1_id).all())
        assert db.query(Notification).filter_by(user_id=u1_id, category="moderation").count() == 5
        assert any("appeal" in n.body.lower() for n in db.query(Notification).filter_by(user_id=u1_id).all())

    assert len(client.get("/api/v1/admin/moderation/appeals?status=pending", headers=h_adm).json()["items"]) == 1
    ov = client.post(f"/api/v1/admin/moderation/appeals/{appeal['id']}/resolve", headers=h_adm, json={"decision": "overturned", "note": "Restored"}).json()
    assert ov["status"] == "overturned"
    assert client.post(f"/api/v1/admin/moderation/appeals/{appeal['id']}/resolve", headers=h_adm, json={"decision": "upheld", "note": "Again"}).status_code == 409

    with SessionLocal() as db:
        assert db.get(Post, post["id"]).is_hidden is False and db.get(User, u1_id).is_active is True
        assert db.query(AuditLog).filter_by(action="APPEAL_RESOLVED", target_id=appeal["id"]).count() == 1
        assert db.query(AuditLog).filter_by(action="CSAM_ESCALATED").count() == 1

    # Re-login restored u1, finalize a Battle, verify full DPDP export + erasure across Challenges & Moderation
    h1_fresh = {"Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': 'app_u1@vital.in', 'password': 'StrongPassword123!'}).json()['access_token']}"}
    ch = client.post("/api/v1/gamification/challenges", headers=h1_fresh, json={"title": "DPDP Battle", "category": "consistency"}).json()
    assert client.post(f"/api/v1/gamification/challenges/{ch['id']}/finalize", headers=h1_fresh).status_code == 200

    exp = client.post("/api/v1/privacy/export", headers=h1_fresh).json()["data"]
    assert len(exp["challenge_memberships"]) == 1 and exp["challenge_memberships"][0]["challenge_id"] == ch["id"]
    assert len(exp["challenge_results"]) == 1 and len(exp["moderation_appeals"]) == 1
    assert exp["social_reports"][0]["resolution_action"] == "escalate_csam"

    assert client.delete("/api/v1/privacy/account", headers=h1_fresh).status_code == 200
    with SessionLocal() as db:
        assert db.query(Challenge).filter_by(creator_user_id=u1_id).count() == 0
        assert db.query(ChallengeMember).filter_by(user_id=u1_id).count() == 0
        assert db.query(ChallengeResult).filter_by(user_id=u1_id).count() == 0
        assert db.query(ChallengeInvite).filter_by(inviter_user_id=u1_id).count() == 0
        assert db.query(ModerationAppeal).filter_by(appellant_user_id=u1_id).count() == 0
        assert db.query(Report).filter_by(reporter_user_id=u1_id).count() == 0
        assert db.get(User, u1_id).deleted_at is not None and db.get(User, u1_id).is_active is False
