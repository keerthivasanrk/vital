"""Phase 9 Stage B1 tests: security headers, rate limiting, lockout, TOTP 2FA, passkeys, sessions, OTP, IdP."""

import hashlib
import json
import os
import time
from datetime import UTC, datetime, timedelta

import cbor2
import jwt
import pyotp
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi import FastAPI
from fastapi.testclient import TestClient
from webauthn.helpers import bytes_to_base64url

from app.core.auth_provider import APPLE_ISSUER, verify_external_id_token
from app.core.config import get_settings
from app.core.feature_flags import set_flag
from app.core.rate_limit import SlidingWindowRateLimiter, reset_rate_limiter
from app.core.security import decode_access_token, decode_step_up_token
from app.core.security_headers import SecurityHeadersMiddleware
from app.main import app
from app.modules.identity.auth_routes_v2 import get_external_key_resolver
from app.modules.identity.models import User, UserDevice


class _FakeRedisPipeline:
    def __init__(self, store: dict[str, list[tuple[str, float]]]) -> None:
        self.store, self.ops = store, []
    def zremrangebyscore(self, name: str, _min: float | str, max_val: float | str) -> None:
        self.ops.append(("rem", name, float(max_val)))
    def zcard(self, name: str) -> None:
        self.ops.append(("card", name))
    def zrange(self, name: str, start: int, end: int, *, withscores: bool = False) -> None:
        self.ops.append(("range", name, start, end, withscores))
    def zadd(self, name: str, mapping: dict[str, float]) -> None:
        self.ops.append(("add", name, mapping))
    def expire(self, name: str, _time: int) -> None:
        self.ops.append(("exp", name))
    def execute(self) -> list[int | list[tuple[str, float]]]:
        out: list[int | list[tuple[str, float]]] = []
        for op in self.ops:
            if op[0] == "rem":
                self.store[op[1]] = [(m, s) for m, s in self.store.get(op[1], []) if s > op[2]]
                out.append(0)
            elif op[0] == "card":
                out.append(len(self.store.get(op[1], [])))
            elif op[0] == "range":
                out.append(sorted(self.store.get(op[1], []), key=lambda x: x[1])[op[2] : op[3] + 1])
            elif op[0] == "add":
                self.store.setdefault(op[1], []).extend(op[2].items())
                out.append(1)
            else:
                out.append(1)
        return out


class _FakeRedisClient:
    def __init__(self) -> None:
        self.store: dict[str, list[tuple[str, float]]] = {}
    def pipeline(self) -> _FakeRedisPipeline:
        return _FakeRedisPipeline(self.store)


def _register(client: TestClient, email: str, name: str = "Asha") -> tuple[str, dict[str, str], dict[str, str]]:
    res = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!", "display_name": name, "date_of_birth": "1994-06-15", "country": "IN", "dpdp_health_consent": True})
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}, body


