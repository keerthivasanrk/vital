"""Typed LLM contracts, tool-call models, and provider protocol for VITA v2."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.identity.models import User

ProviderMode = Literal["deterministic", "openai", "gemini"]


@dataclass(frozen=True, slots=True)
class LlmToolCall:
    """Validated tool call emitted by local or cloud VITA LLM providers."""

    name: str
    arguments: dict[str, Any] = field(default_factory=dict)
    call_id: str | None = None


@dataclass(frozen=True, slots=True)
class LlmResult:
    """Normalized turn output, token accounting, latency, and cost telemetry."""

    text: str
    tool_calls: tuple[LlmToolCall, ...] = ()
    provider: str = "deterministic"
    model: str = "deterministic-v2"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    estimated_cost_usd: float = 0.0
    latency_ms: int = 0
    provider_mode: ProviderMode = "deterministic"
    intent_hint: str | None = None
    compat_preview: dict[str, Any] | None = None


class LlmProviderError(VitalAppError):
    """Raised when an upstream LLM call fails transport, retry, or strict JSON checks."""

    def __init__(self, detail: str, *, error_code: str = "llm_provider_failed") -> None:
        super().__init__(
            status_code=502,
            error_code=error_code,
            title="LLM Provider Unavailable",
            detail=detail,
        )


class VitaLlmProvider(Protocol):
    """Provider-agnostic interface implemented by local and cloud VITA tool callers."""

    def generate(
        self,
        *,
        messages: Sequence[Mapping[str, Any]],
        tools: Sequence[Mapping[str, Any]] | None = None,
        db: Session | None = None,
        user: User | None = None,
        context: Mapping[str, Any] | None = None,
    ) -> LlmResult:
        """Produce assistant prose and/or structured tool calls for the latest turn."""
        ...
