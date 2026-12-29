"""Phase 9 Stage A tests: security config, flags, crypto, S3 hook, Alembic c4f8a2d9e607, and DPDP closure."""

import io
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt
import pyotp
import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text

from app.core import encryption as enc
from app.core import security as sec
from app.core.config import Settings, get_settings
from app.core.database import Base
from app.core.feature_flags import is_enabled, list_flags
from app.core.observability import scrub_sentry_event
from app.core.outbox import AuditLog
from app.core.storage import ObjectStorageService, storage
from app.modules.gamification.models import LeaderboardSnapshot
from app.modules.identity.models import RefreshToken, User, UserDevice, UserProfile
from app.modules.identity.models_security import AuthChallenge, UserMfaFactor, UserPasskey
from app.modules.marketplace.models import CoachCredential, CoachProfile
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry
from app.modules.platform.models import AccountDeletionJob, DataExportJob
from app.modules.social.models import Post, PostMedia, Story
from app.modules.verification.models import ActivityEvidence, CaptureSession

PHASE9_TABLES = {"user_mfa_factors", "user_passkeys", "auth_challenges"}
PHASE9_ADDED_COLS: dict[str, set[str]] = {
    "users": {"auth_provider", "external_subject_id", "failed_login_attempts", "locked_until", "last_login_at"},
    "refresh_tokens": {"session_label", "platform", "ip_prefix", "user_agent_hash", "last_used_at"},
    "user_devices": {"device_fingerprint_hash", "biometric_app_lock_enabled", "is_revoked", "revoked_at"},
    "data_export_jobs": {"export_format", "file_storage_key", "download_expires_at", "completed_at", "error_message"},
    "account_deletion_jobs": {"scheduled_purge_at", "cancelled_at", "purged_at", "storage_objects_deleted", "derived_records_purged", "step_up_verified"},
}


class _FakeS3Client:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], bytes] = {}

    def put_object(self, *, Bucket: str, Key: str, Body: bytes) -> dict[str, str]:
        self.objects[(Bucket, Key)] = Body
        return {"ETag": "ok"}

    def get_object(self, *, Bucket: str, Key: str) -> dict[str, io.BytesIO]:
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def delete_object(self, *, Bucket: str, Key: str) -> dict[str, str]:
        self.objects.pop((Bucket, Key), None)
        return {"Deleted": Key}

    def list_objects_v2(self, *, Bucket: str, Prefix: str = "") -> dict[str, list[dict[str, str]]]:
        return {"Contents": [{"Key": k} for b, k in sorted(self.objects) if b == Bucket and k.startswith(Prefix)]}


