"""Phase 6 Stage B2 edge tests: warn_user, appeal upheld, story restoration, and DPDP-deleted safety."""

from app.core.outbox import AuditLog
from app.modules.identity.models import User
from app.modules.platform.models import Notification
from app.modules.social.models import Post, Story
from app.modules.social.models_v2 import ModerationAppeal


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1992-11-03",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _promote_admin(client, SessionLocal, user_id: str, email: str) -> dict[str, str]:
    with SessionLocal() as db:
        u = db.get(User, user_id)
        assert u is not None
        u.role = "admin"
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_warn_user_appeal_upheld_story_overturn_and_dpdp_deleted_guard(client, test_db_session):
    _, SessionLocal = test_db_session
    adm_id, _ = _reg(client, "edge_adm@vital.in", "ModEdge")
    h_adm = _promote_admin(client, SessionLocal, adm_id, "edge_adm@vital.in")
    u1_id, h1 = _reg(client, "edge_u1@vital.in", "MemberOne")
    u2_id, h2 = _reg(client, "edge_u2@vital.in", "MemberTwo")

    p1 = client.post("/api/v1/social/posts", headers=h1, json={"post_type": "flex", "caption": "Upheld post", "visibility": "public"}).json()
    s1 = client.post("/api/v1/social/stories", headers=h1, json={"title": "Restorable story", "visibility": "public"}).json()

    r_warn = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "post", "target_id": p1["id"], "reason": "Tone check"}).json()
    warn_res = client.post(f"/api/v1/admin/moderation/reports/{r_warn['id']}/action", headers=h_adm, json={"action": "warn_user", "note": "Gentle reminder"})
    assert warn_res.status_code == 200 and warn_res.json()["status"] == "resolved"
    assert client.post(f"/api/v1/admin/moderation/reports/{r_warn['id']}/action", headers=h_adm, json={"action": "hide_content", "note": "Hide post"}).status_code == 200

    app_upheld = client.post("/api/v1/social/appeals", headers=h1, json={"report_id": r_warn["id"], "reason": "Please check again"}).json()
    upheld_res = client.post(f"/api/v1/admin/moderation/appeals/{app_upheld['id']}/resolve", headers=h_adm, json={"decision": "upheld", "note": "Policy applies"})
    assert upheld_res.status_code == 200 and upheld_res.json()["status"] == "upheld"

    r_story = client.post("/api/v1/social/reports", headers=h2, json={"target_type": "story", "target_id": s1["id"], "reason": "Check story"}).json()
    assert client.post(f"/api/v1/admin/moderation/reports/{r_story['id']}/action", headers=h_adm, json={"action": "hide_content", "note": "Temporarily hidden"}).status_code == 200
    app_story = client.post("/api/v1/social/appeals", headers=h1, json={"report_id": r_story["id"], "reason": "False report"}).json()
    assert client.post(f"/api/v1/admin/moderation/appeals/{app_story['id']}/resolve", headers=h_adm, json={"decision": "overturned", "note": "Story restored"}).json()["status"] == "overturned"

    with SessionLocal() as db:
        assert db.get(Post, p1["id"]).is_hidden is True
        assert db.get(Story, s1["id"]).visibility == "public"
        assert db.query(AuditLog).filter_by(action="USER_WARNED").count() == 1
        assert db.query(AuditLog).filter_by(action="APPEAL_RESOLVED").count() == 2
        assert any("upheld" in n.body.lower() for n in db.query(Notification).filter_by(user_id=u1_id, category="moderation").all())

        # DPDP-deleted appellant cannot be reactivated by overturning an appeal
        del_app = ModerationAppeal(appellant_user_id=u2_id, target_type="user", target_id=u2_id, reason="Restore me", status="pending")
        db.add(del_app)
        db.commit()
        del_app_id = del_app.id

    assert client.delete("/api/v1/privacy/account", headers=h2).status_code == 200
    with SessionLocal() as db:
        assert db.get(ModerationAppeal, del_app_id) is None
        # Even if an appeal targets a deleted user record directly, restore_overturned_target must never set is_active=True
        orphan_app = ModerationAppeal(appellant_user_id=u1_id, target_type="user", target_id=u2_id, reason="Target deleted", status="pending")
        db.add(orphan_app)
        db.commit()
        orphan_id = orphan_app.id

    assert client.post(f"/api/v1/admin/moderation/appeals/{orphan_id}/resolve", headers=h_adm, json={"decision": "overturned", "note": "Check deleted guard"}).status_code == 200
    with SessionLocal() as db:
        assert db.get(User, u2_id).is_active is False and db.get(User, u2_id).deleted_at is not None
