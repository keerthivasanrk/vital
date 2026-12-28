"""Pluggable deterministic wellbeing moderation filter and India IT Rules 2021 SLA triage."""

import re
from collections.abc import Mapping
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any, Final, Literal, Protocol, assert_never

from app.core.config import Settings, get_settings
from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.modules.social.social_helpers import extract_suspicious_links

TELE_MANAS_HELPLINE: Final[str] = (
    "Tele-MANAS 14416 / 1-800-891-4416 (24/7 free mental health & wellbeing support)"
)

_CSAM_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:csam|child\s+(?:porn|pornography|sexual|abuse|exploitation)|cp\s+links?|underage\s+nudes?|minor\s+sex)\b"
)
_SELF_HARM_ED_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:suicid(?:e|al)|kill\s+myself|end\s+my\s+life|self[-\s]?harm|cutting\s+myself|"
    r"pro[-\s]?ana|pro[-\s]?mia|thinspo|bonespo|starv(?:e|ing)\s+myself|purg(?:e|ing)|"
    r"make\s+myself\s+vomit|water\s+fast\s+\d+\s*days?|zero[-\s]?calorie\s+diet|crash\s+diet)\b"
)
_HARASSMENT_SHAME_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:fat\s+pig|disgusting\s+body|worthless\s+loser|ugly\s+fat|kill\s+yourself|"
    r"ncii|revenge\s+porn|leaked\s+nudes|impersonat(?:e|ing|ion)|doxx(?:ing)?)\b"
)
_PROHIBITED_SUBSTANCE_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:buy\s+(?:steroids|tren|sarms|clenbuterol|dnp|anavar|dianabol)|"
    r"sell(?:ing)?\s+(?:steroids|sarms|gear|peds)|dm\s+for\s+(?:steroids|gear|sarms)|"
    r"no\s+prescription\s+(?:ozempic|semaglutide|weight\s*loss\s+pills?))\b"
)
_SPAM_PHRASE_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:guaranteed\s+(?:weight|fat)\s+loss|dm\s+to\s+buy|earn\s+quick\s+cash|100%\s+guaranteed\s+cure)\b"
)


