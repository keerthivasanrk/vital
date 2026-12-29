"""Multi-rail BillingProvider protocol and Sandbox/Razorpay/RevenueCat implementations."""

from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any, Final, Protocol, assert_never

import httpx

from app.core.config import Settings, get_settings
from app.core.errors import VitalAppError

RAZORPAY_API_BASE: Final[str] = "https://api.razorpay.com/v1"
REVENUECAT_API_BASE: Final[str] = "https://api.revenuecat.com/v1"


class BillingProviderMode(StrEnum):
    """Concrete checkout provider implementations."""

    SANDBOX, RAZORPAY, REVENUECAT = "sandbox", "razorpay", "revenuecat"


@dataclass(frozen=True, slots=True)
class CheckoutSessionRequest:
    """Normalized request handed to a BillingProvider to create a checkout session."""

    user_id: str
    plan_code: str
    amount_paise: int
    currency: str
    billing_period: str
    idempotency_key: str
    provider_product_id: str | None = None


@dataclass(frozen=True, slots=True)
class CheckoutSessionResult:
    """Provider checkout descriptor returned to the client."""

    provider: str
    session_id: str
    order_id: str
    amount_paise: int
    currency: str
    is_sandbox: bool
    checkout_payload: dict[str, Any]


@dataclass(frozen=True, slots=True)
class SubscriberEntitlementSnapshot:
    """Normalized subscriber entitlement snapshot fetched from RevenueCat REST API."""

    provider: str
    app_user_id: str
    plan_code: str | None
    active_product_ids: tuple[str, ...]
    is_active: bool
    expires_at: datetime | None
    is_sandbox: bool


class BillingProvider(Protocol):
    """Protocol implemented by all billing rails (Sandbox, Razorpay, RevenueCat)."""

    provider_name: str
    is_sandbox: bool

    def create_checkout_session(self, req: CheckoutSessionRequest) -> CheckoutSessionResult: ...
    def verify_webhook(self, *, raw_body: bytes, signature: str = "", authorization: str = "") -> bool: ...


def _digest(req: CheckoutSessionRequest) -> str:
    return hashlib.sha256(f"{req.user_id}:{req.plan_code}:{req.amount_paise}:{req.currency}:{req.idempotency_key}".encode()).hexdigest()


def sign_sandbox_confirm_token(*, secret_key: str, user_id: str, plan_code: str, order_id: str, amount_paise: int) -> str:
    """Compute deterministic HMAC token authorizing sandbox checkout confirmation."""
    return hmac.new(secret_key.encode("utf-8"), f"{user_id}:{plan_code}:{order_id}:{amount_paise}".encode(), hashlib.sha256).hexdigest()[:32]


def _http_json(
    method: str, url: str, *, client: httpx.Client | None = None, auth: tuple[str, str] | None = None,
    headers: dict[str, str] | None = None, json_body: dict[str, Any] | None = None, error_code: str, title: str,
) -> dict[str, Any]:
    try:
        if client is not None:
            resp = client.request(method, url, auth=auth, headers=headers, json=json_body)
        else:
            with httpx.Client(timeout=5.0) as owned:
                resp = owned.request(method, url, auth=auth, headers=headers, json=json_body)
        resp.raise_for_status()
        return dict(resp.json())
    except httpx.HTTPError as exc:
        raise VitalAppError(status_code=502, error_code=error_code, title=title, detail=str(exc)) from exc


def _reject_sandbox_in_prod(env: str) -> None:
    if env.strip().lower() == "production":
        raise VitalAppError(status_code=503, error_code="sandbox_disabled_in_production", title="Sandbox Billing Disabled", detail="Sandbox billing provider cannot be used in production.")


def _make_result(provider: str, prefix: str, req: CheckoutSessionRequest, payload: dict[str, Any], *, is_sandbox: bool) -> CheckoutSessionResult:
    d = _digest(req)
    order_id = f"rc_iap_{d[:16]}" if prefix == "rc" else f"order_{prefix}_{d[:16]}"
    return CheckoutSessionResult(provider=provider, session_id=f"cs_{prefix}_{d[16:32]}", order_id=order_id, amount_paise=req.amount_paise, currency=req.currency, is_sandbox=is_sandbox, checkout_payload=payload)


