"""Phase 9 Stage B2 E2E tests: pollable DPDP export/erasure, step-up, and /admin/security/* RBAC."""

import json
import time
from datetime import UTC, datetime, timedelta
from typing import Any

import pyotp
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.errors import VitalAppError
from app.core.outbox import AuditLog, record_audit
from app.core.rate_limit import reset_rate_limiter
from app.core.storage import storage
from app.modules.identity.models import RefreshToken, User
from app.modules.marketplace.models_ledger import Invoice
from app.modules.platform.admin_security_service import update_user_role_admin
from app.modules.platform.models import AccountDeletionJob, DataExportJob
from app.modules.platform.privacy_jobs_service import execute_due_scheduled_deletions


def _reg(client: TestClient, email: str, name: str, phone: str | None = None) -> tuple[str, dict[str, str], dict[str, Any]]:
    payload: dict[str, Any] = {
        "email": email, "password": "StrongPassword123!", "display_name": name,
        "date_of_birth": "1994-06-15", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
    }
    if phone is not None:
        payload["phone"] = phone
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}, body


def _role_hdrs(client: TestClient, SessionLocal: Any, user_id: str, email: str, role: str) -> dict[str, str]:
    with SessionLocal() as db:
        u = db.get(User, user_id)
        assert u is not None
        u.role = role
        db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_dpdp_pollable_export_download_isolation_expiry_and_rate_limit(client: TestClient, test_db_session: Any, monkeypatch: Any) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    u1_id, h1, _ = _reg(client, "dpdp_exp1@vital.in", "Asha")
    _, h2, _ = _reg(client, "dpdp_exp2@vital.in", "Vikram")

    exp = client.post("/api/v1/privacy/export", headers=h1)
    assert exp.status_code == 200, exp.text
    ebody = exp.json()
    job_id = ebody["export_job_id"]
    assert ebody["status"] == "completed" and ebody["export_format"] == "json_csv"
    assert ebody["download_expires_at"].endswith("Z") and "user" in ebody["data"]

    s_res = client.get(f"/api/v1/privacy/export/{job_id}", headers=h1)
    assert s_res.status_code == 200
    sbody = s_res.json()
    assert sbody["export_job_id"] == job_id and sbody["download_url"].endswith(f"/export/{job_id}/download")
    assert sbody["created_at"].endswith("Z") and sbody["completed_at"].endswith("Z")

    assert client.get(f"/api/v1/privacy/export/{job_id}", headers=h2).status_code == 404
    assert client.get(f"/api/v1/privacy/export/{job_id}/download", headers=h2).status_code == 404
    assert client.get("/api/v1/privacy/export/missing-job", headers=h1).status_code == 404

    dl = client.get(sbody["download_url"], headers=h1)
    assert dl.status_code == 200
    assert dl.headers["content-disposition"] == f'attachment; filename="vital-dpdp-export-{job_id}.json"'
    assert dl.headers["cache-control"] == "no-store"
    assert json.loads(dl.content)["user"]["id"] == u1_id

    with SessionLocal() as db:
        job = db.get(DataExportJob, job_id)
        assert job is not None
        job.download_expires_at = datetime.now(UTC) - timedelta(minutes=1)
        db.commit()
    exp_err = client.get(f"/api/v1/privacy/export/{job_id}/download", headers=h1)
    assert exp_err.status_code == 410 and exp_err.json()["type"].endswith("/export_download_expired")

    monkeypatch.setenv("VITAL_RATE_LIMIT_AUTH_PER_MINUTE", "2")
    get_settings.cache_clear()
    reset_rate_limiter()
    try:
        assert client.post("/api/v1/privacy/export", headers=h2).status_code == 200
        assert client.post("/api/v1/privacy/export", headers=h2).status_code == 200
        rl = client.post("/api/v1/privacy/export", headers=h2)
        assert rl.status_code == 429 and int(rl.headers["retry-after"]) >= 1
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
        reset_rate_limiter()