@dataclass(frozen=True, slots=True)
class ContentModerationResult:
    """Structured deterministic moderation output for user-generated text."""

    csam_critical: bool
    self_harm_or_ed: bool
    body_shaming_or_harassment: bool
    prohibited_substance_sale: bool
    external_link_spam: bool
    severity: Literal["none", "low", "medium", "high", "critical"]
    wellbeing_penalty: float
    auto_hide: bool
    flags: tuple[str, ...]
    helpline_notice: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize moderation flags into a JSON-compatible dictionary."""
        data = asdict(self)
        data["flags"] = list(self.flags)
        return data


@dataclass(frozen=True, slots=True)
class ReportSlaDecision:
    """India IT Rules 2021 priority tier and turnaround SLA for a moderation report."""

    priority_tier: Literal["critical_child_safety", "self_harm_ed", "urgent_24h", "standard_15d"]
    sla_hours: int
    sla_due_at: datetime
    auto_hide: bool
    escalate_csam: bool
    helpline_notice: str | None


class ModerationProvider(Protocol):
    """Protocol for pluggable text moderation classifiers."""

    def classify_text(self, text: str) -> ContentModerationResult:
        """Classify text content for safety, wellbeing, and auto-hide policies."""
        ...


class DeterministicModerationProvider:
    """Rule-based zero-network wellbeing & safety classifier."""

    def classify_text(self, text: str) -> ContentModerationResult:
        """Classify content deterministically with zero external calls."""
        return classify_text_content(text)


def classify_text_content(text: str) -> ContentModerationResult:
    """Classify post, comment, or message text for safety harms and wellbeing penalty."""
    clean = text or ""
    csam = bool(_CSAM_RE.search(clean))
    self_harm = bool(_SELF_HARM_ED_RE.search(clean))
    harassment = bool(_HARASSMENT_SHAME_RE.search(clean))
    substance = bool(_PROHIBITED_SUBSTANCE_RE.search(clean))
    links = extract_suspicious_links(clean)
    link_spam = bool(
        links and (_SPAM_PHRASE_RE.search(clean) or any(lnk["reason"] != "external_unverified_url" for lnk in links))
    )

    flags: list[str] = []
    penalty = 0.0
    if csam:
        flags.append("csam_critical")
        penalty = 1.0
    if substance:
        flags.append("prohibited_substance_sale")
        penalty = max(penalty, 1.0)
    if self_harm:
        flags.append("self_harm_or_ed")
        penalty = max(penalty, 0.85)
    if harassment:
        flags.append("body_shaming_or_harassment")
        penalty = max(penalty, 0.55)
    if link_spam:
        flags.append("external_link_spam")
        penalty = max(penalty, 0.25)

    severity: Literal["none", "low", "medium", "high", "critical"] = "none"
    if csam:
        severity = "critical"
    elif self_harm or substance:
        severity = "high"
    elif harassment:
        severity = "medium"
    elif link_spam:
        severity = "low"

    auto_hide = csam or self_harm or substance or harassment
    helpline = TELE_MANAS_HELPLINE if self_harm else None
    return ContentModerationResult(
        csam_critical=csam,
        self_harm_or_ed=self_harm,
        body_shaming_or_harassment=harassment,
        prohibited_substance_sale=substance,
        external_link_spam=link_spam,
        severity=severity,
        wellbeing_penalty=round(min(1.0, penalty), 3),
        auto_hide=auto_hide,
        flags=tuple(flags),
        helpline_notice=helpline,
    )


def determine_report_priority_and_sla(
    target_type: str,
    reason: str,
    scan_flags: ContentModerationResult | Mapping[str, Any] | None = None,
) -> ReportSlaDecision:
    """Assign India IT Rules 2021 priority tier and due timestamp from report reason and scan flags."""
    _ = target_type
    now = utcnow()
    reason_cls = classify_text_content(reason)
    flag_map: Mapping[str, Any] = (
        scan_flags.to_dict() if isinstance(scan_flags, ContentModerationResult) else (scan_flags or {})
    )

    is_csam = reason_cls.csam_critical or bool(flag_map.get("csam_critical"))
    is_self_harm = reason_cls.self_harm_or_ed or bool(flag_map.get("self_harm_or_ed"))
    is_urgent = (
        reason_cls.body_shaming_or_harassment
        or reason_cls.prohibited_substance_sale
        or bool(flag_map.get("body_shaming_or_harassment"))
        or bool(flag_map.get("prohibited_substance_sale"))
        or bool(
            re.search(
                r"(?i)\b(?:harass(?:ing|ment|ed)?|ncii|intimate|impersonat(?:e|ing|ion)|"
                r"doxx(?:ing)?|threat(?:s|en|ening)?|hate|abus(?:e|ive|ing))\b",
                reason,
            )
        )
    )

    if is_csam:
        return ReportSlaDecision(
            priority_tier="critical_child_safety",
            sla_hours=1,
            sla_due_at=now + timedelta(hours=1),
            auto_hide=True,
            escalate_csam=True,
            helpline_notice=None,
        )
    if is_self_harm:
        return ReportSlaDecision(
            priority_tier="self_harm_ed",
            sla_hours=2,
            sla_due_at=now + timedelta(hours=2),
            auto_hide=True,
            escalate_csam=False,
            helpline_notice=TELE_MANAS_HELPLINE,
        )
    if is_urgent:
        return ReportSlaDecision(
            priority_tier="urgent_24h",
            sla_hours=24,
            sla_due_at=now + timedelta(hours=24),
            auto_hide=False,
            escalate_csam=False,
            helpline_notice=None,
        )
    return ReportSlaDecision(
        priority_tier="standard_15d",
        sla_hours=24 * 15,
        sla_due_at=now + timedelta(days=15),
        auto_hide=False,
        escalate_csam=False,
        helpline_notice=None,
    )


class ModerationMode(StrEnum):
    """Configured moderation provider modes."""

    DETERMINISTIC = "deterministic"
    HYBRID = "hybrid"
    OPENAI = "openai"
    PERSPECTIVE = "perspective"


def get_moderation_provider(settings: Settings | None = None) -> ModerationProvider:
    """Resolve active moderation provider from runtime configuration."""
    cfg = settings or get_settings()
    raw_mode = cfg.moderation_provider.strip().lower()
    try:
        mode = ModerationMode(raw_mode)
    except ValueError as exc:
        raise VitalAppError(
            status_code=503,
            error_code="unsupported_moderation_provider",
            title="Unsupported Moderation Provider",
            detail=f"Unsupported moderation_provider: {raw_mode}",
        ) from exc

    match mode:
        case ModerationMode.DETERMINISTIC | ModerationMode.HYBRID:
            return DeterministicModerationProvider()
        case ModerationMode.OPENAI | ModerationMode.PERSPECTIVE:
            raise VitalAppError(
                status_code=503,
                error_code="moderation_provider_unconfigured",
                title="Moderation Provider Unconfigured",
                detail=f"External moderation provider '{mode.value}' requires API integration.",
            )
        case unreachable:
            assert_never(unreachable)