class SandboxBillingProvider:
    """Deterministic local sandbox billing provider strictly disabled in production."""

    provider_name, is_sandbox = "sandbox", True

    def __init__(self, *, secret_key: str, environment: str = "development") -> None:
        _reject_sandbox_in_prod(environment)
        self._secret_key = secret_key

    def create_checkout_session(self, req: CheckoutSessionRequest) -> CheckoutSessionResult:
        _reject_sandbox_in_prod(get_settings().environment)
        d = _digest(req)
        order_id, session_id = f"order_sbx_{d[:16]}", f"cs_sbx_{d[16:32]}"
        token = sign_sandbox_confirm_token(secret_key=self._secret_key, user_id=req.user_id, plan_code=req.plan_code, order_id=order_id, amount_paise=req.amount_paise)
        return _make_result(self.provider_name, "sbx", req, {"order_id": order_id, "session_id": session_id, "sandbox_confirm_token": token, "is_sandbox": True, "notes": {"user_id": req.user_id, "plan_code": req.plan_code}}, is_sandbox=True)

    def verify_webhook(self, *, raw_body: bytes, signature: str = "", authorization: str = "") -> bool:
        _ = raw_body
        if get_settings().environment.strip().lower() == "production":
            return False
        expected = hashlib.sha256(self._secret_key.encode("utf-8")).hexdigest()[:24]
        return bool(signature and hmac.compare_digest(signature, expected)) or bool(authorization)


