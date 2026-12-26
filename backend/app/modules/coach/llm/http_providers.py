"""OpenAI and Gemini HTTP tool-calling providers with timeout, retry, fallback, and cost cap."""

import time
from collections.abc import Mapping, Sequence
from typing import Any, Final

import httpx
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.coach.llm.http_parsing import (
    parse_gemini_response,
    parse_openai_response,
    run_with_retry_and_fallback,
)
from app.modules.coach.llm.metering import is_daily_cost_cap_exceeded
from app.modules.coach.llm.types import LlmProviderError, LlmResult
from app.modules.coach.tools.registry import (
    get_gemini_tool_declarations,
    get_openai_tool_schemas,
)
from app.modules.identity.models import User

_DEFAULT_OPENAI_BASE: Final[str] = "https://api.openai.com/v1"
_DEFAULT_GEMINI_BASE: Final[str] = "https://generativelanguage.googleapis.com/v1beta"


class OpenAiToolProvider:
    """OpenAI-compatible /chat/completions tool-calling provider."""

    def __init__(self, settings: Settings, *, db: Session | None = None) -> None:
        if not settings.llm_api_key:
            raise LlmProviderError(
                "OpenAI provider requires VITAL_LLM_API_KEY.", error_code="llm_unconfigured"
            )
        self._settings = settings
        self._db = db
        self._api_key = settings.llm_api_key
        self._base_url = (settings.llm_api_base or _DEFAULT_OPENAI_BASE).rstrip("/")
        self._model = settings.llm_model
        self._fallback_model = settings.llm_fallback_model
        self._timeout = float(settings.llm_timeout_seconds)

    def _call_once(
        self, model: str, messages: Sequence[Mapping[str, Any]], tools: Sequence[Mapping[str, Any]] | None
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": model,
            "messages": [dict(m) for m in messages],
            "temperature": 0.2,
        }
        if tools:
            payload["tools"] = list(tools)
        headers = {"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"}
        timeout = httpx.Timeout(self._timeout, connect=min(5.0, self._timeout))
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(f"{self._base_url}/chat/completions", json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        if not isinstance(data, dict):
            raise LlmProviderError("OpenAI response must be a JSON object.")
        return data

    def generate(
        self,
        *,
        messages: Sequence[Mapping[str, Any]],
        tools: Sequence[Mapping[str, Any]] | None = None,
        db: Session | None = None,
        user: User | None = None,
        context: Mapping[str, Any] | None = None,
    ) -> LlmResult:
        """Invoke OpenAI tool-calling API with retry, fallback model, and cost cap guard."""
        _ = user, context
        active_db = db or self._db
        if active_db is not None and is_daily_cost_cap_exceeded(active_db, self._settings):
            raise LlmProviderError(
                "Daily LLM cost cap exceeded.", error_code="llm_daily_cost_cap_exceeded"
            )
        tool_schemas = get_openai_tool_schemas() if tools is None else tools
        started = time.perf_counter()
        raw, used_model = run_with_retry_and_fallback(
            primary_model=self._model,
            fallback_model=self._fallback_model,
            call_fn=lambda m: self._call_once(m, messages, tool_schemas),
        )
        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        return parse_openai_response(raw, used_model, latency_ms)


class GeminiToolProvider:
    """Google Gemini generateContent function-calling provider."""

    def __init__(self, settings: Settings, *, db: Session | None = None) -> None:
        if not settings.llm_api_key:
            raise LlmProviderError(
                "Gemini provider requires VITAL_LLM_API_KEY.", error_code="llm_unconfigured"
            )
        self._settings = settings
        self._db = db
        self._api_key = settings.llm_api_key
        self._base_url = (settings.llm_api_base or _DEFAULT_GEMINI_BASE).rstrip("/")
        self._model = settings.llm_model
        self._fallback_model = settings.llm_fallback_model
        self._timeout = float(settings.llm_timeout_seconds)

    def _call_once(
        self, model: str, messages: Sequence[Mapping[str, Any]], tools: Sequence[Mapping[str, Any]] | None
    ) -> dict[str, Any]:
        sys_parts = [
            str(m.get("content", ""))
            for m in messages
            if m.get("role") == "system" and m.get("content")
        ]
        contents = [
            {
                "role": "model" if m.get("role") == "assistant" else "user",
                "parts": [{"text": str(m.get("content", ""))}],
            }
            for m in messages
            if m.get("role") != "system"
        ]
        payload: dict[str, Any] = {"contents": contents}
        if sys_parts:
            payload["systemInstruction"] = {"parts": [{"text": "\n".join(sys_parts)}]}
        if tools:
            payload["tools"] = [{"functionDeclarations": list(tools)}]
        url = f"{self._base_url}/models/{model}:generateContent?key={self._api_key}"
        timeout = httpx.Timeout(self._timeout, connect=min(5.0, self._timeout))
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(url, json=payload, headers={"Content-Type": "application/json"})
            resp.raise_for_status()
            data = resp.json()
        if not isinstance(data, dict):
            raise LlmProviderError("Gemini response must be a JSON object.")
        return data

    def generate(
        self,
        *,
        messages: Sequence[Mapping[str, Any]],
        tools: Sequence[Mapping[str, Any]] | None = None,
        db: Session | None = None,
        user: User | None = None,
        context: Mapping[str, Any] | None = None,
    ) -> LlmResult:
        """Invoke Gemini function-calling API with retry, fallback model, and cost cap guard."""
        _ = user, context
        active_db = db or self._db
        if active_db is not None and is_daily_cost_cap_exceeded(active_db, self._settings):
            raise LlmProviderError(
                "Daily LLM cost cap exceeded.", error_code="llm_daily_cost_cap_exceeded"
            )
        tool_decls = get_gemini_tool_declarations() if tools is None else tools
        started = time.perf_counter()
        raw, used_model = run_with_retry_and_fallback(
            primary_model=self._model,
            fallback_model=self._fallback_model,
            call_fn=lambda m: self._call_once(m, messages, tool_decls),
        )
        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        return parse_gemini_response(raw, used_model, latency_ms)
