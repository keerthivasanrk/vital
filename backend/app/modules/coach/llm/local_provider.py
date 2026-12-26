"""Zero-secret deterministic local VITA provider backed by tool registry + RAG."""

import time
from collections.abc import Mapping, Sequence
from typing import Any

from sqlalchemy.orm import Session

from app.modules.coach.llm.local_router import plan_local_turn
from app.modules.coach.llm.types import LlmResult
from app.modules.identity.models import User


class LocalGroundedVitaProvider:
    """Deterministic zero-secret provider routing safe messages to VITA v2 tools."""

    def generate(
        self,
        *,
        messages: Sequence[Mapping[str, Any]],
        tools: Sequence[Mapping[str, Any]] | None = None,
        db: Session | None = None,
        user: User | None = None,
        context: Mapping[str, Any] | None = None,
    ) -> LlmResult:
        """Select deterministic tool calls and estimate local token/latency metadata."""
        _ = tools, db, user, context
        started = time.perf_counter()
        user_text = ""
        for msg in reversed(messages):
            if str(msg.get("role", "")).lower() == "user":
                user_text = str(msg.get("content", "")).strip()
                break

        route = plan_local_turn(user_text)
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        prompt_tokens = max(1, sum(len(str(m.get("content", ""))) for m in messages) // 4)
        return LlmResult(
            text=f"Deterministic plan ready for {route.intent}.",
            tool_calls=route.tool_calls,
            provider="deterministic",
            model="deterministic-v2",
            prompt_tokens=prompt_tokens,
            completion_tokens=24,
            estimated_cost_usd=0.0,
            latency_ms=elapsed_ms,
            provider_mode="deterministic",
            intent_hint=route.intent,
            compat_preview=route.compat_preview,
        )