def _register(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!", "display_name": name, "date_of_birth": "1994-06-15", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True})
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_phase9_settings_defaults_production_guards_and_flags(test_db_session, monkeypatch):
    dev = Settings()
    assert dev.auth_provider == "local" and dev.deletion_grace_days == 7 and dev.lockout_minutes == 15
    assert dev.max_failed_logins == 5 and dev.allow_ws_query_token is True and dev.require_admin_2fa is False
    for bad in ({"auth_provider": "unknown_idp"}, {"deletion_grace_days": -1}, {"lockout_minutes": 0}, {"max_failed_logins": 0}, {"export_download_ttl_hours": 0}):
        with pytest.raises(ValidationError):
            Settings(**bad)

    prod = dict(environment="production", secret_key="prod-secret-key-at-least-32-characters-long", razorpay_webhook_secret="rzp_live_123", revenuecat_webhook_auth="rc_live_123", cors_origins=["https://app.vital.in"], food_provider="usda_curated", billing_provider="razorpay", razorpay_key_id="rzp_id", razorpay_key_secret="rzp_sec", database_url="postgresql+psycopg://u:p@db.example.com:5432/vital")
    assert Settings(**prod).auth_provider == "local"
    with pytest.raises(ValidationError, match="auth_jwks_url"):
        Settings(**prod, auth_provider="clerk")
    with pytest.raises(ValidationError, match="auth_issuer"):
        Settings(**prod, auth_provider="clerk", auth_jwks_url="https://clerk.vital.in/.well-known/jwks.json")
    assert Settings(**prod, auth_provider="clerk", auth_jwks_url="https://clerk.vital.in/.well-known/jwks.json", auth_issuer="https://clerk.vital.in").auth_provider == "clerk"

    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    for key in ("passkey_auth", "totp_2fa", "otp_magic_link", "security_rate_limits", "async_dpdp_jobs", "biometric_app_lock"):
        assert key in flags and is_enabled(db, key) is True
    assert is_enabled(db, "oauth_social_login") is False and is_enabled(db, "apple_signin_enabled") is False
    monkeypatch.setenv("VITAL_FEATURE_FLAG_OAUTH_SOCIAL_LOGIN", "true")
    assert is_enabled(db, "oauth_social_login") is True


def test_phase9_encryption_jwt_observability_and_storage_hooks(tmp_path: Path):
    seed = pyotp.random_base32()
    cipher = enc.encrypt_secret(seed)
    assert cipher != seed and enc.decrypt_secret(cipher) == seed
    with pytest.raises(enc.FieldDecryptionError):
        enc.decrypt_secret(cipher, key_material="different-master-key-material-here")

    codes = enc.generate_backup_codes(4)
    digests = [enc.hash_backup_code(c) for c in codes]
    assert len(codes) == 4 and enc.verify_backup_code(codes[0].lower().replace("-", " "), digests[0]) is True
    assert enc.verify_backup_code("ZZZZ-ZZZZ", digests[0]) is False
    assert enc.mask_email("ananya@vital.in") == "a***a@vital.in"
    assert enc.mask_ip_prefix("203.0.113.42") == "203.0.113.0/24" and enc.mask_ip_prefix("2001:db8:85a3::1") == "2001:db8:85a3::/48"

    claims = sec.decode_access_token(sec.create_access_token("u-1", role="admin"))
    assert claims["sub"] == "u-1" and claims["jti"] and claims["iss"] == "vital-api" and claims["aud"] == "vital-app"
    mfa_tok = sec.create_mfa_challenge_token("u-1")
    step_tok = sec.create_step_up_token("u-1", purpose="dpdp_delete")
    assert sec.decode_mfa_challenge_token(mfa_tok)["type"] == "mfa_challenge"
    assert sec.decode_step_up_token(step_tok, expected_purpose="dpdp_delete")["purpose"] == "dpdp_delete"
    for bad_tok in (mfa_tok, step_tok):
        with pytest.raises(jwt.PyJWTError):
            sec.decode_access_token(bad_tok)
    with pytest.raises(jwt.PyJWTError):
        sec.decode_step_up_token(step_tok, expected_purpose="other")

    scrubbed = scrub_sentry_event({"extra": {"totp_secret": "S", "backup_codes": ["A"], "credential_id": "C", "public_key": "P", "challenge": "X", "step_up_token": "ST", "mfa_challenge_token": "MT", "pan_number": "ABCDE1234F", "private_key": "PK"}})
    assert all(v == "[REDACTED]" for v in scrubbed["extra"].values())

    svc = ObjectStorageService(base_dir=str(tmp_path / "store"))
    svc.put_bytes(bucket="vital-evidence-private", key="exports/u1/j1.json", data=b"{}")
    assert svc.list_keys("vital-evidence-private", "exports/u1/") == ["exports/u1/j1.json"]
    assert svc.delete_object(bucket="vital-evidence-private", key="exports/u1/j1.json") is True
    assert svc.delete_object(bucket="vital-evidence-private", key="exports/u1/j1.json") is False
    svc.register_s3_client(_FakeS3Client())
    svc.put_bytes(bucket="vital-social-public", key="posts/u1/c.mp4", data=b"mp4")
    assert svc.list_keys("vital-social-public", "posts/u1/") == ["posts/u1/c.mp4"]
    assert svc.read_bytes(bucket="vital-social-public", key="posts/u1/c.mp4") == b"mp4"
    assert svc.delete_object(bucket="vital-social-public", key="posts/u1/c.mp4") is True
    assert svc.delete_object(bucket="vital-social-public", key="posts/u1/c.mp4") is False


def test_phase9_alembic_roundtrip_and_compare_metadata(tmp_path: Path, monkeypatch):
    db_file, backend_dir = tmp_path / "phase9_roundtrip.db", Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")
    try:
        command.upgrade(cfg, "b7d3e9a1c405")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.begin() as conn:
            conn.execute(text("INSERT INTO users (id, email, password_hash, role, is_active, is_adult_verified, onboarding_stage, onboarding_completed, created_at, updated_at) VALUES ('u-p9', 'p9@vital.in', 'h', 'user', 1, 1, 0, 0, '2026-12-29T00:00:00Z', '2026-12-29T00:00:00Z')"))
            conn.execute(text("INSERT INTO data_export_jobs (id, user_id, status, export_payload, requested_at) VALUES ('ej-p9', 'u-p9', 'completed', '{}', '2026-12-29T00:00:00Z')"))
        eng.dispose()
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert PHASE9_TABLES.issubset(set(insp.get_table_names()))
        assert all(cols.issubset({c["name"] for c in insp.get_columns(tbl)}) for tbl, cols in PHASE9_ADDED_COLS.items())
        assert "uq_user_mfa_factor" in {u["name"] for u in insp.get_unique_constraints("user_mfa_factors")}
        with eng.connect() as conn:
            assert conn.execute(text("SELECT auth_provider, failed_login_attempts FROM users WHERE id='u-p9'")).fetchone() == ("local", 0)
            assert conn.execute(text("SELECT export_format FROM data_export_jobs WHERE id='ej-p9'")).fetchone() == ("json_csv",)
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
        command.downgrade(cfg, "b7d3e9a1c405")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (PHASE9_TABLES & set(insp.get_table_names()))
        assert all(not (cols & {c["name"] for c in insp.get_columns(tbl)}) for tbl, cols in PHASE9_ADDED_COLS.items())
        eng.dispose()
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        with eng.connect() as conn:
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_dpdp_export_bundle_and_complete_storage_derived_erasure_closure(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "p9_u1@vital.in", "Asha")
    u2_id, _ = _register(client, "p9_u2@vital.in", "Vikram")
    keys = {
        "ev": (storage.evidence_bucket, f"ev/{u1_id}/gym.jpg"), "cred": (storage.evidence_bucket, f"coaches/{u1_id}/cert.pdf"),
        "vid": (storage.social_bucket, f"posts/{u1_id}/clip.mp4"), "thumb": (storage.social_bucket, f"posts/{u1_id}/thumb.jpg"),
        "vtt": (storage.social_bucket, f"posts/{u1_id}/cap.vtt"), "story": (storage.social_bucket, f"stories/{u1_id}/s.jpg"),
        "avatar": (storage.social_bucket, f"avatars/{u1_id}/me.png"),
    }
    for bucket, key in keys.values():
        storage.put_bytes(bucket=bucket, key=key, data=b"blob")

    with SessionLocal() as db:
        now = datetime.now(UTC)
        db.query(UserProfile).filter(UserProfile.user_id == u1_id).one().avatar_url = f"/media/{storage.social_bucket}/{keys['avatar'][1]}?expires=9999999999&sig=x"
        sess = CaptureSession(user_id=u1_id, activity_type="gym", nonce="n-p9", expires_at=now + timedelta(minutes=15))
        coach = CoachProfile(user_id=u1_id, slug="asha-c", display_name="Asha", legal_name="Asha Pvt")
        post = Post(user_id=u1_id, post_type="clip", caption="Lift")
        db.add_all([sess, coach, post])
        db.flush()
        db.add_all([
            ActivityEvidence(user_id=u1_id, session_id=sess.id, activity_type="gym", storage_bucket=keys["ev"][0], storage_key=keys["ev"][1], sha256_hash="h", phash_hex="p"),
            CoachCredential(coach_id=coach.id, user_id=u1_id, credential_type="cpt", title="CPT", issuer="ACE", document_storage_key=keys["cred"][1]),
            PostMedia(post_id=post.id, media_type="video", storage_bucket=keys["vid"][0], storage_key=keys["vid"][1], thumbnail_key=keys["thumb"][1], caption_vtt_key=keys["vtt"][1]),
            Story(user_id=u1_id, title="Run", card_payload={"media_key": keys["story"][1]}, expires_at=now + timedelta(hours=12)),
            UserMfaFactor(user_id=u1_id, factor_type="totp", secret_encrypted=enc.encrypt_secret(pyotp.random_base32()), backup_codes_hash_json=[enc.hash_backup_code("ABCD-EFGH")], verified_at=now),
            UserPasskey(user_id=u1_id, credential_id="cred-u1", public_key_b64="cGtleQ==", sign_count=1, device_label="Pixel"),
            AuthChallenge(user_id=None, challenge_type="magic_link", challenge_hash=sec.hash_token("c1"), target_identifier="p9_u1@vital.in", expires_at=now + timedelta(minutes=10)),
            UserDevice(user_id=u1_id, platform="android", biometric_app_lock_enabled=True),
            UserMfaFactor(user_id=u2_id, factor_type="totp", secret_encrypted=enc.encrypt_secret(pyotp.random_base32())),
            UserPasskey(user_id=u2_id, credential_id="cred-u2", public_key_b64="cGtleTI="),
            LeaderboardSnapshot(category="weekly_league", period_key="2026-W52", rankings=[{"user_id": u1_id, "rank": 1}, {"user_id": u2_id, "rank": 2}]),
            LeaderboardSnapshot(category="solo", period_key="2026-W52", rankings=[{"user_id": u1_id, "rank": 1}]),
            Invoice(invoice_number="INV-P9-1", invoice_kind="membership", user_id=u1_id, recipient_name="Asha", subtotal_paise=8400, tax_paise=1500, total_paise=9900),
            LedgerEntry(journal_id="jp9", account_code="cash", direction="debit", amount_paise=9900, user_id=u1_id, reference_type="sub", reference_id="s1", idempotency_key="le-p9"),
        ])
        db.commit()

    ej = client.post("/api/v1/privacy/export", headers=h1).json()
    assert ej["export_format"] == "json_csv" and ej["file_storage_key"].endswith(f"/{ej['export_job_id']}.json")
    assert storage.read_bytes(bucket=storage.evidence_bucket, key=ej["file_storage_key"]) is not None
    assert client.get(ej["download_url"]).status_code == 200
    assert ej["data"]["mfa_factors"][0]["factor_type"] == "totp" and "secret_encrypted" not in ej["data"]["mfa_factors"][0]

    erase = client.delete("/api/v1/privacy/account?reason=p9_u1@vital.in%20moving", headers=h1)
    assert erase.status_code == 200, erase.text
    eb = erase.json()
    assert eb["storage_objects_deleted"] >= 9 and eb["derived_records_purged"] >= 3
    for bucket, key in [*keys.values(), (storage.evidence_bucket, ej["file_storage_key"])]:
        assert storage.read_bytes(bucket=bucket, key=key) is None

    with SessionLocal() as db:
        for m in (UserMfaFactor, UserPasskey, AuthChallenge, UserDevice, RefreshToken, DataExportJob):
            assert db.query(m).filter(m.user_id == u1_id).count() == 0
        assert db.get(User, u1_id).deleted_at is not None and db.get(User, u1_id).external_subject_id is None
        assert db.query(AuthChallenge).filter(AuthChallenge.target_identifier == "p9_u1@vital.in").count() == 0
        assert db.query(UserMfaFactor).filter(UserMfaFactor.user_id == u2_id).count() == 1
        assert db.query(UserPasskey).filter(UserPasskey.user_id == u2_id).count() == 1
        snaps = db.query(LeaderboardSnapshot).all()
        assert len(snaps) == 1 and snaps[0].rankings == [{"user_id": u2_id, "rank": 2}]
        audits = db.query(AuditLog).filter(AuditLog.actor_user_id == u1_id).all()
        assert audits and all("p9_u1@vital.in" not in str(a.details) and a.details.get("summary") == "USER_ERASED" for a in audits)
        inv, le = db.query(Invoice).filter(Invoice.invoice_number == "INV-P9-1").one(), db.query(LedgerEntry).filter(LedgerEntry.idempotency_key == "le-p9").one()
        assert inv.user_id is None and inv.recipient_name == "deleted_user" and inv.total_paise == 9900
        assert le.user_id is None and le.amount_paise == 9900 and db.get(AccountDeletionJob, eb["deletion_job_id"]).storage_objects_deleted == eb["storage_objects_deleted"]