class RazorpayBillingProvider:
    """Razorpay billing rail for Indian UPI, cards, netbanking, and subscriptions."""

    provider_name, is_sandbox = "razorpay", False

    def __init__(self, *, key_id: str, key_secret: str, webhook_secret: str, api_base: str = RAZORPAY_API_BASE) -> None:
        self._key_id, self._key_secret, self._webhook_secret, self._api_base = key_id.strip(), key_secret.strip(), webhook_secret.strip(), api_base.rstrip("/")

    def verify_razorpay_signature(self, *, raw_body: bytes, signature: str) -> bool:
        return bool(self._webhook_secret and signature) and hmac.compare_digest(hmac.new(self._webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest(), signature)

    def verify_payment_signature(self, *, order_id: str, payment_id: str, signature: str) -> bool:
        return bool(self._key_secret and signature) and hmac.compare_digest(hmac.new(self._key_secret.encode("utf-8"), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest(), signature)

    def verify_webhook(self, *, raw_body: bytes, signature: str = "", authorization: str = "") -> bool:
        _ = authorization
        return self.verify_razorpay_signature(raw_body=raw_body, signature=signature)

    def create_checkout_session(self, req: CheckoutSessionRequest) -> CheckoutSessionResult:
        order_id = f"order_rzp_{_digest(req)[:16]}"
        return _make_result(self.provider_name, "rzp", req, {"key_id": self._key_id, "order_id": order_id, "amount_paise": req.amount_paise, "currency": req.currency, "notes": {"user_id": req.user_id, "plan_code": req.plan_code}}, is_sandbox=False)

    def post_order_remote(self, req: CheckoutSessionRequest, *, client: httpx.Client | None = None) -> dict[str, Any]:
        if not self._key_id or not self._key_secret:
            raise VitalAppError(status_code=503, error_code="razorpay_unconfigured", title="Razorpay Unconfigured", detail="Razorpay API credentials are not configured.")
        payload = {"amount": req.amount_paise, "currency": req.currency, "receipt": req.idempotency_key[:40], "notes": {"user_id": req.user_id, "plan_code": req.plan_code}}
        return _http_json("POST", f"{self._api_base}/orders", client=client, auth=(self._key_id, self._key_secret), json_body=payload, error_code="razorpay_api_error", title="Razorpay Upstream Error")


class RevenueCatBillingProvider:
    """RevenueCat rail for App Store / Play Store IAP subscriptions and REST entitlement sync."""

    provider_name, is_sandbox = "revenuecat", False

    def __init__(self, *, api_key: str, webhook_auth: str, api_base: str = REVENUECAT_API_BASE) -> None:
        self._api_key, self._webhook_auth, self._api_base = api_key.strip(), webhook_auth.strip(), api_base.rstrip("/")

    def verify_webhook_auth(self, *, authorization: str) -> bool:
        provided = authorization.strip()
        return bool(provided and self._webhook_auth) and (hmac.compare_digest(provided, self._webhook_auth) or hmac.compare_digest(provided, f"Bearer {self._webhook_auth}"))

    def verify_webhook(self, *, raw_body: bytes, signature: str = "", authorization: str = "") -> bool:
        _ = (raw_body, signature)
        return self.verify_webhook_auth(authorization=authorization)

    def create_checkout_session(self, req: CheckoutSessionRequest) -> CheckoutSessionResult:
        product_id = req.provider_product_id or f"vital_{req.plan_code}_{req.billing_period}"
        return _make_result(self.provider_name, "rc", req, {"app_user_id": req.user_id, "product_id": product_id, "plan_code": req.plan_code, "amount_paise": req.amount_paise, "currency": req.currency}, is_sandbox=False)

    def fetch_subscriber_entitlements(self, app_user_id: str, *, client: httpx.Client | None = None) -> SubscriberEntitlementSnapshot:
        if not self._api_key:
            raise VitalAppError(status_code=503, error_code="revenuecat_unconfigured", title="RevenueCat Unconfigured", detail="RevenueCat API key is not configured.")
        body = _http_json("GET", f"{self._api_base}/subscribers/{app_user_id}", client=client, headers={"Authorization": f"Bearer {self._api_key}", "Accept": "application/json"}, error_code="revenuecat_api_error", title="RevenueCat Upstream Error")
        entitlements = (body.get("subscriber") or {}).get("entitlements") or {}
        active, latest_exp, now = [], None, datetime.now(UTC)
        for ent in (entitlements.values() if isinstance(entitlements, dict) else ()):
            if isinstance(ent, dict) and isinstance(ent.get("product_identifier"), str):
                exp_raw = ent.get("expires_date")
                exp_dt = datetime.fromisoformat(str(exp_raw).replace("Z", "+00:00")) if exp_raw else None
                if exp_dt is None or exp_dt > now:
                    active.append(ent["product_identifier"])
                    latest_exp = exp_dt if (exp_dt is not None and (latest_exp is None or exp_dt > latest_exp)) else latest_exp
        return SubscriberEntitlementSnapshot(provider=self.provider_name, app_user_id=app_user_id, plan_code=active[0] if active else None, active_product_ids=tuple(active), is_active=bool(active), expires_at=latest_exp, is_sandbox=False)


ConcreteBillingProvider = SandboxBillingProvider | RazorpayBillingProvider | RevenueCatBillingProvider


def get_billing_provider(provider_name: str | None = None, settings: Settings | None = None) -> ConcreteBillingProvider:
    """Resolve active BillingProvider from explicit choice or Settings.billing_provider."""
    cfg = settings or get_settings()
    raw = (provider_name or cfg.billing_provider).strip().lower()
    raw = BillingProviderMode.RAZORPAY.value if raw == "dual" else raw
    try:
        mode = BillingProviderMode(raw)
    except ValueError as exc:
        raise VitalAppError(status_code=400, error_code="unsupported_billing_provider", title="Unsupported Billing Provider", detail=f"Unsupported billing provider: {raw}") from exc
    match mode:
        case BillingProviderMode.SANDBOX:
            return SandboxBillingProvider(secret_key=cfg.secret_key, environment=cfg.environment)
        case BillingProviderMode.RAZORPAY:
            return RazorpayBillingProvider(key_id=cfg.razorpay_key_id, key_secret=cfg.razorpay_key_secret, webhook_secret=cfg.razorpay_webhook_secret)
        case BillingProviderMode.REVENUECAT:
            return RevenueCatBillingProvider(api_key=cfg.revenuecat_api_key, webhook_auth=cfg.revenuecat_webhook_auth)
        case unreachable:
            assert_never(unreachable)
