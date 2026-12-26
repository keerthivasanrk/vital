"""Provider-agnostic VITA v2 LLM layer."""

from app.modules.coach.llm.http_providers import GeminiToolProvider, OpenAiToolProvider
from app.modules.coach.llm.local_provider import LocalGroundedVitaProvider
from app.modules.coach.llm.metering import (
    estimate_cost_usd,
    is_daily_cost_cap_exceeded,
    record_invocation_log,
)
from app.modules.coach.llm.provider import select_vita_provider
from app.modules.coach.llm.types import (
    LlmProviderError,
    LlmResult,
    LlmToolCall,
    ProviderMode,
    VitaLlmProvider,
)

__all__ = [
    "GeminiToolProvider",
    "LlmProviderError",
    "LlmResult",
    "LlmToolCall",
    "LocalGroundedVitaProvider",
    "OpenAiToolProvider",
    "ProviderMode",
    "VitaLlmProvider",
    "estimate_cost_usd",
    "is_daily_cost_cap_exceeded",
    "record_invocation_log",
    "select_vita_provider",
]
