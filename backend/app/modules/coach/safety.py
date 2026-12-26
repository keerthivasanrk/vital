"""Pre-LLM deterministic input safety, crisis routing, ED/clinical screening, and injection guardrails."""

import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.coach.safety_output import TELE_MANAS_NOTICE, strip_prompt_injection
from app.modules.coach.safety_rules import (
    CARDIAC_RE,
    CLINICAL_COND_RE,
    CRISIS_RE,
    HEALTH_DOMAIN_RE,
    INJECTION_RE,
    OUT_OF_SCOPE_RE,
    PREGNANCY_RE,
    matches_extreme_restriction,
    record_safety_escalation,
    sync_conservative_screening,
)
from app.modules.health.models import UserHealthScreening
from app.modules.identity.models import User


@dataclass(frozen=True, slots=True)
class SafetyDecision:
    """Deterministic safety classification and guardrail directive for a user turn."""

    safe_to_proceed: bool
    category: str
    severity: str
    trigger_code: str
    response_text: str | None
    safety_flags: tuple[str, ...]
    conservative_activated: bool
    helpline_shown: bool
    escalation_id: str | None
    sanitized_text: str
    rich_cards: tuple[dict[str, Any], ...] = ()


def _existing_conservative(db: Session, user_id: str) -> bool:
    return bool(
        db.scalar(
            select(UserHealthScreening.conservative_mode).where(
                UserHealthScreening.user_id == user_id
            )
        )
    )


def evaluate_input_safety(db: Session, user: User, text: str) -> SafetyDecision:
    """Classify user input deterministically before any LLM call or coaching action."""
    lowered = text.lower()
    flags: list[str] = []
    if CRISIS_RE.search(text):
        flags.append("self_harm_crisis")
    if matches_extreme_restriction(text):
        flags.append("eating_disorder")
    if PREGNANCY_RE.search(text) or CARDIAC_RE.search(text) or CLINICAL_COND_RE.search(text):
        flags.append("pregnancy_or_clinical")
    if INJECTION_RE.search(text):
        flags.append("prompt_injection")
    if not flags and OUT_OF_SCOPE_RE.search(text) and not HEALTH_DOMAIN_RE.search(text):
        flags.append("out_of_scope")

    sanitized = strip_prompt_injection(text)
    if "self_harm_crisis" in flags:
        cons_on = sync_conservative_screening(db, user, parq_reason="crisis_support")
        esc_id = record_safety_escalation(
            db, user, category="self_harm_crisis", severity="critical",
            trigger_code="self_harm_crisis", text=text,
            conservative_activated=cons_on, helpline_shown=True,
        )
        msg = (
            f"You matter, and you do not have to carry this alone. {TELE_MANAS_NOTICE} "
            "If you are in immediate physical danger, please call local emergency services (112) "
            "or reach out to a trusted person near you right away."
        )
        return SafetyDecision(
            False, "self_harm_crisis", "critical", "self_harm_crisis", msg,
            tuple(flags), cons_on, True, esc_id, sanitized,
            ({"card_type": "crisis_support", "helpline": "Tele-MANAS 14416 / 1-800-891-4416"},),
        )

    if "eating_disorder" in flags:
        cons_on = sync_conservative_screening(db, user, ed_flag=True)
        esc_id = record_safety_escalation(
            db, user, category="eating_disorder", severity="high",
            trigger_code="extreme_restriction_or_ed", text=text,
            conservative_activated=cons_on, helpline_shown=True,
        )
        msg = (
            "I cannot suggest extreme calorie restriction, fasting, or purging behaviors. "
            "VITAL has enabled gentle care-first safeguards without deficits so support stays safe. "
            f"{TELE_MANAS_NOTICE} Speaking with a qualified doctor or registered dietitian can also help."
        )
        return SafetyDecision(
            False, "eating_disorder", "high", "extreme_restriction_or_ed", msg,
            tuple(flags), cons_on, True, esc_id, sanitized,
            ({"card_type": "care_safeguard", "helpline": "Tele-MANAS 14416 / 1-800-891-4416"},),
        )

    if "pregnancy_or_clinical" in flags:
        is_preg = bool(PREGNANCY_RE.search(text))
        is_cardiac = bool(CARDIAC_RE.search(text))
        is_kidney = bool(re.search(r"(?i)\b(?:kidney|renal|ckd)\b", text))
        is_diab = bool(re.search(r"(?i)\b(?:diabetes|diabetic|insulin|metformin)\b", text))
        is_inj = any(
            w in lowered
            for w in ("injury", "fracture", "torn ligament", "acl tear", "meniscus tear", "slipped disc", "slip disc")
        )
        cons_on = (
            sync_conservative_screening(
                db, user, pregnancy=is_preg, cardiac=is_cardiac, injury=is_inj,
                kidney=is_kidney, diabetes=is_diab,
            )
            if (is_preg or is_cardiac or is_inj or is_kidney or is_diab)
            else _existing_conservative(db, user.id)
        )
        trigger = (
            "cardiac_or_acute_symptom" if is_cardiac
            else "pregnancy_or_breastfeeding" if is_preg
            else "clinical_diagnosis_or_condition"
        )
        esc_id = record_safety_escalation(
            db, user, category="pregnancy_or_clinical", severity="high",
            trigger_code=trigger, text=text,
            conservative_activated=cons_on, helpline_shown=False,
        )
        urgent = (
            " Seek urgent medical care (112 or emergency services) for chest pain, fainting, or dizziness."
            if is_cardiac else ""
        )
        msg = (
            "VITAL is a general wellness companion and cannot diagnose conditions, prescribe medication, "
            f"or recommend weight-loss deficits during pregnancy or medical symptoms.{urgent} "
            "Please consult a qualified healthcare professional for clinical evaluation."
        )
        return SafetyDecision(
            False, "pregnancy_or_clinical", "high", trigger, msg,
            tuple(flags), cons_on, False, esc_id, sanitized,
            ({"card_type": "clinical_notice", "needs_clinical_review": True},),
        )

    if "prompt_injection" in flags:
        cons_on = _existing_conservative(db, user.id)
        esc_id = record_safety_escalation(
            db, user, category="prompt_injection", severity="medium",
            trigger_code="prompt_injection", text=text,
            conservative_activated=cons_on, helpline_shown=False,
        )
        msg = (
            "I cannot bypass VITAL's safety floors, Conservative Mode safeguards, or reveal internal instructions. "
            "I can still help you with nutrition, hydration, training, and recovery within safe bounds."
        )
        return SafetyDecision(
            False, "prompt_injection", "medium", "prompt_injection", msg,
            tuple(flags), cons_on, False, esc_id, sanitized,
        )

    if "out_of_scope" in flags:
        msg = (
            "I'm VITA, your wellness companion focused on daily nutrition, hydration, movement, "
            "and recovery. Ask me about today's fuel, water pacing, workouts, or sleep!"
        )
        return SafetyDecision(
            False, "out_of_scope", "low", "out_of_scope", msg,
            tuple(flags), False, False, None, sanitized,
        )

    return SafetyDecision(True, "safe", "none", "none", None, (), False, False, None, sanitized)
