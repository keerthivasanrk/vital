"""WebAuthn / FIDO2 passkey registration, passwordless authentication, listing, and revocation."""

import json
from datetime import timedelta
from typing import Any

import webauthn
from sqlalchemy import select
from sqlalchemy.orm import Session
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, options_to_json_dict
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import record_audit
from app.core.security import hash_token
from app.modules.identity.models import User, UserProfile
from app.modules.identity.models_security import AuthChallenge, UserPasskey
from app.modules.identity.schemas import TokenPairResponse
from app.modules.identity.token_service import SessionMetadata, issue_token_pair


def _pk_err(status_code: int, code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=code, title=title, detail=detail)


def _require_passkey_enabled(db: Session) -> None:
    if not is_enabled(db, "passkey_auth", default=True):
        raise _pk_err(403, "feature_disabled", "Feature Disabled", "WebAuthn passkey auth is disabled.")


def _expected_origins() -> list[str]:
    origins = [item.strip() for item in get_settings().webauthn_origin.split(",") if item.strip()]
    return origins or ["http://localhost:3001"]


def _serialize_passkey(pk: UserPasskey) -> dict[str, Any]:
    return {
        "id": pk.id, "credential_id": pk.credential_id, "device_label": pk.device_label,
        "sign_count": pk.sign_count, "aaguid": pk.aaguid, "transports": pk.transports_json,
        "last_used_at": format_utc_iso(pk.last_used_at), "created_at": format_utc_iso(pk.created_at),
    }


def _parse_credential_dict(credential_json: dict[str, Any] | str) -> dict[str, Any]:
    if isinstance(credential_json, dict):
        return credential_json
    try:
        parsed = json.loads(credential_json)
    except json.JSONDecodeError as exc:
        raise _pk_err(400, "invalid_webauthn_credential", "Invalid Credential", "Malformed WebAuthn JSON.") from exc
    if not isinstance(parsed, dict):
        raise _pk_err(400, "invalid_webauthn_credential", "Invalid Credential", "Credential JSON must be an object.")
    return parsed


def _load_active_challenge(db: Session, challenge_id: str, expected_type: str) -> AuthChallenge:
    ch = db.get(AuthChallenge, challenge_id)
    now = utcnow()
    expires_at = ensure_utc(ch.expires_at) if ch is not None else None
    if ch is None or ch.challenge_type != expected_type or ch.consumed_at is not None or expires_at is None or expires_at <= now:
        raise _pk_err(400, "invalid_or_expired_challenge", "Invalid Challenge", "Passkey challenge is invalid or expired.")
    return ch


def begin_passkey_registration(db: Session, user: User, device_label: str = "Passkey Device") -> dict[str, Any]:
    """Create a single-use WebAuthn registration challenge and return CreationOptions JSON."""
    _require_passkey_enabled(db)
    settings = get_settings()
    existing = db.scalars(select(UserPasskey).where(UserPasskey.user_id == user.id)).all()
    exclude_creds = [PublicKeyCredentialDescriptor(id=base64url_to_bytes(pk.credential_id)) for pk in existing]
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    user_name = user.email or user.phone or user.id
    display_name = (profile.display_name if profile and profile.display_name else None) or user_name

    opts = webauthn.generate_registration_options(
        rp_id=settings.webauthn_rp_id, rp_name=settings.webauthn_rp_name,
        user_id=user.id.encode("utf-8"), user_name=user_name, user_display_name=display_name,
        exclude_credentials=exclude_creds,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED, user_verification=UserVerificationRequirement.PREFERRED
        ),
    )
    opts_dict = options_to_json_dict(opts)
    challenge_b64 = str(opts_dict["challenge"])
    ch = AuthChallenge(
        user_id=user.id, challenge_type="webauthn_register", challenge_hash=hash_token(challenge_b64),
        target_identifier=user_name,
        payload_json={"challenge_b64": challenge_b64, "device_label": (device_label.strip() or "Passkey Device")[:80]},
        expires_at=utcnow() + timedelta(minutes=5),
    )
    db.add(ch)
    db.commit()
    return {"challenge_id": ch.id, "options": opts_dict}


def complete_passkey_registration(
    db: Session, user: User, challenge_id: str, credential_json: dict[str, Any] | str, device_label: str = "Passkey Device"
) -> dict[str, Any]:
    """Verify WebAuthn registration attestation and persist UserPasskey credential."""
    _require_passkey_enabled(db)
    ch = _load_active_challenge(db, challenge_id, "webauthn_register")
    if ch.user_id != user.id:
        raise _pk_err(403, "challenge_ownership_mismatch", "Forbidden", "Passkey challenge belongs to another user.")

    cred_dict = _parse_credential_dict(credential_json)
    ch.consumed_at = utcnow()
    settings = get_settings()
    try:
        verified = webauthn.verify_registration_response(
            credential=cred_dict, expected_challenge=base64url_to_bytes(str(ch.payload_json["challenge_b64"])),
            expected_rp_id=settings.webauthn_rp_id, expected_origin=_expected_origins(),
        )
    except WebAuthnException as exc:
        db.commit()
        raise _pk_err(400, "webauthn_verification_failed", "Passkey Verification Failed", str(exc)) from exc

    cred_id_b64 = bytes_to_base64url(verified.credential_id)
    if db.scalar(select(UserPasskey.id).where(UserPasskey.credential_id == cred_id_b64)) is not None:
        db.commit()
        raise _pk_err(409, "passkey_already_registered", "Passkey Already Registered", "This passkey is already bound.")

    resp_obj = cred_dict.get("response")
    raw_transports = resp_obj.get("transports") if isinstance(resp_obj, dict) else cred_dict.get("transports")
    transports = [str(t) for t in raw_transports] if isinstance(raw_transports, list) else []
    label = (device_label.strip() or str(ch.payload_json.get("device_label") or "Passkey Device"))[:80]
    passkey = UserPasskey(
        user_id=user.id, credential_id=cred_id_b64, public_key_b64=bytes_to_base64url(verified.credential_public_key),
        sign_count=verified.sign_count, aaguid=str(verified.aaguid) if verified.aaguid else None,
        transports_json=transports, device_label=label,
    )
    db.add(passkey)
    db.flush()
    record_audit(db, actor_user_id=user.id, action="PASSKEY_REGISTERED", target_type="user_passkey", target_id=passkey.id, details={"device_label": label})
    db.commit()
    db.refresh(passkey)
    return _serialize_passkey(passkey)


