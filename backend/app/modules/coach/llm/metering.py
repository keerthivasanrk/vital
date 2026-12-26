"""Token-cost estimation, daily cost-cap guard, and VitaAiInvocationLog recording."""

from datetime import UTC, datetime
from typing import Final

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.coach.llm.types import LlmResult
from app.modules.coach.models_v2 import VitaAiInvocationLog

MODEL_RATES_USD_PER_1M: Final[dict[str, tuple[float, float]]] = {
    "gpt-4o-mini": (0.15, 0.60),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-flash-lite": (0.10, 0.40),
}
_DEFAULT_CLOUD_RATE: Final[tuple[float, float]] = (0.25, 1.00)


def estimate_cost_usd(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Compute estimated USD cost from model pricing table and token counts."""
    normalized = model.strip().lower()
    if normalized.startswith("deterministic") or normalized.startswith("safety-"):
        return 0.0
    in_rate, out_rate = MODEL_RATES_USD_PER_1M.get(normalized, _DEFAULT_CLOUD_RATE)
    cost = ((max(0, prompt_tokens) * in_rate) + (max(0, completion_tokens) * out_rate)) / 1_000_000.0
    return round(cost, 8)


def is_daily_cost_cap_exceeded(db: Session, settings: Settings) -> bool:
    """Return True when today's accumulated UTC LLM cost reaches llm_daily_cost_cap_usd."""
    cap = float(settings.llm_daily_cost_cap_usd)
    if cap <= 0.0:
        return True
    day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    spent = float(
        db.scalar(
            select(func.coalesce(func.sum(VitaAiInvocationLog.estimated_cost_usd), 0.0)).where(
                VitaAiInvocationLog.created_at >= day_start
            )
        )
        or 0.0
    )
    return spent >= cap


def record_invocation_log(
    db: Session,
    user_id: str | None,
    result: LlmResult,
    *,
    safety_escalated: bool = False,
    grounded_ok: bool = True,
    commit: bool = False,
) -> VitaAiInvocationLog:
    """Persist token, cost, latency, and grounding telemetry in VitaAiInvocationLog."""
    row = VitaAiInvocationLog(
        user_id=user_id,
        provider=result.provider,
        model=result.model,
        prompt_tokens=max(0, int(result.prompt_tokens)),
        completion_tokens=max(0, int(result.completion_tokens)),
        estimated_cost_usd=max(0.0, float(result.estimated_cost_usd)),
        latency_ms=max(0, int(result.latency_ms)),
        safety_escalated=bool(safety_escalated),
        grounded_ok=bool(grounded_ok),
    )
    db.add(row)
    if commit:
        db.commit()
        db.refresh(row)
    else:
        db.flush()
    return row
