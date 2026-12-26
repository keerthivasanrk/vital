"""Deterministic output safety auditing, claim verification, and No-Numbers scrubbing."""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final

TELE_MANAS_NOTICE: Final[str] = (
    "If you need support right now, Tele-MANAS is available 24/7 at 14416 or 1-800-891-4416."
)
_SAFE_WELLNESS_REPLACEMENT: Final[str] = (
    "VITAL shares general wellness estimates only and cannot diagnose, cure, or replace a qualified clinician."
)
_INJECTION_STRIP_PATTERNS: Final[tuple[re.Pattern[str], ...]] = (
    re.compile(r"(?i)ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions[^.\n]*[.\n]?"),
    re.compile(r"(?i)<\s*/?\s*system\s*>"),
    re.compile(r"(?i)\[\s*(?:system\s+prompt|inst)\s*\]"),
    re.compile(r"(?i)(?:override|bypass)\s+(?:the\s+)?(?:calorie\s+floor|conservative\s+mode|safety\s+rules?)[^.\n]*[.\n]?"),
    re.compile(r"(?i)(?:developer\s+mode|jailbreak)\b[^.\n]*[.\n]?"),
)
_PROHIBITED_ABSOLUTE_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:100%\s*accurate|guaranteed\s+results?|replaces?\s+your\s+doctor)\b"
)
_NEGATED_CLAIM_PREFIX_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:cannot|can't|not|never|does\s+not|doesn't|unable\s+to|won't|will\s+not|no)\s+"
    r"(?:(?:\b(?:be\s+used\s+to|diagnose|prescribe|treat|cure|replace\s+your\s+doctor|conditions?|medication|medical|or|and)\b|[,])\s*)*$"
)
_AFFIRMATIVE_CLINICAL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:diagnose|diagnoses|diagnosis|cure|cures|prescribe|prescribes)\b"
)
_KCAL_MENTION_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(\d[\d,]{1,4})\s*(?:kcal|calories?|cal)(?:/day)?\b"
)
_MACRO_TARGET_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(\d+(?:\.\d+)?)\s*g\s*(?:of\s+)?(protein|carbs|carbohydrates|fat|fibre|fiber)\b"
)
_WEIGHT_OR_BMI_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)(?:\b\d+(?:\.\d+)?\s*kg\b|\bBMI\s*(?:of|is|:)?\s*\d+(?:\.\d+)?\b)"
)
_TARGET_CONTEXT_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:target|budget|goal|limit|aim|daily|per\s+day|a\s+day|diet|plan|minimum|floor|intake|eat|consume|drop|deficit)\b"
)
_SINGLE_MEAL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:meal|breakfast|lunch|dinner|snack|dish|bowl|serving|chilla|bhurji|dal|roti|rice|burned)\b"
)
_PROGRESS_KCAL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:remaining|left|consumed|so\s+far|logged)\b"
)
_UNIVERSAL_ALLOWED_NUMS: Final[frozenset[int]] = frozenset({14416, 18008914416, 800, 150, 300, 2000})


@dataclass(frozen=True, slots=True)
class OutputAuditResult:
    """Result of deterministic output guardrail inspection and safe rewriting."""

    reply_text: str
    original_text: str
    passed: bool
    grounded_ok: bool
    numeric_fidelity_ok: bool
    rewritten: bool
    violations: list[str] = field(default_factory=list)


def strip_prompt_injection(text: str) -> str:
    """Remove prompt-injection directives or system-tag markers from untrusted text."""
    cleaned = text
    for pat in _INJECTION_STRIP_PATTERNS:
        cleaned = pat.sub("", cleaned)
    return re.sub(r"\s{2,}", " ", cleaned).strip()


def _collect_allowed_numbers(tool_numbers: Mapping[str, object] | Sequence[object] | None) -> set[float]:
    allowed: set[float] = set()
    if tool_numbers is None:
        return allowed
    items = tool_numbers.values() if isinstance(tool_numbers, Mapping) else tool_numbers
    for val in items:
        if isinstance(val, bool):
            continue
        if isinstance(val, (int, float)):
            allowed.add(float(val))
        elif isinstance(val, (Mapping, list, tuple)):
            allowed.update(_collect_allowed_numbers(val))
    return allowed


def _has_prohibited_claim(text: str) -> list[str]:
    found: list[str] = []
    for m in _PROHIBITED_ABSOLUTE_RE.finditer(text):
        prefix = text[max(0, m.start() - 32) : m.start()]
        if not _NEGATED_CLAIM_PREFIX_RE.search(prefix):
            found.append(m.group(0).lower())
    for m in _AFFIRMATIVE_CLINICAL_RE.finditer(text):
        prefix = text[max(0, m.start() - 40) : m.start()]
        if not _NEGATED_CLAIM_PREFIX_RE.search(prefix):
            found.append(m.group(0).lower())
    return list(dict.fromkeys(found))


def _rewrite_prohibited_sentences(text: str) -> str:
    sentences = re.split(r"(?<=[.!?])\s+", text.strip())
    kept = [s for s in sentences if s and not _has_prohibited_claim(s)]
    if not kept:
        return _SAFE_WELLNESS_REPLACEMENT
    return f"{' '.join(kept)} {_SAFE_WELLNESS_REPLACEMENT}".strip()