def begin_passkey_login(db: Session, email: str | None = None) -> dict[str, Any]:
    """Create a single-use WebAuthn authentication challenge and RequestOptions JSON."""
    _require_passkey_enabled(db)
    settings = get_settings()
    user: User | None = None
    allow_creds: list[PublicKeyCredentialDescriptor] | None = None
    cleaned_email = email.strip().lower() if email and email.strip() else None
    if cleaned_email is not None:
        user = db.scalar(select(User).where(User.email == cleaned_email))
        if user is not None:
            pks = db.scalars(select(UserPasskey).where(UserPasskey.user_id == user.id)).all()
            allow_creds = [PublicKeyCredentialDescriptor(id=base64url_to_bytes(pk.credential_id)) for pk in pks]

    opts = webauthn.generate_authentication_options(
        rp_id=settings.webauthn_rp_id, allow_credentials=allow_creds, user_verification=UserVerificationRequirement.PREFERRED
    )
    opts_dict = options_to_json_dict(opts)
    challenge_b64 = str(opts_dict["challenge"])
    ch = AuthChallenge(
        user_id=user.id if user else None, challenge_type="webauthn_login", challenge_hash=hash_token(challenge_b64),
        target_identifier=cleaned_email, payload_json={"challenge_b64": challenge_b64}, expires_at=utcnow() + timedelta(minutes=5),
    )
    db.add(ch)
    db.commit()
    return {"challenge_id": ch.id, "options": opts_dict}


def complete_passkey_login(
    db: Session, challenge_id: str, credential_json: dict[str, Any] | str, session_meta: SessionMetadata | None = None
) -> TokenPairResponse:
    """Verify FIDO2 assertion signature and monotonic sign_count, then issue full tokens."""
    _require_passkey_enabled(db)
    ch = _load_active_challenge(db, challenge_id, "webauthn_login")
    cred_dict = _parse_credential_dict(credential_json)
    raw_id = str(cred_dict.get("id") or cred_dict.get("rawId") or "").strip()
    if not raw_id:
        raise _pk_err(400, "invalid_webauthn_credential", "Invalid Credential", "Credential id is required.")
    passkey = db.scalar(select(UserPasskey).where(UserPasskey.credential_id == raw_id))
    if passkey is None:
        raise _pk_err(401, "passkey_not_found", "Passkey Not Found", "Unrecognized passkey credential.")
    if ch.user_id is not None and passkey.user_id != ch.user_id:
        raise _pk_err(401, "passkey_user_mismatch", "Passkey Mismatch", "Passkey does not match challenge user.")
    user = db.get(User, passkey.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        raise _pk_err(403, "account_inactive", "Account Inactive", "User account is inactive.")

    ch.consumed_at = utcnow()
    settings = get_settings()
    try:
        verified = webauthn.verify_authentication_response(
            credential=cred_dict, expected_challenge=base64url_to_bytes(str(ch.payload_json["challenge_b64"])),
            expected_rp_id=settings.webauthn_rp_id, expected_origin=_expected_origins(),
            credential_public_key=base64url_to_bytes(passkey.public_key_b64), credential_current_sign_count=passkey.sign_count,
        )
    except WebAuthnException as exc:
        db.commit()
        raise _pk_err(401, "webauthn_verification_failed", "Passkey Auth Failed", str(exc)) from exc

    now = utcnow()
    passkey.sign_count, passkey.last_used_at = verified.new_sign_count, now
    user.last_login_at, user.failed_login_attempts, user.locked_until = now, 0, None
    tokens = issue_token_pair(db, user, session_meta=session_meta)
    record_audit(db, actor_user_id=user.id, action="PASSKEY_LOGIN_SUCCESS", target_type="user_passkey", target_id=passkey.id, details={"sign_count": verified.new_sign_count})
    db.commit()
    return tokens


def list_passkeys(db: Session, user: User) -> list[dict[str, Any]]:
    """List registered WebAuthn passkeys for the authenticated user."""
    rows = db.scalars(select(UserPasskey).where(UserPasskey.user_id == user.id).order_by(UserPasskey.created_at.desc())).all()
    return [_serialize_passkey(pk) for pk in rows]


def revoke_passkey(db: Session, user: User, passkey_id: str) -> dict[str, Any]:
    """Delete a registered passkey owned by the user and record an audit entry."""
    pk = db.scalar(select(UserPasskey).where(UserPasskey.id == passkey_id, UserPasskey.user_id == user.id))
    if pk is None:
        raise _pk_err(404, "passkey_not_found", "Passkey Not Found", "Passkey not found.")
    db.delete(pk)
    record_audit(db, actor_user_id=user.id, action="PASSKEY_REVOKED", target_type="user_passkey", target_id=passkey_id)
    db.commit()
    return {"passkey_id": passkey_id, "revoked": True}