def test_security_headers_and_prod_hsts(client: TestClient, monkeypatch) -> None:
    h_res = client.get("/healthz")
    assert h_res.headers["x-content-type-options"] == "nosniff" and h_res.headers["x-frame-options"] == "DENY"
    assert h_res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert h_res.headers["permissions-policy"] == "camera=(self), microphone=(self), geolocation=(self)"
    assert "no-store" not in h_res.headers.get("cache-control", "") and "strict-transport-security" not in h_res.headers

    _, hdrs, _ = _register(client, "hdr_u@vital.in")
    assert client.post("/api/v1/users/me/2fa/totp/setup", headers=hdrs).headers["cache-control"] == "no-store"
    assert client.get("/api/v1/privacy/consents", headers=hdrs).headers["cache-control"] == "no-store"

    mini = FastAPI()
    mini.add_middleware(SecurityHeadersMiddleware)
    mini.get("/api/v1/auth/ping")(lambda: {"ok": True})
    for k, v in {
        "VITAL_ENVIRONMENT": "production", "VITAL_SECRET_KEY": "prod-secret-key-at-least-32-characters-long",
        "VITAL_RAZORPAY_WEBHOOK_SECRET": "rzp_live_1", "VITAL_REVENUECAT_WEBHOOK_AUTH": "rc_live_1",
        "VITAL_CORS_ORIGINS": '["https://app.vital.in"]', "VITAL_FOOD_PROVIDER": "usda_curated",
        "VITAL_BILLING_PROVIDER": "razorpay", "VITAL_RAZORPAY_KEY_ID": "rzp_id", "VITAL_RAZORPAY_KEY_SECRET": "rzp_sec",
        "VITAL_DATABASE_URL": "postgresql+psycopg://u:p@db.example.com:5432/vital",
    }.items():
        monkeypatch.setenv(k, v)
    get_settings.cache_clear()
    try:
        with TestClient(mini) as mc:
            r = mc.get("/api/v1/auth/ping")
            assert r.headers["strict-transport-security"] == "max-age=31536000; includeSubDomains" and r.headers["cache-control"] == "no-store"
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_rate_limit_sliding_window_http_429_and_login_lockout(client: TestClient, test_db_session, monkeypatch) -> None:
    _, SessionLocal = test_db_session
    now_t = [1000.0]
    redis_lim = SlidingWindowRateLimiter(clock=lambda: now_t[0], redis_client=_FakeRedisClient())
    assert redis_lim.check("k", limit=2).backend == "redis" and redis_lim.check("k", limit=2).allowed is True
    blocked = redis_lim.check("k", limit=2)
    assert blocked.allowed is False and blocked.retry_after_seconds == 60
    now_t[0] += 61.0
    assert redis_lim.check("k", limit=2).allowed is True

    reset_rate_limiter()
    uid, _, _ = _register(client, "lock_u@vital.in")
    for _ in range(4):
        assert client.post("/api/v1/auth/login", json={"email": "lock_u@vital.in", "password": "WrongPassword!"}).status_code == 401
    locked = client.post("/api/v1/auth/login", json={"email": "lock_u@vital.in", "password": "WrongPassword!"})
    assert locked.status_code == 423 and locked.json()["type"].endswith("/account_temporarily_locked")
    assert client.post("/api/v1/auth/login", json={"email": "lock_u@vital.in", "password": "StrongPassword123!"}).status_code == 423

    with SessionLocal() as db:
        db.get(User, uid).locked_until = datetime.now(UTC) - timedelta(minutes=1)
        db.commit()
    assert "access_token" in client.post("/api/v1/auth/login", json={"email": "lock_u@vital.in", "password": "StrongPassword123!"}).json()

    reset_rate_limiter()
    monkeypatch.setenv("VITAL_RATE_LIMIT_AUTH_PER_MINUTE", "3")
    get_settings.cache_clear()
    try:
        for _ in range(3):
            assert client.post("/api/v1/auth/otp/request", json={"channel": "email", "identifier": "lock_u@vital.in"}).status_code == 200
        rl = client.post("/api/v1/auth/otp/request", json={"channel": "email", "identifier": "lock_u@vital.in"})
        assert rl.status_code == 429 and int(rl.headers["retry-after"]) >= 1 and rl.json()["type"].endswith("/rate_limit_exceeded")
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
        reset_rate_limiter()