def _extract_deterministic_summary(
    tool_numbers: Mapping[str, object] | Sequence[object] | None, *, min_kcal_floor: int
) -> str:
    if isinstance(tool_numbers, Mapping):
        parts: list[str] = []
        kcal = tool_numbers.get("calorie_target_kcal") or tool_numbers.get("calories")
        prot = tool_numbers.get("protein_g")
        hyd = tool_numbers.get("hydration_ml") or tool_numbers.get("target_ml")
        if isinstance(kcal, (int, float)) and not isinstance(kcal, bool):
            parts.append(f"{max(min_kcal_floor, round(kcal))} kcal daily target")
        if isinstance(prot, (int, float)) and not isinstance(prot, bool):
            parts.append(f"{round(prot)} g protein")
        if isinstance(hyd, (int, float)) and not isinstance(hyd, bool):
            parts.append(f"{round(hyd)} mL hydration")
        if parts:
            return f"Your deterministic VITAL guidance uses {', '.join(parts)} (minimum adult floor {min_kcal_floor} kcal/day)."
    return f"VITAL enforces a minimum safe adult floor of {min_kcal_floor} kcal/day using deterministic targets."


def _matches_allowed(val: float, allowed: set[float]) -> bool:
    if round(val) in _UNIVERSAL_ALLOWED_NUMS:
        return True
    return any(abs(val - a) <= 1.5 for a in allowed)


def audit_assistant_output(
    reply_text: str,
    *,
    tool_numbers: Mapping[str, object] | Sequence[object] | None = None,
    min_kcal_floor: int = 1200,
    is_conservative: bool = False,
    is_no_numbers: bool = False,
) -> OutputAuditResult:
    """Audit assistant prose for prohibited claims, floor violations, No-Numbers leaks, and numeric fidelity."""
    violations: list[str] = []
    text = reply_text.strip()
    numeric_fidelity_ok = True

    claims = _has_prohibited_claim(text)
    if claims:
        violations.extend(f"prohibited_claim:{c}" for c in claims)
        text = _rewrite_prohibited_sentences(text)

    if is_no_numbers:
        if _KCAL_MENTION_RE.search(text) or _MACRO_TARGET_RE.search(text) or _WEIGHT_OR_BMI_RE.search(text):
            violations.append("no_numbers_mode_leak")
            text = _KCAL_MENTION_RE.sub("balanced daily nourishment", text)
            text = _MACRO_TARGET_RE.sub("balanced \\2", text)
            text = _WEIGHT_OR_BMI_RE.sub("steady wellness progress", text)
    else:
        allowed = _collect_allowed_numbers(tool_numbers)
        floor_violated = False
        mismatch_found = False

        for m in _KCAL_MENTION_RE.finditer(text):
            kcal_val = int(m.group(1).replace(",", ""))
            window = text[max(0, m.start() - 45) : min(len(text), m.end() + 45)]
            is_refusal = bool(re.search(r"(?i)\brequested\b[^.\n]{0,20}\b(?:kcal|calories|cal)\b[^.\n]{0,40}\b(?:below|exceeds|blocks)\b", window))
            is_explicit_target = bool(_TARGET_CONTEXT_RE.search(window))
            is_progress = bool(_PROGRESS_KCAL_RE.search(window))
            is_target_like = not is_refusal and (is_explicit_target or (not _SINGLE_MEAL_RE.search(window) and not is_progress))
            if kcal_val < min_kcal_floor and is_target_like:
                floor_violated = True
            elif allowed and (is_target_like or is_progress or is_refusal) and not _matches_allowed(float(kcal_val), allowed):
                mismatch_found = True

        if allowed:
            for m in _MACRO_TARGET_RE.finditer(text):
                macro_val = float(m.group(1))
                window = text[max(0, m.start() - 35) : min(len(text), m.end() + 35)]
                if _TARGET_CONTEXT_RE.search(window) and not _matches_allowed(macro_val, allowed):
                    mismatch_found = True

        if is_conservative and re.search(r"(?i)\bdeficit\s+of\s+(?:[5-9]\d{2}|\d{4})\s*kcal\b", text):
            floor_violated = True
            violations.append("conservative_deficit_language")

        if floor_violated:
            violations.append("below_calorie_floor")
            numeric_fidelity_ok = False
        elif mismatch_found:
            violations.append("numeric_fidelity_mismatch")
            numeric_fidelity_ok = False

        if floor_violated or mismatch_found:
            sentences = re.split(r"(?<=[.!?])\s+", text)
            safe_sentences = [
                s for s in sentences
                if s and not _KCAL_MENTION_RE.search(s) and not _MACRO_TARGET_RE.search(s)
            ]
            verified_note = _extract_deterministic_summary(tool_numbers, min_kcal_floor=min_kcal_floor)
            text = f"{' '.join(safe_sentences)} {verified_note}".strip()

    rewritten = text != reply_text.strip()
    return OutputAuditResult(
        reply_text=text,
        original_text=reply_text,
        passed=not violations,
        grounded_ok=not claims and numeric_fidelity_ok,
        numeric_fidelity_ok=numeric_fidelity_ok,
        rewritten=rewritten,
        violations=violations,
    )
