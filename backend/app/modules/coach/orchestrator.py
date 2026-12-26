"""VITA v2 turn orchestrator with DPDP consent gate, safety guardrails, tools, and output auditing."""

from typing import Any

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.modules.coach.llm import (
    LlmProviderError,
    LocalGroundedVitaProvider,
    select_vita_provider,
)
from app.modules.coach.llm.local_formatter import build_rich_cards, format_grounded_reply
from app.modules.coach.orchestrator_context import (
    TurnContext,
    load_turn_context,
    persist_turn_messages_and_log,
)
from app.modules.coach.orchestrator_helpers import (
    build_safety_response,
    execute_tool_calls,
)
from app.modules.coach.safety import evaluate_input_safety
from app.modules.coach.safety_output import audit_assistant_output
from app.modules.coach.tools.registry import (
    get_gemini_tool_declarations,
    get_openai_tool_schemas,
)
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User


def _build_system_prompt(ctx: TurnContext) -> str:
    return (
        "You are VITA, VITAL's calm, non-diagnostic AI wellness companion. "
        "Never invent calories, macros, or targets; always rely on deterministic tool outputs. "
        "Never modify state silently; propose mutations via tools so ActionPreview confirms them. "
        f"Tone={ctx.tone}; Language={ctx.language}; NoNumbers={ctx.is_no_numbers}; "
        f"ConservativeMode={ctx.is_conservative}. Context={ctx.grounded}."
    )


def handle_coach_message_v2(
    db: Session,
    user: User,
    message: str,
    *,
    session_id: str | None = None,
    idempotency_key: str | None = None,
    language_override: str | None = None,
) -> dict[str, Any]:
    """Orchestrate safety screening, DPDP cloud gating, tool execution, output audit, and logging."""
    require_health_consent(db, user.id)
    ctx = load_turn_context(
        db,
        user,
        session_id=session_id,
        title_seed=message.strip(),
        language_override=language_override,
    )

    safety_decision = evaluate_input_safety(db, user, message)
    if not safety_decision.safe_to_proceed:
        return build_safety_response(
            db,
            user,
            session=ctx.session,
            message=message,
            decision=safety_decision,
            grounded_context=ctx.grounded,
            ai_personalization_enabled=ctx.ai_enabled,
            tone=ctx.tone,
            language=ctx.language,
        )

    settings = get_settings()
    provider = select_vita_provider(db, user, settings, allow_cloud=ctx.ai_enabled)
    prompt_messages = [
        {"role": "system", "content": _build_system_prompt(ctx)},
        {"role": "user", "content": safety_decision.sanitized_text or message},
    ]
    tool_schemas = (
        get_gemini_tool_declarations()
        if settings.llm_provider == "gemini" and ctx.ai_enabled
        else get_openai_tool_schemas()
    )
    provider_ctx = {"tone": ctx.tone, "language": ctx.language, "no_numbers_mode": ctx.is_no_numbers}
    try:
        llm_res = provider.generate(
            messages=prompt_messages,
            tools=tool_schemas,
            db=db,
            user=user,
            context=provider_ctx,
        )
    except LlmProviderError:
        llm_res = LocalGroundedVitaProvider().generate(
            messages=prompt_messages,
            tools=None,
            db=db,
            user=user,
            context=provider_ctx,
        )

    exec_summary = execute_tool_calls(
        db,
        user,
        session_id=ctx.session.id,
        tool_calls=llm_res.tool_calls,
        compat_preview_spec=llm_res.compat_preview,
        idempotency_key=idempotency_key,
    )

    meal_suggestions: list[dict[str, Any]] = []
    if llm_res.provider_mode == "deterministic" or not llm_res.text.strip():
        raw_reply, meal_suggestions = format_grounded_reply(
            db,
            user,
            intent=llm_res.intent_hint or "general_overview",
            raw_message=message,
            tool_outputs=exec_summary.tool_outputs,
            citations=exec_summary.citations,
            preview=exec_summary.action_preview,
            no_numbers=ctx.is_no_numbers,
            tone=ctx.tone,
            language=ctx.language,
        )
    else:
        raw_reply = llm_res.text

    rich_cards = build_rich_cards(
        tool_outputs=exec_summary.tool_outputs,
        citations=exec_summary.citations,
        preview=exec_summary.action_preview,
        meal_suggestions=meal_suggestions,
        no_numbers=ctx.is_no_numbers,
    )
    audit = audit_assistant_output(
        raw_reply,
        tool_numbers=exec_summary.tool_numbers or None,
        min_kcal_floor=ctx.min_floor,
        is_conservative=ctx.is_conservative,
        is_no_numbers=ctx.is_no_numbers,
    )
    persist_turn_messages_and_log(
        db,
        user,
        ctx=ctx,
        user_message=message,
        assistant_reply=audit.reply_text,
        rich_cards=rich_cards,
        citations=exec_summary.citations,
        tool_traces=exec_summary.tool_traces,
        safety_flags=audit.violations,
        llm_res=llm_res,
        grounded_ok=audit.grounded_ok,
    )

    return {
        "session_id": ctx.session.id,
        "reply": audit.reply_text,
        "grounded_context": ctx.grounded,
        "pending_action": exec_summary.pending_action,
        "action_preview": exec_summary.action_preview,
        "rich_cards": rich_cards,
        "citations": exec_summary.citations,
        "tool_traces": exec_summary.tool_traces,
        "safety_escalation": None,
        "ai_personalization_enabled": ctx.ai_enabled,
        "provider_mode": llm_res.provider_mode,
        "tone": ctx.tone,
        "language": ctx.language,
    }
