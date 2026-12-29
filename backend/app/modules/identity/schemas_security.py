"""Pydantic request and response schemas for Phase 9 MFA, passkeys, OTP, sessions, and IdP exchange."""

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class MfaLoginVerifyRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    mfa_challenge_token: str = Field(min_length=10)
    code: str = Field(min_length=4, max_length=32)
    session_label: str | None = Field(default=None, max_length=80)
    platform: str | None = Field(default=None, max_length=24)


class StepUpRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    password: str | None = Field(default=None, max_length=128)
    code: str | None = Field(default=None, max_length=32)
    purpose: str = Field(default="account_security", max_length=64)


class StepUpResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    step_up_token: str
    expires_in_seconds: int
    amr: str
    purpose: str


class TotpConfirmRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    code: str = Field(min_length=6, max_length=16)


class TotpDisableRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    password: str | None = Field(default=None, max_length=128)
    code: str | None = Field(default=None, max_length=32)


class OtpRequestPayload(BaseModel):
    model_config = ConfigDict(frozen=True)

    channel: Literal["email", "phone"]
    identifier: str = Field(min_length=3, max_length=255)
    purpose: Literal["login", "verify"] = "login"


class OtpVerifyPayload(BaseModel):
    model_config = ConfigDict(frozen=True)

    challenge_id: str = Field(min_length=8, max_length=64)
    code: str = Field(min_length=4, max_length=16)
    session_label: str | None = Field(default=None, max_length=80)
    platform: str | None = Field(default=None, max_length=24)


class ProviderExchangeRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: Literal["supabase", "clerk", "auth0", "firebase", "apple"]
    id_token: str = Field(min_length=10)
    display_name: str | None = Field(default=None, max_length=120)
    dpdp_health_consent: bool = False
    date_of_birth: date | None = None
    issuer: str | None = Field(default=None, max_length=255)
    audience: str | None = Field(default=None, max_length=255)
    session_label: str | None = Field(default=None, max_length=80)
    platform: str | None = Field(default=None, max_length=24)


class PasskeyRegisterOptionsRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    device_label: str = Field(default="Passkey Device", max_length=80)


class PasskeyRegisterVerifyRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    challenge_id: str = Field(min_length=8, max_length=64)
    credential: dict[str, Any] | str
    device_label: str = Field(default="Passkey Device", max_length=80)


class PasskeyLoginOptionsRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    email: str | None = Field(default=None, max_length=255)


class PasskeyLoginVerifyRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    challenge_id: str = Field(min_length=8, max_length=64)
    credential: dict[str, Any] | str
    session_label: str | None = Field(default=None, max_length=80)
    platform: str | None = Field(default=None, max_length=24)
