"""Phase 0 Track 2 defect regression tests (D12-D13 XP caps, subscriptions, flags, RevenueCat, moderation)."""

import base64
import io

from PIL import Image

from app.core.outbox import AuditLog
from app.modules.gamification.models import ChallengeMember
from app.modules.identity.models import User
from app.modules.social.models import Post, Report


def _register_user(client, *, email: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": "Test User",
            "date_of_birth": "1995-05-10",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_d12_d13_xp_caps_subscriptions_flags_revenuecat_and_moderation(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register_user(client, email="d12_u1@vital.in")
    _, h2 = _register_user(client, email="d12_u2@vital.in")

    for idx in range(4):
        ws = client.post("/api/v1/verification/session", headers=h2, json={"activity_type": "drinking_water"}).json()
        img = Image.new("RGB", (128, 128), (30 + idx * 35, 90, 170))
        for x in range(16 + idx * 20, 90):
            for y in range(10 + idx * 15, 110):
                img.putpixel((x, y), (240 - idx * 20, 210, 60 + idx * 30))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        ev_w = client.post(
            "/api/v1/verification/submit",
            headers=h2,
            json={"session_id": ws["session_id"], "nonce": ws["nonce"], "capture_source": "in_app_camera", "image_base64": base64.b64encode(buf.getvalue()).decode("ascii")},
        ).json()
        assert ev_w["status"] == "evidence_accepted"
        aw = client.post(
            "/api/v1/gamification/award-activity",
            headers={**h2, "Idempotency-Key": f"hyd-xp-{idx}"},
            json={"activity_code": "hydration_target", "source_event_key": f"hyd-src-{idx}", "evidence_id": ev_w["evidence_id"]},
        )
        assert aw.status_code == 200
        if idx < 3:
            assert aw.json()["awarded"] is True
        else:
            assert aw.json()["awarded"] is False and aw.json()["reason"] == "daily_xp_cap_reached"

    ch_h2 = client.post("/api/v1/gamification/challenges", headers=h2, json={"title": "Verified Battle"}).json()
    with SessionLocal() as db:
        assert db.query(ChallengeMember).filter(ChallengeMember.challenge_id == ch_h2["id"]).first().score == 0.0

    assert client.post("/api/v1/subscriptions/activate", headers=h1, json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"}).status_code == 403
    flags_pub = client.get("/api/v1/platform/feature-flags")
    assert flags_pub.status_code == 200 and flags_pub.json()["flags"]["self_serve_plan_activation"] is False

    with SessionLocal() as db:
        db.get(User, u1_id).role = "admin"
        db.commit()
    admin_tok = client.post("/api/v1/auth/login", json={"email": "d12_u1@vital.in", "password": "StrongPassword123!"}).json()["access_token"]
    admin_h = {"Authorization": f"Bearer {admin_tok}"}

    toggle = client.put("/api/v1/admin/feature-flags/self_serve_plan_activation", headers=admin_h, json={"enabled": True})
    assert toggle.status_code == 200 and toggle.json()["enabled"] is True

    act_sub = client.post("/api/v1/subscriptions/activate", headers={**h1, "Idempotency-Key": "sub-act-1"}, json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"})
    assert act_sub.status_code == 200 and act_sub.json()["plan_code"] == "plus"
    assert client.post("/api/v1/subscriptions/activate", headers={**h1, "Idempotency-Key": "sub-act-1"}, json={"plan_code": "plus", "provider": "internal", "payment_id": "pay_self_1"}).status_code == 200

    assert client.post("/api/v1/webhooks/revenuecat", headers={"Authorization": "wrong-secret"}, json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}}).status_code == 401
    rc_ok = client.post("/api/v1/webhooks/revenuecat", headers={"Authorization": "Bearer dev-revenuecat-auth"}, json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}})
    assert rc_ok.status_code == 200 and rc_ok.json()["status"] == "processed"
    assert client.get("/api/v1/subscriptions/me", headers=h1).json()["plan_code"] == "pro"
    assert client.post("/api/v1/webhooks/revenuecat", headers={"Authorization": "Bearer dev-revenuecat-auth"}, json={"event": {"id": "rc_evt_1", "type": "INITIAL_PURCHASE", "app_user_id": u1_id, "product_id": "vital_pro_monthly"}}).json()["status"] == "already_processed"

    assert client.post("/api/v1/admin/moderation/reports/missing-rep/hide-post", headers=admin_h).status_code == 404
    post_res = client.post("/api/v1/social/posts", headers=h2, json={"post_type": "flex", "caption": "Check post", "visibility": "public"})
    rep_res = client.post("/api/v1/social/reports", headers=h1, json={"target_type": "post", "target_id": post_res.json()["id"], "reason": "Spam"})
    hide_res = client.post(f"/api/v1/admin/moderation/reports/{rep_res.json()['id']}/hide-post", headers=admin_h)
    assert hide_res.status_code == 200 and hide_res.json()["status"] == "resolved_hidden"
    with SessionLocal() as db:
        assert db.get(Post, post_res.json()["id"]).is_hidden is True
        assert db.get(Report, rep_res.json()["id"]).status == "resolved_hidden"
        assert db.query(AuditLog).filter(AuditLog.action == "MODERATION_HIDE_POST").count() == 1
