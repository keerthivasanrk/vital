"""Phase 0 Track 1 tests: config hardening, RFC 7807 errors, storage, timezone, flags, Sentry, idempotency, and WS auth."""

from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.websockets import WebSocketDisconnect

from app.core.config import Settings, get_settings
from app.core.database import ensure_utc, format_utc_iso, validate_iana_timezone
from app.core.errors import RequestIDMiddleware, VitalAppError, register_exception_handlers
from app.core.feature_flags import is_enabled, list_flags, set_flag
from app.core.observability import init_sentry, scrub_sentry_event
from app.core.outbox import AuditLog, execute_idempotent
from app.core.storage import ObjectStorageService, guess_media_type, storage


def test_production_config_rejects_insecure_defaults(monkeypatch):
    with pytest.raises(ValidationError) as exc_info:
        Settings(environment="production")
    msg = str(exc_info.value)
    assert "secret_key" in msg
    assert "razorpay_webhook_secret" in msg
    assert "revenuecat_webhook_auth" in msg
    assert "food_provider" in msg
    assert "database_url" in msg

    with pytest.raises(ValidationError) as wildcard_exc:
        Settings(
            environment="production",
            secret_key="prod-secret-key-at-least-32-characters-long",
            razorpay_webhook_secret="rzp_live_secret_123",
            revenuecat_webhook_auth="rc_live_secret_123",
            cors_origins=["*"],
            food_provider="usda_curated",
            database_url="postgresql+psycopg://user:pass@db.example.com:5432/vital",
        )
    assert "cors_origins" in str(wildcard_exc.value)

    valid_prod = Settings(
        environment="production",
        secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_secret_123",
        revenuecat_webhook_auth="rc_live_secret_123",
        cors_origins=["https://app.vital.in"],
        food_provider="usda_curated",
        database_url="postgresql+psycopg://user:pass@db.example.com:5432/vital",
    )
    assert valid_prod.run_create_all_on_startup is False

    monkeypatch.setenv("VITAL_CORS_ORIGINS", "https://a.vital.in, https://b.vital.in")
    csv_settings = Settings()
    assert csv_settings.cors_origins == ["https://a.vital.in", "https://b.vital.in"]


def test_utc_helpers_and_iana_timezone_validation():
    naive = datetime(2026, 6, 1, 10, 30, 0)
    normalized = ensure_utc(naive)
    assert normalized is not None
    assert normalized.tzinfo == UTC
    assert format_utc_iso(naive) == "2026-06-01T10:30:00Z"

    ist = timezone(timedelta(hours=5, minutes=30))
    aware_ist = datetime(2026, 6, 1, 5, 30, 0, tzinfo=ist)
    assert format_utc_iso(aware_ist) == "2026-06-01T00:00:00Z"
    assert ensure_utc(None) is None
    assert format_utc_iso(None) is None

    assert validate_iana_timezone("Asia/Kolkata") == "Asia/Kolkata"
    assert validate_iana_timezone(" America/New_York ") == "America/New_York"
    with pytest.raises(ValueError, match="Unknown IANA timezone"):
        validate_iana_timezone("Mars/Olympus_Mons")
    with pytest.raises(ValueError):
        validate_iana_timezone("   ")


def test_storage_path_traversal_blocked_and_media_type(client, tmp_path: Path):
    svc = ObjectStorageService(base_dir=str(tmp_path / "store"))
    for bad_key in ("../outside.txt", "users/../../etc/passwd", "a/b\\..\\..\\secret.jpg"):
        with pytest.raises(VitalAppError) as exc:
            svc.put_bytes(bucket="vital-evidence-private", key=bad_key, data=b"x")
        assert exc.value.status_code == 400

    with pytest.raises(VitalAppError):
        svc.read_bytes(bucket="../escape", key="file.jpg")

    assert guess_media_type("users/1/sample.jpg") == "image/jpeg"
    assert guess_media_type("users/1/sample.png") == "image/png"
    assert guess_media_type("users/1/blob.unknownext") == "application/octet-stream"

    # /media/{bucket}/{key} respects guessed content-type
    storage.put_bytes(bucket=storage.evidence_bucket, key="users/test/pic.png", data=b"\x89PNG\r\n")
    signed_url = storage.create_signed_url(bucket=storage.evidence_bucket, key="users/test/pic.png")
    res = client.get(signed_url)
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("image/png")


def test_rfc7807_problem_json_and_request_id_middleware(client):
    not_found = client.get("/api/v1/does-not-exist", headers={"X-Request-Id": "req-test-123"})
    assert not_found.status_code == 404
    assert not_found.headers["content-type"].startswith("application/problem+json")
    assert not_found.headers["x-request-id"] == "req-test-123"
    body = not_found.json()
    assert body["status"] == 404
    assert body["request_id"] == "req-test-123"
    assert body["instance"] == "/api/v1/does-not-exist"
    assert "detail" in body

    validation_err = client.post("/api/v1/auth/register", json={"email": "only@example.com"})
    assert validation_err.status_code == 422
    assert validation_err.headers["content-type"].startswith("application/problem+json")
    vbody = validation_err.json()
    assert vbody["type"].endswith("/validation_error")
    assert isinstance(vbody.get("errors"), list)
    assert len(vbody["errors"]) >= 1

    # Isolated app verifying VitalAppError and sanitized 500 problem JSON
    mini = FastAPI()
    register_exception_handlers(mini)
    mini.add_middleware(RequestIDMiddleware)

    @mini.get("/domain-err")
    def raise_domain() -> None:
        raise VitalAppError(
            status_code=409,
            error_code="duplicate_action",
            title="Duplicate Action",
            detail="Already applied",
        )

    class _SimulatedCrashError(Exception):
        pass

    @mini.get("/boom")
    def raise_boom() -> None:
        raise _SimulatedCrashError("secret-db-password-leak")

    with TestClient(mini, raise_server_exceptions=False) as mini_client:
        d_res = mini_client.get("/domain-err")
        assert d_res.status_code == 409
        assert d_res.json()["type"].endswith("/duplicate_action")
        assert d_res.headers["x-request-id"] == d_res.json()["request_id"]

        b_res = mini_client.get("/boom")
        assert b_res.status_code == 500
        assert b_res.headers["content-type"].startswith("application/problem+json")
        assert "secret-db-password-leak" not in b_res.text


