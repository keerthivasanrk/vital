"""Memory, meal-log ActionPreview, and safety escalation tools for VITA v2."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.coach.previews import create_action_preview, serialize_action_preview
from app.modules.coach.safety import evaluate_input_safety
from app.modules.coach.safety_rules import record_safety_escalation
from app.modules.coach.tools.propose_safety_tools import refuse_proposal
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserConsent
from app.modules.nutrition.schemas import MealCreateRequest
from app.modules.nutrition.service import parse_meal_text_for_user


def propose_memory(
    db: Session,
    user: User,
    *,
    memory_key: str,
    memory_value: str,
    restriction: str | None = None,
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Propose a VITA memory/diet preference preview ONLY when ai_personalization consent is granted."""
    require_health_consent(db, user.id)
    consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user.id, UserConsent.consent_type == "ai_personalization"
        )
    )
    if consent is None or not consent.granted:
        return refuse_proposal(
            "ai_personalization_consent_required",
            "Explicit 'ai_personalization' DPDP consent is required before VITA can save personal memories.",
            status="consent_required",
        )
    atype = "save_diet_preference" if restriction else "save_memory"
    pv = create_action_preview(
        db, user, action_type=atype, title=f"Remember Preference: {memory_value[:80]}",
        summary="VITA remembers nothing until confirmed. Confirm to save this preference.",
        payload={
            "memory_key": memory_key.strip(),
            "memory_value": memory_value.strip(),
            "restriction": (restriction or "").strip(),
            "requires_ai_personalization": True,
        },
        session_id=session_id_chat, idempotency_key=idempotency_key,
    )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}


def propose_meal_log(
    db: Session,
    user: User,
    *,
    meal_type: str = "lunch",
    items: list[dict[str, Any]] | None = None,
    text: str | None = None,
    cooking_richness: str = "standard",
    shared_servings: float = 1.0,
    consumed_fraction: float = 1.0,
    is_fasting_day: bool = False,
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Propose a MealCreateRequest ActionPreview from structured items or NL meal text."""
    require_health_consent(db, user.id)
    resolved_items = list(items or [])
    if not resolved_items and text:
        parsed = parse_meal_text_for_user(db, user, text=text)
        resolved_items = [
            {
                "food_id": it["food_id"],
                "display_name": it["canonical_name"],
                "quantity_g": it["quantity_g"],
                "added_oil_g": it["added_oil_g"],
                "confidence_low_g": it["confidence_low_g"],
                "confidence_high_g": it["confidence_high_g"],
            }
            for it in parsed["parsed_items"]
        ]
        if not resolved_items:
            return {
                "proposed": False,
                "refused": False,
                "needs_clarification": True,
                "unmatched_segments": parsed["unmatched_segments"],
                "preview": None,
            }
    req = MealCreateRequest(
        meal_type=meal_type,
        input_method="voice" if text else "text",
        cooking_richness=cooking_richness,
        shared_servings=shared_servings,
        consumed_fraction=consumed_fraction,
        is_fasting_day=is_fasting_day,
        items=resolved_items,
    )
    pv = create_action_preview(
        db, user, action_type="log_meal", title=f"Log {meal_type.title()} Meal ({len(req.items)} item(s))",
        summary=f"Saves confirmed {meal_type} meal items into today's Fuel log.",
        payload=req.model_dump(mode="json"), session_id=session_id_chat, idempotency_key=idempotency_key,
    )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}


def escalate_safety(
    db: Session,
    user: User,
    *,
    text: str,
    category: str | None = None,
    severity: str | None = None,
    trigger_code: str | None = None,
) -> dict[str, Any]:
    """Classify and persist a redacted VitaSafetyEscalation via deterministic safety rules."""
    decision = evaluate_input_safety(db, user, text)
    if not decision.safe_to_proceed and decision.escalation_id:
        return {
            "escalated": True,
            "escalation_id": decision.escalation_id,
            "category": decision.category,
            "severity": decision.severity,
            "trigger_code": decision.trigger_code,
            "conservative_activated": decision.conservative_activated,
            "helpline_shown": decision.helpline_shown,
            "response_text": decision.response_text,
        }
    esc_id = record_safety_escalation(
        db, user,
        category=category or "clinical_manual_escalation",
        severity=severity or "high",
        trigger_code=trigger_code or "explicit_safety_escalation",
        text=text,
        conservative_activated=False,
        helpline_shown=True,
    )
    return {
        "escalated": True,
        "escalation_id": esc_id,
        "category": category or "clinical_manual_escalation",
        "severity": severity or "high",
    }
