"""External Identity Provider adapters and PyJWT JWKS verification (OIDC + Apple 4.8)."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Final, Literal, Protocol, assert_never

import jwt

from app.core.config import get_settings
from app.core.errors import VitalAppError
from app.core.security import decode_access_token

ExternalProviderName = Literal["supabase", "clerk", "auth0", "firebase", "apple"]
AuthProviderName = Literal["local", "supabase", "clerk", "auth0", "firebase", "apple"]
KeyResolver = Callable[[str], Any]

APPLE_ISSUER: Final[str] = "https://appleid.apple.com"
APPLE_JWKS_URL: Final[str] = "https://appleid.apple.com/auth/keys"
_EXTERNAL_PROVIDERS: Final[frozenset[str]] = frozenset({"supabase", "clerk", "auth0", "firebase", "apple"})
_ALLOWED_ALGS: Final[frozenset[str]] = frozenset({"RS256", "RS384", "RS512", "ES256", "ES384", "EdDSA"})


@dataclass(frozen=True, slots=True)
class AuthProviderIdentity:
    """Normalized verified identity extracted from a local or external IdP token."""

    provider: str
    external_subject_id: str
    email: str | None = None
    email_verified: bool = False
    phone: str | None = None
    display_name: str | None = None
    issuer: str | None = None


class AuthProviderAdapter(Protocol):
    """Protocol implemented by local and federated IdP token verifiers."""

    provider_name: str
    def verify_token(self, token: str) -> AuthProviderIdentity: ...


def _auth_err(status_code: int, code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=code, title=title, detail=detail)


def _resolve_signing_key(id_token: str, *, normalized: str, alg: str, kid: str, jwks_url: str | None, key_resolver: KeyResolver | None) -> Any:
    if alg not in _ALLOWED_ALGS:
        raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "Unsupported signing algorithm.")
    if key_resolver is not None:
        key = key_resolver(kid)
        if key is None:
            raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "Signing key not found for kid.")
        return key
    default_jwks = APPLE_JWKS_URL if normalized == "apple" else get_settings().auth_jwks_url.strip()
    resolved_jwks = (jwks_url or default_jwks).strip()
    if not resolved_jwks:
        raise _auth_err(400, "auth_jwks_not_configured", "Auth JWKS Not Configured", f"auth_jwks_url required for {normalized}.")
    try:
        return jwt.PyJWKClient(resolved_jwks, cache_keys=True, timeout=5).get_signing_key_from_jwt(id_token)
    except (jwt.PyJWTError, OSError) as exc:
        raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "Unable to fetch signing key.") from exc


def verify_external_id_token(
    id_token: str, *, provider: str, issuer: str | None = None, audience: str | None = None, jwks_url: str | None = None, key_resolver: KeyResolver | None = None,
) -> AuthProviderIdentity:
    """Verify an external OIDC or Sign in with Apple JWT using JWKS or an injectable resolver."""
    normalized = provider.strip().lower()
    if normalized not in _EXTERNAL_PROVIDERS:
        raise _auth_err(400, "unsupported_auth_provider", "Unsupported Auth Provider", f"Unsupported provider '{provider}'.")
    try:
        header = jwt.get_unverified_header(id_token)
    except jwt.PyJWTError as exc:
        raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "Malformed external token header.") from exc

    alg, kid = str(header.get("alg") or ""), str(header.get("kid") or "")
    key = _resolve_signing_key(id_token, normalized=normalized, alg=alg, kid=kid, jwks_url=jwks_url, key_resolver=key_resolver)
    settings = get_settings()
    resolved_iss = (issuer if issuer is not None else (APPLE_ISSUER if normalized == "apple" else settings.auth_issuer)).strip() or None
    resolved_aud = (audience if audience is not None else settings.auth_audience).strip() or None
    try:
        claims = jwt.decode(id_token, key, algorithms=[alg], issuer=resolved_iss, audience=resolved_aud, options={"require": ["exp", "sub"], "verify_aud": resolved_aud is not None})
    except jwt.PyJWTError as exc:
        raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "External ID token verification failed.") from exc

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        raise _auth_err(401, "invalid_provider_token", "Invalid Provider Token", "External token missing sub claim.")
    email, phone, name = claims.get("email"), claims.get("phone_number") or claims.get("phone"), claims.get("name") or claims.get("display_name")
    return AuthProviderIdentity(
        provider=normalized, external_subject_id=sub,
        email=email.strip().lower() if isinstance(email, str) and email.strip() else None,
        email_verified=claims.get("email_verified") in (True, "true", "True"),
        phone=phone.strip() if isinstance(phone, str) and phone.strip() else None,
        display_name=name.strip() if isinstance(name, str) and name.strip() else None,
        issuer=str(claims["iss"]) if claims.get("iss") is not None else resolved_iss,
    )


class LocalAuthProviderAdapter:
    """Local VITAL JWT adapter implementing AuthProviderAdapter."""

    provider_name: str = "local"

    def verify_token(self, token: str) -> AuthProviderIdentity:
        try:
            claims = decode_access_token(token)
        except jwt.PyJWTError as exc:
            raise _auth_err(401, "invalid_provider_token", "Invalid Token", "Invalid local access token.") from exc
        return AuthProviderIdentity(provider="local", external_subject_id=str(claims["sub"]), issuer=str(claims.get("iss") or ""))


@dataclass(frozen=True, slots=True)
class OidcJwksAuthAdapter:
    """OIDC / JWKS adapter covering supabase, clerk, auth0, firebase, and apple."""

    provider_name: ExternalProviderName
    issuer: str | None = None
    audience: str | None = None
    jwks_url: str | None = None
    key_resolver: KeyResolver | None = None

    def verify_token(self, token: str) -> AuthProviderIdentity:
        return verify_external_id_token(token, provider=self.provider_name, issuer=self.issuer, audience=self.audience, jwks_url=self.jwks_url, key_resolver=self.key_resolver)


def get_auth_provider_adapter(
    provider: AuthProviderName, *, issuer: str | None = None, audience: str | None = None, jwks_url: str | None = None, key_resolver: KeyResolver | None = None,
) -> AuthProviderAdapter:
    """Instantiate the AuthProviderAdapter for local or external IdP providers."""
    match provider:
        case "local":
            return LocalAuthProviderAdapter()
        case "supabase" | "clerk" | "auth0" | "firebase" | "apple":
            return OidcJwksAuthAdapter(provider_name=provider, issuer=issuer, audience=audience, jwks_url=jwks_url, key_resolver=key_resolver)
        case unreachable:
            assert_never(unreachable)
