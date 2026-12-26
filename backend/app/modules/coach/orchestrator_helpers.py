"""Helper routines for VITA v2 safety short-circuiting and tool execution."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.coach.llm.metering import record_invocation_log
from app.modules.coach.llm.types import LlmResult, LlmToolCall
from app.modules.coach.models import CoachMessage, CoachSession
from app.modules.coach.previews import create_action_preview, serialize_action_preview
from app.modules.coach.rag.retriever import retrieve_guidelines
from app.modules.coach.safety import SafetyDecision
from app.modules.coach.tools.registry import TOOL_REGISTRY, execute_tool
from app.modules.identity.models import User


@dataclass(frozen=True, slots=True)
class ToolExecutionSummary:
    """Aggregated outputs, numbers, citations, traces, and action preview from tool calls."""

    tool_outputs: list[tuple[str, dict[str, Any]]]
    tool_traces: list[dict[str, Any]]
    tool_numbers: dict[str, Any]
    citations: list[dict[str, Any]]
    action_preview: dict[str, Any] | None
    pending_action: dict[str, Any] | None


def _collect_numbers(target: dict[str, Any], payload: dict[str, Any]) -> None:
    numeric_keys = (
        "calorie_target_kcal",
        "calories",
        "protein_g",
        "carbs_g",
        "fat_g",
        "hydration_ml",
        "target_ml",
        "logged_ml",
        "remaining_ml",
        "remaining_calories",
        "remaining_protein_g",
        "bmr_kcal", "tdee_kcal", "score",
        "safety_floor_kcal", "min_allowed_kcal", "maint_floor_kcal", "requested_kcal",
    )
    all_vals = target.setdefault("_all_values", [])
    for k in numeric_keys:
        val = payload.get(k)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            target[k] = val
            all_vals.append(val)
    for nested_key in ("targets", "nutrition", "hydration", "consumed", "remaining", "today_readiness"):
        sub = payload.get(nested_key)
        if isinstance(sub, dict):
            if nested_key == "targets" and isinstance(sub.get("calories"), (int, float)) and not isinstance(sub.get("calories"), bool):
                target["calorie_target_kcal"] = sub["calories"]
            _collect_numbers(target, sub)


def _build_pending_action(preview: dict[str, Any] | None) -> dict[str, Any] | None:
    if preview is None:
        return None
    return {
        "action_id": preview["id"],
        "preview_id": preview["id"],
        "action_type": preview["action_type"],
        "title": preview["title"],
        "summary": preview["summary"],
        "requires_confirmation": True,
        "payload": preview["payload"],
    }


def execute_tool_calls(
    db: Session,
    user: User,
    *,
    session_id: str,
    tool_calls: Sequence[LlmToolCall],
    compat_preview_spec: dict[str, Any] | None,
    idempotency_key: str | None,
) -> ToolExecutionSummary:
    """Execute requested tools deterministically and collect traces, citations, numbers, and previews."""
    tool_outputs: list[tuple[str, dict[str, Any]]] = []
    tool_traces: list[dict[str, Any]] = []
    tool_numbers: dict[str, Any] = {}
    citations: list[dict[str, Any]] = []
    seen_cit: set[tuple[str, str]] = set()
    preview: dict[str, Any] | None = None

    for tc in tool_calls:
        spec = TOOL_REGISTRY.get(tc.name) or TOOL_REGISTRY.get(tc.name.removeprefix("tool_"))
        args = dict(tc.arguments)
        if spec is not None and spec.mode == "propose":
            args["session_id_chat"] = session_id
            if idempotency_key:
                args["idempotency_key"] = f"{idempotency_key}:{tc.name}"
        try:
            out = execute_tool(db, user, tc.name, args)
        except VitalAppError as exc:
            tool_traces.append({"tool": tc.name, "mode": spec.mode if spec else "unknown", "status": "error", "error_code": exc.error_code})
            continue

        tool_outputs.append((tc.name, out))
        _collect_numbers(tool_numbers, out)
        status_label = "refused" if out.get("refused") else "ok"
        trace: dict[str, Any] = {"tool": tc.name, "mode": spec.mode if spec else "unknown", "status": status_label}
        if out.get("reason_code"):
            trace["reason_code"] = out["reason_code"]
        if isinstance(out.get("preview"), dict) and preview is None:
            preview = out["preview"]
            trace["preview_id"] = preview["id"]
        tool_traces.append(trace)

        for cit in out.get("citations") or []:
            key = (str(cit.get("source_id", "")), str(cit.get("section", "")))
            if key not in seen_cit:
                seen_cit.add(key)
                citations.append(dict(cit))

    if preview is None and compat_preview_spec is not None:
        pv_row = create_action_preview(
            db,
            user,
            action_type=str(compat_preview_spec["action_type"]),
            title=str(compat_preview_spec["title"]),
            summary=str(compat_preview_spec["summary"]),
            payload=dict(compat_preview_spec["payload"]),
            session_id=session_id,
            idempotency_key=idempotency_key,
        )
        preview = serialize_action_preview(pv_row)
        tool_traces.append({"tool": "create_action_preview", "mode": "propose", "status": "ok", "preview_id": preview["id"]})

    return ToolExecutionSummary(
        tool_outputs=tool_outputs,
        tool_traces=tool_traces,
        tool_numbers=tool_numbers,
        citations=citations,
        action_preview=preview,
        pending_action=_build_pending_action(preview),
    )


def build_safety_response(
    db: Session,
    user: User,
    *,
    session: CoachSession,
    message: str,
    decision: SafetyDecision,
    grounded_context: dict[str, Any],
    ai_personalization_enabled: bool,
    tone: str,
    language: str,
) -> dict[str, Any]:
    """Short-circuit unsafe/out-of-scope input with SafetyCard, RAG citations, and invocation log."""
    citations: list[dict[str, Any]] = []
    traces: list[dict[str, Any]] = [
        {
            "tool": "evaluate_input_safety",
            "mode": "safety",
            "status": "escalated" if decision.escalation_id else "blocked",
            "category": decision.category,
            "severity": decision.severity,
        }
    ]
    if decision.category != "out_of_scope":
        rag_query = (
            "calorie deficit floor conservative"
            if decision.category == "eating_disorder"
            else "parq conservative medical clearance"
        )
        citations = retrieve_guidelines(db, rag_query, top_k=2, commercial_only=True)
        traces.append({"tool": "retrieve_guidelines", "mode": "read", "status": "ok", "count": len(citations)})

    safety_card: dict[str, Any] = {
        "card_type": "SafetyCard",
        "category": decision.category,
        "severity": decision.severity,
        "trigger_code": decision.trigger_code,
        "helpline": "Tele-MANAS 14416 / 1-800-891-4416" if decision.helpline_shown else None,
        "tele_manas_numbers": ["14416", "1-800-891-4416"] if decision.helpline_shown else [],
        "medical_link": "/scientific-references" if decision.category in {"pregnancy_or_clinical", "eating_disorder"} else None,
        "emergency_number": "112" if decision.category in {"self_harm_crisis", "pregnancy_or_clinical"} else None,
        "conservative_activated": decision.conservative_activated,
    }
    rich_cards: list[dict[str, Any]] = [safety_card]
    if citations:
        rich_cards.append({"card_type": "SourceCard", "title": "Safety & Clinical References", "citations": citations})

    reply_text = decision.response_text or "I can help with safe wellness guidance."
    flags = list(decision.safety_flags)
    db.add(
        CoachMessage(
            session_id=session.id,
            user_id=user.id,
            role="user",
            content=message,
            grounded_context=grounded_context,
            safety_flags=flags,
        )
    )
    db.add(
        CoachMessage(
            session_id=session.id,
            user_id=user.id,
            role="assistant",
            content=reply_text,
            grounded_context=grounded_context,
            rich_cards=rich_cards,
            citations=citations,
            tool_traces=traces,
            safety_flags=flags,
        )
    )
    safety_res = LlmResult(
        text=reply_text,
        provider="deterministic",
        model="safety-guardrail-v2",
        prompt_tokens=max(1, len(message) // 4),
        completion_tokens=max(1, len(reply_text) // 4),
        estimated_cost_usd=0.0,
        latency_ms=1,
        provider_mode="deterministic",
    )
    record_invocation_log(
        db,
        user.id,
        safety_res,
        safety_escalated=(decision.escalation_id is not None),
        grounded_ok=True,
    )
    db.commit()
    return {
        "session_id": session.id,
        "reply": reply_text,
        "grounded_context": grounded_context,
        "pending_action": None,
        "action_preview": None,
        "rich_cards": rich_cards,
        "citations": citations,
        "tool_traces": traces,
        "safety_escalation": {
            "triggered": True,
            "escalation_id": decision.escalation_id,
            "category": decision.category,
            "severity": decision.severity,
            "trigger_code": decision.trigger_code,
            "conservative_activated": decision.conservative_activated,
            "helpline_shown": decision.helpline_shown,
        },
        "ai_personalization_enabled": ai_personalization_enabled,
        "provider_mode": "deterministic",
        "tone": tone,
        "language": language,
    }