def test_dpdp_cooling_off_schedule_cancel_batch_and_2fa_step_up_erasure(client: TestClient, test_db_session: Any) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    u1_id, h1, _ = _reg(client, "cool_u1@vital.in", "Meera")
    u2_id, h2, _ = _reg(client, "mfa_del@vital.in", "Rohan")
    u3_id, h3, _ = _reg(client, "req_step@vital.in", "Kiran")

    req_denied = client.request("DELETE", "/api/v1/privacy/account", headers=h3, json={"require_step_up": True})
    assert req_denied.status_code == 403 and req_denied.json()["type"].endswith("/step_up_required")
    req_ok = client.request("DELETE", "/api/v1/privacy/account", headers=h3, json={"require_step_up": True, "password": "StrongPassword123!"})
    assert req_ok.status_code == 200 and req_ok.json()["step_up_verified"] is True

    assert client.get("/api/v1/privacy/account/status", headers=h1).json()["status"] == "none"
    no_step = client.post("/api/v1/privacy/account/request", headers=h1, json={"reason_code": "No Longer Needed"})
    assert no_step.status_code == 403 and no_step.json()["type"].endswith("/step_up_required")

    step_tok = client.post("/api/v1/auth/step-up", headers=h1, json={"password": "StrongPassword123!", "purpose": "dpdp_delete"}).json()["step_up_token"]
    sched = client.post("/api/v1/privacy/account/request", headers=h1, json={"step_up_token": step_tok, "reason_code": "Privacy Preference"})
    assert sched.status_code == 200, sched.text
    j1_id = sched.json()["deletion_job_id"]
    assert sched.json()["status"] == "scheduled" and sched.json()["step_up_verified"] is True and sched.json()["reason_code"] == "privacy_preference"
    assert client.get("/api/v1/privacy/account/status", headers=h1).json()["status"] == "scheduled"

    cancel = client.post("/api/v1/privacy/account/cancel-erasure", headers=h1)
    assert cancel.status_code == 200 and cancel.json()["status"] == "cancelled" and cancel.json()["cancelled_at"].endswith("Z")
    assert client.post("/api/v1/privacy/account/cancel-erasure", headers=h1).status_code == 404

    sched2 = client.post("/api/v1/privacy/account/request", headers=h1, json={"password": "StrongPassword123!", "reason_code": "custom_reason"})
    assert sched2.status_code == 200 and sched2.json()["reason_code"] == "other"
    j2_id = sched2.json()["deletion_job_id"]
    storage.put_bytes(bucket=storage.evidence_bucket, key=f"exports/{u1_id}/seed.json", data=b"{}")

    with SessionLocal() as db:
        assert db.get(User, u3_id).deleted_at is not None
        db.add(Invoice(invoice_number="INV-B2-1", invoice_kind="membership", user_id=u1_id, recipient_name="Meera", subtotal_paise=1000, tax_paise=180, total_paise=1180))
        assert execute_due_scheduled_deletions(db)["processed"] == 0
        due_job = db.get(AccountDeletionJob, j2_id)
        assert due_job is not None
        due_job.scheduled_purge_at = datetime.now(UTC) - timedelta(minutes=5)
        db.commit()
        batch = execute_due_scheduled_deletions(db)
        assert batch["processed"] == 1 and batch["completed_job_ids"] == [j2_id]
        assert db.get(AccountDeletionJob, j1_id).status == "cancelled" and db.get(AccountDeletionJob, j2_id).status == "completed"
        assert db.get(User, u1_id).deleted_at is not None
        inv = db.query(Invoice).filter(Invoice.invoice_number == "INV-B2-1").one()
        assert inv.user_id is None and inv.recipient_name == "deleted_user" and inv.total_paise == 1180
        assert db.query(AuditLog).filter(AuditLog.action == "DPDP_ERASURE_SCHEDULED").count() >= 1
        assert db.query(AuditLog).filter(AuditLog.action == "DPDP_ERASURE_CANCELLED").count() == 1
    assert storage.read_bytes(bucket=storage.evidence_bucket, key=f"exports/{u1_id}/seed.json") is None

    secret = client.post("/api/v1/users/me/2fa/totp/setup", headers=h2).json()["secret"]
    totp = pyotp.TOTP(secret)
    assert client.post("/api/v1/users/me/2fa/totp/confirm", headers=h2, json={"code": totp.at(time.time() - 30)}).status_code == 200
    denied = client.delete("/api/v1/privacy/account", headers=h2)
    assert denied.status_code == 403 and denied.json()["type"].endswith("/step_up_required")
    bad_tok = client.request("DELETE", "/api/v1/privacy/account", headers=h2, json={"step_up_token": step_tok})
    assert bad_tok.status_code == 403 and bad_tok.json()["type"].endswith("/step_up_required")
    step2 = client.post("/api/v1/auth/step-up", headers=h2, json={"code": totp.now(), "purpose": "dpdp_delete"})
    ok_del = client.request("DELETE", "/api/v1/privacy/account", headers=h2, json={"step_up_token": step2.json()["step_up_token"]})
    assert ok_del.status_code == 200 and ok_del.json()["step_up_verified"] is True
    with SessionLocal() as db:
        assert db.get(User, u2_id).deleted_at is not None