def test_totp_2fa_backup_codes_replay_guard_step_up_and_disable(client: TestClient) -> None:
    reset_rate_limiter()
    _, hdrs, _ = _register(client, "mfa_u@vital.in")
    setup = client.post("/api/v1/users/me/2fa/totp/setup", headers=hdrs).json()
    secret = setup["secret"]
    assert setup["issuer"] == "VITAL" and setup["otpauth_uri"].startswith("otpauth://totp/")

    totp = pyotp.TOTP(secret)
    confirm = client.post("/api/v1/users/me/2fa/totp/confirm", headers=hdrs, json={"code": totp.at(time.time() - 30)})
    assert confirm.status_code == 200 and confirm.json()["enabled"] is True and len(confirm.json()["backup_codes"]) == 8
    backup_codes = confirm.json()["backup_codes"]
    assert client.post("/api/v1/users/me/2fa/totp/setup", headers=hdrs).status_code == 409

    step1 = client.post("/api/v1/auth/login", json={"email": "mfa_u@vital.in", "password": "StrongPassword123!"})
    assert step1.status_code == 200 and step1.json()["mfa_required"] is True and "access_token" not in step1.json()
    ctok = step1.json()["mfa_challenge_token"]

    cur_code = totp.now()
    assert "access_token" in client.post("/api/v1/auth/login/mfa", json={"mfa_challenge_token": ctok, "code": cur_code}).json()
    assert client.post("/api/v1/auth/login/mfa", json={"mfa_challenge_token": ctok, "code": cur_code}).status_code == 401
    assert client.post("/api/v1/auth/login/mfa", json={"mfa_challenge_token": ctok, "code": backup_codes[0]}).status_code == 200
    assert client.post("/api/v1/auth/login/mfa", json={"mfa_challenge_token": ctok, "code": backup_codes[0]}).status_code == 401

    regen = client.post("/api/v1/users/me/2fa/backup-codes/regenerate", headers=hdrs, json={"code": totp.at(time.time() + 30)})
    assert regen.status_code == 200 and len(regen.json()["backup_codes"]) == 8
    assert client.post("/api/v1/auth/login/mfa", json={"mfa_challenge_token": ctok, "code": backup_codes[1]}).status_code == 401

    step = client.post("/api/v1/auth/step-up", headers=hdrs, json={"password": "StrongPassword123!", "purpose": "dpdp_delete"})
    assert step.status_code == 200 and decode_step_up_token(step.json()["step_up_token"], expected_purpose="dpdp_delete")["amr"] == "password"
    assert client.post("/api/v1/users/me/2fa/totp/disable", headers=hdrs, json={}).status_code == 400
    assert client.post("/api/v1/users/me/2fa/totp/disable", headers=hdrs, json={"password": "StrongPassword123!"}).json()["disabled"] is True
    assert "access_token" in client.post("/api/v1/auth/login", json={"email": "mfa_u@vital.in", "password": "StrongPassword123!"}).json()


def test_webauthn_passkeys_registration_auth_replay_and_revocation(client: TestClient) -> None:
    reset_rate_limiter()
    _, hdrs, _ = _register(client, "pk_u@vital.in")
    priv, cred_id = ec.generate_private_key(ec.SECP256R1()), os.urandom(32)
    nums = priv.public_key().public_numbers()
    cose = cbor2.dumps({1: 2, 3: -7, -1: 1, -2: nums.x.to_bytes(32, "big"), -3: nums.y.to_bytes(32, "big")})
    rp_hash = hashlib.sha256(b"localhost").digest()

    ro = client.post("/api/v1/auth/passkeys/register/options", headers=hdrs, json={"device_label": "Pixel 9"}).json()
    att = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": rp_hash + bytes([0x41]) + (1).to_bytes(4, "big") + (b"\x00" * 16) + len(cred_id).to_bytes(2, "big") + cred_id + cose})
    rcd = json.dumps({"type": "webauthn.create", "challenge": ro["options"]["challenge"], "origin": "http://localhost:3001"}).encode()
    rcred = {"id": bytes_to_base64url(cred_id), "rawId": bytes_to_base64url(cred_id), "type": "public-key", "response": {"clientDataJSON": bytes_to_base64url(rcd), "attestationObject": bytes_to_base64url(att), "transports": ["internal"]}}
    reg_res = client.post("/api/v1/auth/passkeys/register/verify", headers=hdrs, json={"challenge_id": ro["challenge_id"], "credential": rcred, "device_label": "Pixel 9"})
    assert reg_res.status_code == 200 and reg_res.json()["sign_count"] == 1
    pk_id = reg_res.json()["id"]

    def _assert_login(sign_count: int) -> int:
        lo = client.post("/api/v1/auth/passkeys/login/options", json={"email": "pk_u@vital.in"}).json()
        acd = json.dumps({"type": "webauthn.get", "challenge": lo["options"]["challenge"], "origin": "http://localhost:3001"}).encode()
        adata = rp_hash + bytes([0x05]) + sign_count.to_bytes(4, "big")
        sig = priv.sign(adata + hashlib.sha256(acd).digest(), ec.ECDSA(hashes.SHA256()))
        cred = {"id": bytes_to_base64url(cred_id), "rawId": bytes_to_base64url(cred_id), "type": "public-key", "response": {"clientDataJSON": bytes_to_base64url(acd), "authenticatorData": bytes_to_base64url(adata), "signature": bytes_to_base64url(sig)}}
        return client.post("/api/v1/auth/passkeys/login/verify", json={"challenge_id": lo["challenge_id"], "credential": cred}).status_code

    assert _assert_login(2) == 200 and _assert_login(2) == 401
    assert len(client.get("/api/v1/users/me/passkeys", headers=hdrs).json()) == 1
    assert client.delete(f"/api/v1/users/me/passkeys/{pk_id}", headers=hdrs).status_code == 200
    assert client.get("/api/v1/users/me/passkeys", headers=hdrs).json() == []