def test_feature_flags_seed_env_override_and_audit(test_db_session, monkeypatch):
    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    assert set(flags.keys()) >= {
        "photo_food_estimation",
        "demo_food_provider",
        "vita_voice",
        "self_serve_plan_activation",
    }
    assert is_enabled(db, "photo_food_estimation") is True
    assert is_enabled(db, "self_serve_plan_activation") is False

    monkeypatch.setenv("VITAL_FEATURE_FLAG_SELF_SERVE_PLAN_ACTIVATION", "true")
    assert is_enabled(db, "self_serve_plan_activation") is True
    monkeypatch.delenv("VITAL_FEATURE_FLAG_SELF_SERVE_PLAN_ACTIVATION")

    updated = set_flag(db, "vita_voice", False, actor_id="admin-1")
    assert updated.enabled is False
    assert is_enabled(db, "vita_voice") is False
    audit = db.query(AuditLog).filter(AuditLog.target_id == "vita_voice").first()
    assert audit is not None
    assert audit.action == "FEATURE_FLAG_UPDATED"


def test_observability_sentry_disabled_and_pii_scrubber():
    assert init_sentry(Settings(sentry_dsn=None)) is False

    raw_event = {
        "request": {
            "headers": {
                "Authorization": "Bearer secret.jwt.token",
                "X-Razorpay-Signature": "sig-secret",
                "User-Agent": "vital-app",
            },
            "data": {
                "weight_kg": 74.5,
                "meals": [{"name": "Dal", "calories": 320}],
                "image_base64": "ZmFrZS1pbWFnZQ==",
                "email": "user@vital.in",
                "phone": "+919876543210",
            },
        },
        "user": {"id": "user-123", "email": "user@vital.in", "phone": "+919876543210"},
        "extra": {"note": "Contact user@vital.in or +919876543210", "bmi": 24.2},
    }
    scrubbed = scrub_sentry_event(raw_event)
    assert scrubbed["request"]["headers"]["Authorization"] == "[REDACTED]"
    assert scrubbed["request"]["headers"]["X-Razorpay-Signature"] == "[REDACTED]"
    assert scrubbed["request"]["data"]["weight_kg"] == "[REDACTED]"
    assert scrubbed["request"]["data"]["meals"] == "[REDACTED]"
    assert scrubbed["request"]["data"]["image_base64"] == "[REDACTED]"
    assert scrubbed["user"]["id"] == "user-123"
    assert scrubbed["user"]["email"] == "[REDACTED]"
    assert scrubbed["extra"]["bmi"] == "[REDACTED]"
    assert "user@vital.in" not in scrubbed["extra"]["note"]
    assert "+919876543210" not in scrubbed["extra"]["note"]


def test_execute_idempotent_replay_and_mismatch_conflict(test_db_session):
    db, _ = test_db_session
    calls = 0

    def action() -> dict[str, int]:
        nonlocal calls
        calls += 1
        return {"created": calls, "xp": 50}

    first = execute_idempotent(
        db,
        user_id="user-1",
        scope="xp:award",
        idempotency_key="key-123",
        payload={"amount": 50},
        fn=action,
    )
    replay = execute_idempotent(
        db,
        user_id="user-1",
        scope="xp:award",
        idempotency_key="key-123",
        payload={"amount": 50},
        fn=action,
    )
    assert first == {"created": 1, "xp": 50}
    assert replay == {"created": 1, "xp": 50}
    assert calls == 1

    with pytest.raises(VitalAppError) as conflict:
        execute_idempotent(
            db,
            user_id="user-1",
            scope="xp:award",
            idempotency_key="key-123",
            payload={"amount": 999},
            fn=action,
        )
    assert conflict.value.status_code == 409


def test_websocket_live_requires_valid_jwt_and_cors_restricted(client):
    with (
        pytest.raises(WebSocketDisconnect) as missing_exc,
        client.websocket_connect("/ws/live"),
    ):
        pass
    assert missing_exc.value.code == 1008

    with (
        pytest.raises(WebSocketDisconnect) as bad_exc,
        client.websocket_connect("/ws/live?token=invalid.jwt.token"),
    ):
        pass
    assert bad_exc.value.code == 1008

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "wsuser@vital.in",
            "password": "StrongPassword123!",
            "display_name": "WS User",
            "date_of_birth": "1995-01-10",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    access_token = reg.json()["access_token"]
    user_id = reg.json()["user_id"]

    with client.websocket_connect(f"/ws/live?token={access_token}") as ws:
        ws.send_text("ping")
        ack = ws.receive_json()
        assert ack == {"type": "ack", "user_id": user_id, "echo": "ping"}

    disallowed = client.get("/healthz", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in disallowed.headers

    allowed = client.get("/healthz", headers={"Origin": "http://localhost:3001"})
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3001"
    assert allowed.headers.get("access-control-allow-credentials") == "true"
    assert get_settings().run_create_all_on_startup is False
