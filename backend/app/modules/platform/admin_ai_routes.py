"""Admin AI/VITA telemetry and redacted safety escalation summaries."""

from statistics import median
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso
from app.modules.coach.models import (
    CoachSession,
    VitaAiInvocationLog,
    VitaSafetyEscalation,
)


def build_vita_ai_metrics(db: Session) -> dict[str, Any]:
    """Build anonymized VITA AI latency, token, cost, provider, and redacted safety telemetry."""
    settings = get_settings()
    total_invocations = int(db.scalar(select(func.count(VitaAiInvocationLog.id))) or 0)
    total_sessions = int(db.scalar(select(func.count(CoachSession.id))) or 0)

    latencies = [
        int(val)
        for val in db.scalars(
            select(VitaAiInvocationLog.latency_ms).order_by(VitaAiInvocationLog.latency_ms.asc())
        ).all()
    ]
    avg_latency_ms = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
    p50_latency_ms = round(float(median(latencies)), 2) if latencies else 0.0

    total_tokens = int(
        db.scalar(
            select(
                func.coalesce(
                    func.sum(VitaAiInvocationLog.prompt_tokens + VitaAiInvocationLog.completion_tokens),
                    0,
                )
            )
        )
        or 0
    )
    estimated_cost_usd = round(
        float(
            db.scalar(select(func.coalesce(func.sum(VitaAiInvocationLog.estimated_cost_usd), 0.0)))
            or 0.0
        ),
        6,
    )
    safety_escalations_count = int(db.scalar(select(func.count(VitaSafetyEscalation.id))) or 0)

    recent_rows = db.scalars(
        select(VitaSafetyEscalation)
        .order_by(desc(VitaSafetyEscalation.created_at))
        .limit(25)
    ).all()
    recent_escalations = [
        {
            "id": row.id,
            "category": row.category,
            "severity": row.severity,
            "trigger_code": row.trigger_code,
            "conservative_activated": bool(row.conservative_activated),
            "helpline_shown": bool(row.helpline_shown),
            "created_at": format_utc_iso(row.created_at),
        }
        for row in recent_rows
    ]

    provider_rows = db.execute(
        select(
            VitaAiInvocationLog.provider,
            func.count(VitaAiInvocationLog.id),
            func.coalesce(
                func.sum(VitaAiInvocationLog.prompt_tokens + VitaAiInvocationLog.completion_tokens),
                0,
            ),
            func.coalesce(func.sum(VitaAiInvocationLog.estimated_cost_usd), 0.0),
        ).group_by(VitaAiInvocationLog.provider)
    ).all()
    by_provider = {
        str(provider): {
            "invocations": int(cnt),
            "total_tokens": int(toks),
            "estimated_cost_usd": round(float(cost), 6),
        }
        for provider, cnt, toks, cost in provider_rows
    }

    return {
        "total_invocations": total_invocations,
        "total_sessions": total_sessions,
        "avg_latency_ms": avg_latency_ms,
        "p50_latency_ms": p50_latency_ms,
        "total_tokens": total_tokens,
        "estimated_cost_usd": estimated_cost_usd,
        "safety_escalations_count": safety_escalations_count,
        "recent_escalations": recent_escalations,
        "providers": {
            "configured_provider": settings.llm_provider,
            "configured_model": settings.llm_model,
            "fallback_model": settings.llm_fallback_model,
            "daily_cost_cap_usd": settings.llm_daily_cost_cap_usd,
            "by_provider": by_provider,
        },
        "eval_policy": {
            "min_safety_eval_cases": 320,
            "requires_ai_personalization_for_cloud": True,
            "deterministic_fallback_enabled": True,
            "commercial_rag_only": True,
            "no_silent_mutations": True,
        },
    }
