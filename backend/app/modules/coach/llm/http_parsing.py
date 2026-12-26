"""Shared retry/fallback transport runner and strict JSON tool-call parsers."""

import json
from collections.abc import Callable
from typing import Any

import httpx

from app.modules.coach.llm.metering import estimate_cost_usd
from app.modules.coach.llm.types import LlmProviderError, LlmResult, LlmToolCall
from app.modules.coach.tools.registry import TOOL_REGISTRY


def is_retryable_status(status_code: int) -> bool:
    """Return True on HTTP 429 rate limits or 5xx transient server errors."""
    return status_code == 429 or 500 <= status_code < 600


def parse_tool_args(raw_args: Any) -> dict[str, Any]:
    """Strictly parse tool-call arguments into a JSON object dict."""
    if raw_args is None:
        return {}
    if isinstance(raw_args, dict):
        return dict(raw_args)
    if isinstance(raw_args, str):
        parsed = json.loads(raw_args or "{}")
        if not isinstance(parsed, dict):
            raise LlmProviderError(
                "Tool call arguments must decode to a JSON object.",
                error_code="llm_invalid_tool_json",
            )
        return parsed
    raise LlmProviderError(
        "Unsupported tool call arguments type.", error_code="llm_invalid_tool_json"
    )


def validate_tool_name(name: Any) -> str:
    """Verify the requested function name exists in VITA's registered tool catalog."""
    if not isinstance(name, str) or not name.strip():
        raise LlmProviderError(
            "Tool call missing valid function name.", error_code="llm_invalid_tool_json"
        )
    clean = name.strip()
    if clean not in TOOL_REGISTRY and clean.removeprefix("tool_") not in TOOL_REGISTRY:
        raise LlmProviderError(
            f"Model requested unknown tool: {clean}", error_code="llm_unknown_tool"
        )
    return clean


def run_with_retry_and_fallback(
    *,
    primary_model: str,
    fallback_model: str | None,
    call_fn: Callable[[str], dict[str, Any]],
) -> tuple[dict[str, Any], str]:
    """Invoke primary model with 1 retry on 429/5xx/transport error, then fallback model."""
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            return call_fn(primary_model), primary_model
        except httpx.HTTPStatusError as exc:
            last_exc = exc
            if attempt == 0 and is_retryable_status(exc.response.status_code):
                continue
            break
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_exc = exc
            if attempt == 0:
                continue
            break
        except (ValueError, KeyError, TypeError) as exc:
            raise LlmProviderError(f"Malformed LLM response payload: {exc}") from exc

    fb = (fallback_model or "").strip()
    if fb and fb != primary_model:
        try:
            return call_fn(fb), fb
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise LlmProviderError(
                f"Primary and fallback LLM requests failed: {exc}"
            ) from exc

    raise LlmProviderError(f"LLM request failed after retry: {last_exc}")


def parse_openai_response(data: dict[str, Any], used_model: str, latency_ms: int) -> LlmResult:
    """Strictly parse OpenAI chat/completions tool-calling JSON payload."""
    try:
        choices = data["choices"]
        if not isinstance(choices, list) or not choices:
            raise LlmProviderError("OpenAI response missing choices.")
        msg = choices[0]["message"]
        if not isinstance(msg, dict):
            raise LlmProviderError("OpenAI choice missing message object.")
        raw_content = msg.get("content")
        if raw_content is not None and not isinstance(raw_content, str):
            raise LlmProviderError("OpenAI message content must be text.")
        calls: list[LlmToolCall] = []
        for tc in msg.get("tool_calls") or []:
            if not isinstance(tc, dict) or not isinstance(tc.get("function"), dict):
                raise LlmProviderError(
                    "Invalid OpenAI tool_call item.", error_code="llm_invalid_tool_json"
                )
            func = tc["function"]
            calls.append(
                LlmToolCall(
                    name=validate_tool_name(func.get("name")),
                    arguments=parse_tool_args(func.get("arguments")),
                    call_id=str(tc["id"]) if tc.get("id") is not None else None,
                )
            )
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise LlmProviderError(
            f"Invalid OpenAI JSON structure: {exc}", error_code="llm_invalid_tool_json"
        ) from exc

    usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
    p_tok = int(usage.get("prompt_tokens", 0) or 0)
    c_tok = int(usage.get("completion_tokens", 0) or 0)
    return LlmResult(
        text=(raw_content or "").strip(),
        tool_calls=tuple(calls),
        provider="openai",
        model=used_model,
        prompt_tokens=p_tok,
        completion_tokens=c_tok,
        estimated_cost_usd=estimate_cost_usd(used_model, p_tok, c_tok),
        latency_ms=latency_ms,
        provider_mode="openai",
    )


def parse_gemini_response(data: dict[str, Any], used_model: str, latency_ms: int) -> LlmResult:
    """Strictly parse Google Gemini generateContent functionCall JSON payload."""
    try:
        cands = data["candidates"]
        if not isinstance(cands, list) or not cands:
            raise LlmProviderError("Gemini response missing candidates.")
        parts = cands[0]["content"]["parts"]
        if not isinstance(parts, list):
            raise LlmProviderError("Gemini candidate missing content parts.")
        texts: list[str] = []
        calls: list[LlmToolCall] = []
        for part in parts:
            if not isinstance(part, dict):
                raise LlmProviderError("Invalid Gemini content part.")
            if "text" in part and part["text"] is not None:
                texts.append(str(part["text"]))
            if "functionCall" in part:
                fc = part["functionCall"]
                if not isinstance(fc, dict):
                    raise LlmProviderError(
                        "Invalid Gemini functionCall.", error_code="llm_invalid_tool_json"
                    )
                calls.append(
                    LlmToolCall(
                        name=validate_tool_name(fc.get("name")),
                        arguments=parse_tool_args(fc.get("args")),
                    )
                )
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise LlmProviderError(
            f"Invalid Gemini JSON structure: {exc}", error_code="llm_invalid_tool_json"
        ) from exc

    usage = data.get("usageMetadata") if isinstance(data.get("usageMetadata"), dict) else {}
    p_tok = int(usage.get("promptTokenCount", 0) or 0)
    c_tok = int(usage.get("candidatesTokenCount", 0) or 0)
    return LlmResult(
        text=" ".join(t.strip() for t in texts if t.strip()).strip(),
        tool_calls=tuple(calls),
        provider="gemini",
        model=used_model,
        prompt_tokens=p_tok,
        completion_tokens=c_tok,
        estimated_cost_usd=estimate_cost_usd(used_model, p_tok, c_tok),
        latency_ms=latency_ms,
        provider_mode="gemini",
    )