def test_sessions_device_revocation_otp_and_external_provider_jwks(client: TestClient, test_db_session) -> None:
    reset_rate_limiter()
    _, SessionLocal = test_db_session
    uid, _, tok1 = _register(client, "sess_u@vital.in")
    tok2 = client.post("/api/v1/auth/login", json={"email": "sess_u@vital.in", "password": "StrongPassword123!", "session_label": "Pixel App", "platform": "android"}).json()
    h2 = {"Authorization": f"Bearer {tok2['access_token']}"}
    sid1, sid2 = decode_access_token(tok1["access_token"])["sid"], decode_access_token(tok2["access_token"])["sid"]
    sessions = {s["id"]: s for s in client.get("/api/v1/users/me/sessions", headers=h2).json()}
    assert len(sessions) == 2 and sessions[sid2]["is_current"] is True and sessions[sid1]["is_current"] is False and sessions[sid2]["platform"] == "android"
    assert client.delete(f"/api/v1/users/me/sessions/{sid1}", headers=h2).status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": tok1["refresh_token"]}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": tok2["refresh_token"]}).status_code == 200

    with SessionLocal() as db:
        dev = UserDevice(user_id=uid, platform="android", push_token="expo-push-1")
        db.add(dev)
        db.commit()
        dev_id = dev.id
        set_flag(db, "oauth_social_login", True, actor_id=uid)
        set_flag(db, "apple_signin_enabled", True, actor_id=uid)
    assert client.delete(f"/api/v1/users/me/devices/{dev_id}", headers=h2).json()["is_revoked"] is True

    otp_req = client.post("/api/v1/auth/otp/request", json={"channel": "email", "identifier": "sess_u@vital.in"}).json()
    assert client.post("/api/v1/auth/otp/verify", json={"challenge_id": otp_req["challenge_id"], "code": "000000"}).status_code == 401
    assert "access_token" in client.post("/api/v1/auth/otp/verify", json={"challenge_id": otp_req["challenge_id"], "code": otp_req["dev_code"]}).json()

    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    apple_tok = jwt.encode({"sub": "apple-sub-1", "email": "apple_u@vital.in", "email_verified": "true", "iss": APPLE_ISSUER, "exp": int(time.time()) + 300}, priv, algorithm="RS256", headers={"kid": "apple-k1"})
    assert verify_external_id_token(apple_tok, provider="apple", key_resolver=lambda _k: priv.public_key()).external_subject_id == "apple-sub-1"
    app.dependency_overrides[get_external_key_resolver] = lambda: (lambda _kid: priv.public_key())
    try:
        ex_ok = client.post("/api/v1/auth/provider/exchange", json={"provider": "apple", "id_token": apple_tok, "dpdp_health_consent": True, "date_of_birth": "1995-03-20"})
        assert ex_ok.status_code == 200 and "access_token" in ex_ok.json()
    finally:
        app.dependency_overrides.pop(get_external_key_resolver, None)
