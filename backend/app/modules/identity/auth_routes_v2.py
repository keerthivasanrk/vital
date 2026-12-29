"""Phase 9 API routes for MFA, step-up re-auth, passkeys, OTP, IdP exchange, and sessions."""

from typing import Any

import jwt
from fastapi import APIRouter, Depends, Request
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.auth_provider import KeyResolver
from app.core.database import get_db
from app.core.permissions import bearer_scheme, get_current_user
from app.core.rate_limit import client_rate_identifier, enforce_rate_limit
from app.core.security import decode_access_token
from app.modules.identity import mfa_service, passkey_service, sessions_service
from app.modules.identity.models import User
from app.modules.identity.schemas import TokenPairResponse
from app.modules.identity.schemas_security import (
    MfaLoginVerifyRequest,
    OtpRequestPayload,
    OtpVerifyPayload,
    PasskeyLoginOptionsRequest,
    PasskeyLoginVerifyRequest,
    PasskeyRegisterOptionsRequest,
    PasskeyRegisterVerifyRequest,
    ProviderExchangeRequest,
    StepUpRequest,
    StepUpResponse,
    TotpConfirmRequest,
    TotpDisableRequest,
)
from app.modules.identity.token_service import extract_session_metadata

auth_v2_router = APIRouter(prefix="/auth", tags=["auth-security"])
users_v2_router = APIRouter(prefix="/users", tags=["users-security"])


def get_external_key_resolver() -> KeyResolver | None:
    """FastAPI dependency returning an optional JWKS key resolver (overridable in offline tests)."""
    return None


def _current_session_id(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str | None:
    if credentials is None:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.PyJWTError:
        return None
    sid = payload.get("sid")
    return sid if isinstance(sid, str) and sid else None


@auth_v2_router.post("/login/mfa", response_model=TokenPairResponse)
def login_mfa_route(
    payload: MfaLoginVerifyRequest, request: Request, db: Session = Depends(get_db)
) -> TokenPairResponse:
    enforce_rate_limit("auth:login_mfa", identifier=client_rate_identifier(request), db=db)
    meta = extract_session_metadata(request, payload.session_label, payload.platform)
    return sessions_service.complete_mfa_login(
        db, mfa_challenge_token=payload.mfa_challenge_token, code=payload.code, session_meta=meta
    )


@auth_v2_router.post("/step-up", response_model=StepUpResponse)
def step_up_route(
    payload: StepUpRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StepUpResponse:
    enforce_rate_limit("auth:step_up", identifier=f"{user.id}:{client_rate_identifier(request)}", db=db)
    res = mfa_service.issue_step_up_token(
        db, user, password=payload.password, code=payload.code, purpose=payload.purpose
    )
    return StepUpResponse(**res)


@auth_v2_router.post("/otp/request")
def otp_request_route(
    payload: OtpRequestPayload, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    enforce_rate_limit("auth:otp_request", identifier=client_rate_identifier(request), db=db)
    return sessions_service.request_otp_challenge(
        db, channel=payload.channel, identifier=payload.identifier, purpose=payload.purpose
    )


@auth_v2_router.post("/otp/verify")
def otp_verify_route(
    payload: OtpVerifyPayload, request: Request, db: Session = Depends(get_db)
) -> TokenPairResponse | dict[str, Any]:
    enforce_rate_limit("auth:otp_verify", identifier=client_rate_identifier(request), db=db)
    meta = extract_session_metadata(request, payload.session_label, payload.platform)
    return sessions_service.verify_otp_challenge(
        db, challenge_id=payload.challenge_id, code=payload.code, session_meta=meta
    )


@auth_v2_router.post("/provider/exchange", response_model=TokenPairResponse)
def provider_exchange_route(
    payload: ProviderExchangeRequest,
    request: Request,
    db: Session = Depends(get_db),
    key_resolver: KeyResolver | None = Depends(get_external_key_resolver),
) -> TokenPairResponse:
    enforce_rate_limit("auth:provider_exchange", identifier=client_rate_identifier(request), db=db)
    meta = extract_session_metadata(request, payload.session_label, payload.platform)
    return sessions_service.exchange_external_provider_token(
        db,
        provider=payload.provider,
        id_token=payload.id_token,
        display_name=payload.display_name,
        dpdp_health_consent=payload.dpdp_health_consent,
        date_of_birth=payload.date_of_birth,
        issuer=payload.issuer,
        audience=payload.audience,
        key_resolver=key_resolver,
        session_meta=meta,
    )


@auth_v2_router.post("/passkeys/register/options")
def passkey_register_options_route(
    payload: PasskeyRegisterOptionsRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return passkey_service.begin_passkey_registration(db, user, payload.device_label)


@auth_v2_router.post("/passkeys/register/verify")
def passkey_register_verify_route(
    payload: PasskeyRegisterVerifyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return passkey_service.complete_passkey_registration(
        db, user, payload.challenge_id, payload.credential, payload.device_label
    )


@auth_v2_router.post("/passkeys/login/options")
def passkey_login_options_route(
    payload: PasskeyLoginOptionsRequest, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    enforce_rate_limit("auth:passkey_login_options", identifier=client_rate_identifier(request), db=db)
    return passkey_service.begin_passkey_login(db, payload.email)


@auth_v2_router.post("/passkeys/login/verify", response_model=TokenPairResponse)
def passkey_login_verify_route(
    payload: PasskeyLoginVerifyRequest, request: Request, db: Session = Depends(get_db)
) -> TokenPairResponse:
    enforce_rate_limit("auth:passkey_login_verify", identifier=client_rate_identifier(request), db=db)
    meta = extract_session_metadata(request, payload.session_label, payload.platform)
    return passkey_service.complete_passkey_login(db, payload.challenge_id, payload.credential, meta)


@users_v2_router.get("/me/passkeys")
def list_passkeys_route(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    return passkey_service.list_passkeys(db, user)


@users_v2_router.delete("/me/passkeys/{passkey_id}")
def revoke_passkey_route(
    passkey_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return passkey_service.revoke_passkey(db, user, passkey_id)


@users_v2_router.get("/me/sessions")
def list_sessions_route(
    user: User = Depends(get_current_user),
    current_sid: str | None = Depends(_current_session_id),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    return sessions_service.list_active_sessions(db, user, current_sid)


@users_v2_router.delete("/me/sessions/{session_id}")
def revoke_session_route(
    session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return sessions_service.revoke_session(db, user, session_id)


@users_v2_router.delete("/me/devices/{device_id}")
def revoke_device_route(
    device_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return sessions_service.revoke_device(db, user, device_id)


@users_v2_router.post("/me/2fa/totp/setup")
def totp_setup_route(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, str]:
    return mfa_service.setup_totp(db, user)


@users_v2_router.post("/me/2fa/totp/confirm")
def totp_confirm_route(
    payload: TotpConfirmRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return mfa_service.confirm_totp(db, user, payload.code)


@users_v2_router.post("/me/2fa/totp/disable")
def totp_disable_route(
    payload: TotpDisableRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, bool]:
    return mfa_service.disable_totp(db, user, password=payload.password, code=payload.code)


@users_v2_router.post("/me/2fa/backup-codes/regenerate")
def backup_codes_regenerate_route(
    payload: TotpConfirmRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return mfa_service.regenerate_backup_codes(db, user, payload.code)