def test_admin_security_audit_masked_users_rbac_suspend_unlock_and_compliance(client: TestClient, test_db_session: Any) -> None:
    _, SessionLocal = test_db_session
    reset_rate_limiter()
    admin_id, _, _ = _reg(client, "sec_admin@vital.in", "AdminOne", phone="+919876543210")
    mod_id, _, _ = _reg(client, "sec_mod@vital.in", "ModOne")
    u1_id, h1, t1 = _reg(client, "sec_user@vital.in", "TargetUser", phone="+919988776655")
    h_adm = _role_hdrs(client, SessionLocal, admin_id, "sec_admin@vital.in", "admin")
    h_mod = _role_hdrs(client, SessionLocal, mod_id, "sec_mod@vital.in", "moderator")

    assert client.get("/api/v1/admin/security/audit-logs", headers=h1).status_code == 403
    assert client.get("/api/v1/admin/security/users", headers=h_mod).status_code == 403
    assert client.get("/api/v1/admin/security/compliance-summary", headers=h_mod).status_code == 403

    with SessionLocal() as db:
        record_audit(db, actor_user_id=admin_id, action="SECURITY_PROBE", target_type="user", target_id=u1_id, details={"note": "Check leak@vital.in", "totp_secret": "SECRET_SEED", "password": "raw"})
        db.commit()
    aud = client.get("/api/v1/admin/security/audit-logs?action=SECURITY_PROBE", headers=h_mod)
    assert aud.status_code == 200
    a_item = aud.json()["items"][0]
    assert a_item["actor_email_masked"] == "s***n@vital.in"
    assert a_item["details"]["totp_secret"] == "[REDACTED]" and a_item["details"]["password"] == "[REDACTED]"
    assert "[REDACTED_EMAIL]" in a_item["details"]["note"] and a_item["created_at"].endswith("Z")

    users_res = client.get("/api/v1/admin/security/users?query=TargetUser", headers=h_adm)
    assert users_res.status_code == 200 and users_res.json()["total"] == 1
    u_row = users_res.json()["items"][0]
    assert u_row["email_masked"] == "s***r@vital.in" and u_row["phone_masked"] == "***6655" and u_row["active_sessions_count"] >= 1
    assert "email" not in u_row and "phone" not in u_row and "password_hash" not in u_row

    assert client.post(f"/api/v1/admin/security/users/{admin_id}/role", headers=h_adm, json={"role": "user", "note": "Self demote"}).status_code == 400
    assert client.post(f"/api/v1/admin/security/users/{u1_id}/role", headers=h_adm, json={"role": "moderator", "note": "Promote mod"}).status_code == 200
    assert client.post(f"/api/v1/admin/security/users/{u1_id}/role", headers=h_adm, json={"role": "user", "note": "Demote back"}).status_code == 200
    with SessionLocal() as db:
        mod_actor = db.get(User, mod_id)
        assert mod_actor is not None
        with pytest.raises(VitalAppError) as last_err:
            update_user_role_admin(db, admin=mod_actor, target_user_id=admin_id, new_role="user", note="Last admin check")
        assert last_err.value.status_code == 409 and last_err.value.error_code == "cannot_remove_last_admin"

    assert client.post(f"/api/v1/admin/security/users/{admin_id}/suspend", headers=h_adm, json={"suspended": True, "reason": "Self"}).status_code == 400
    susp = client.post(f"/api/v1/admin/security/users/{u1_id}/suspend", headers=h_adm, json={"suspended": True, "reason": "Policy review"})
    assert susp.status_code == 200 and susp.json()["revoked_sessions"] >= 1
    assert client.get("/api/v1/users/me", headers=h1).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": t1["refresh_token"]}).status_code == 401
    assert client.post(f"/api/v1/admin/security/users/{u1_id}/suspend", headers=h_adm, json={"suspended": False, "reason": "Cleared"}).json()["is_active"] is True

    for _ in range(5):
        client.post("/api/v1/auth/login", json={"email": "sec_user@vital.in", "password": "WrongPassword!"})
    assert client.post("/api/v1/auth/login", json={"email": "sec_user@vital.in", "password": "StrongPassword123!"}).status_code == 423
    assert client.post(f"/api/v1/admin/security/users/{u1_id}/unlock", headers=h_adm, json={"note": "Verified owner"}).json()["unlocked"] is True
    assert "access_token" in client.post("/api/v1/auth/login", json={"email": "sec_user@vital.in", "password": "StrongPassword123!"}).json()

    comp = client.get("/api/v1/admin/security/compliance-summary", headers=h_adm).json()
    assert comp["pending_external_pentest"] is True and comp["pentest_status_notice"]
    assert comp["total_users"] == 3 and comp["audit_logs_total"] >= 3
    with SessionLocal() as db:
        assert db.query(RefreshToken).filter(RefreshToken.user_id == u1_id, RefreshToken.revoked_at.is_not(None)).count() >= 1
