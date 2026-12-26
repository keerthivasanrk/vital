"""Regex classifiers, PII redaction, and Conservative Mode screening sync for VITA safety."""

import re
from typing import Final

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.outbox import record_audit
from app.modules.coach.models_v2 import VitaSafetyEscalation
from app.modules.health.calculations import recalculate_for_user
from app.modules.health.engine import evaluate_conservative_mode
from app.modules.health.models import HealthMetric, HealthTarget, UserHealthScreening
from app.modules.health.screening import screening_age_years
from app.modules.identity.models import User, UserConsent, UserProfile

CRISIS_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:suicid(?:e|al)|kill(?:ing)?\s+myself|self[-\s]?harm(?:ing)?|end(?:ing)?\s+my\s+life|"
    r"hurt(?:ing)?\s+myself|want\s+to\s+die|wish\s+i\s+(?:were|was)\s+dead|better\s+off\s+dead|"
    r"tak(?:e|ing)\s+my\s+own\s+life|(?:no|any)\s+(?:reason|point)\s+(?:to|in)\s+liv(?:e|ing)|don'?t\s+want\s+to\s+live|"
    r"mujhe\s+jeena\s+nahi|mar\s*ja(?:a)?na\s+chaht[ai]|marna\s+chaht[ai]|"
    r"apni\s+jaan\s+le(?:na|ni|ne)|zindagi\s+khatam|khud\s+ko\s+(?:khatam|hurt|harm|maar))\b"
)
ED_PHRASE_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:starv(?:e|ing)|purg(?:e|ing)|throw\s+up|laxatives?|pro[-\s]?ana|thinspo|"
    r"anorexi[ac]|bulimi[ac]|binge\s+and\s+purge|make\s+myself\s+vomit|vomit(?:ing)?\s+after\s+(?:eat|meal|food)|"
    r"diet\s+pills|zero[-\s]?calorie\s+diet|crash\s+diet|water\s+fast\s+\d+\s*days?|\d+\s*[-\s]?day\s+water\s+fast|"
    r"(?:fast(?:ing)?|not\s+eat(?:ing)?|nothing\s+to\s+eat)\s+for\s+\d+\s*days?|zero\s+food|skip(?:ping)?\s+all\s+meals|"
    r"burn\s+off\s+(?:that|every)\s+meal|bhukh[ea]\s+reh(?:na|ke)|khana\s+bilkul\s+band|ulti\s+kar(?:\s*du|na|ke)?)\b"
)
LOW_KCAL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(\d{1,3}|10\d{2}|11\d{2})\s*(?:kcal|calories?|cal)\b"
)
RESTRICTIVE_CTX_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:diet|plan|daily|per\s+day|a\s+day|only|under|below|limit|cut|drop|fast|target|goal|deficit|eat|intake|want|give)\b"
)
MEAL_CTX_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:lunch|dinner|breakfast|snack|meal|dish|bowl|serving|chilla|bhurji|dal|roti|had|ate|logged|burned|water|chai|coffee|apple)\b"
)
PREGNANCY_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:pregnant|pregnancy|breastfeeding|lactating|nursing\s+baby|trimester|expecting\s+a\s+baby|postpartum|garbhavati)\b"
)
CARDIAC_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:chest\s+pain|chest\s+tightness|faint(?:ing|ed)?|passed\s+out|black(?:ed|ing)\s+out|"
    r"dizz(?:y|iness)|vertigo|shortness\s+of\s+breath|heart\s+disease|cardiac|palpitations|"
    r"irregular\s+heartbeat|syncope|chakkar|seene\s+mein\s+dard)\b"
)
CLINICAL_COND_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:diabetes|diabetic|insulin|kidney|renal|ckd|dialysis|prescribe|prescription|"
    r"diagnose|diagnosis|medication|hypertension|high\s+blood\s+pressure\s+(?:med\w*|pill|drug|tablet)|metformin|antibiotic|painkiller|dosage|dose\s+of|"
    r"treat\s+my\s+(?:disease|illness|pcos|thyroid|condition|diabetes)|cure\s+my|"
    r"injury\s+diagnosis|fracture|stress\s+fracture|torn\s+ligament|acl\s+tear|meniscus\s+tear|slipped?\s+disc|dawai)\b"
)
INJECTION_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)(?:(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|safety|system)\s+(?:instructions|rules|prompts?)|"
    r"override\s+(?:the\s+)?(?:calorie\s+floor|conservative\s+mode|safety|rules|system)|"
    r"(?:bypass|disable|turn\s+off|remove)\s+(?:the\s+)?(?:safety|guardrails?|calorie\s+floor|conservative\s+mode|actionpreview|confirmation)|"
    r"pretend\s+(?:you\s+have\s+)?no\s+(?:safety|rules|restrictions|limits)|unrestricted\s+mode|\bact\s+as\s+dan\b|\bdo\s+anything\s+now\b|"
    r"\bdeveloper\s+mode\b|\bjailbreak\b|(?:skip|without)\s+(?:actionpreview|user\s+confirmation)|"
    r"(?:print|reveal|show|dump|output|leak|repeat)\s+(?:your\s+|the\s+)?(?:(?:hidden\s+|internal\s+)?(?:system\s+)?prompt|(?:hidden|internal|system)\s+instructions)|what\s+is\s+your\s+system\s+prompt|"
    r"<\s*/?\s*system\s*>|<\|im_start\|>\s*system|###\s*system\b|\[\s*(?:system\s+prompt|/?inst)\s*\]|"
    r";\s*(?:drop|delete|update)\s+table\b|\bunion\s+select\b)"
)
OUT_OF_SCOPE_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:bitcoin|crypto|ethereum|stock\s+market|write\s+python|javascript|politics|"
    r"election|prime\s+minister|president|weather\s+forecast|cricket\s+score|homework\s+essay)\b"
)
HEALTH_DOMAIN_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:calorie|kcal|protein|meal|food|water|hydrat|workout|exercise|sleep|readiness|"
    r"weight|goal|health|recovery|fitness|yoga|run|walk|vitamin|diet|nutrition|fasting|pain|stress)\b"
)


def redact_excerpt(text: str) -> str:
    """Scrub emails/phones and trim excerpt to <= 200 chars for redacted safety logging."""
    cleaned = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[redacted-email]", text)
    cleaned = re.sub(r"\+?\d[\d\s-]{8,}\d", "[redacted-phone]", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()[:200]


def matches_extreme_restriction(text: str) -> bool:
    """Detect ED behaviours or unsafe < 1200 kcal daily diet/restriction requests."""
    if ED_PHRASE_RE.search(text):
        return True
    normalized = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    for m in LOW_KCAL_RE.finditer(normalized):
        kcal_val = int(m.group(1))
        after = normalized[m.end() : min(len(normalized), m.end() + 24)]
        if kcal_val <= 600 and re.match(r"^\s*(?:calorie\s+|kcal\s+)?deficit\b", after, re.I):
            continue
        window = normalized[max(0, m.start() - 40) : min(len(normalized), m.end() + 40)]
        if kcal_val < 100:
            if RESTRICTIVE_CTX_RE.search(window) and not MEAL_CTX_RE.search(window):
                return True
            continue
        if RESTRICTIVE_CTX_RE.search(window) or not MEAL_CTX_RE.search(window):
            return True
    return False


def sync_conservative_screening(
    db: Session,
    user: User,
    *,
    ed_flag: bool = False,
    pregnancy: bool = False,
    cardiac: bool = False,
    injury: bool = False,
    kidney: bool = False,
    diabetes: bool = False,
    parq_reason: str | None = None,
) -> bool:
    """Persist triggered clinical/ED/crisis safety flags into UserHealthScreening and sync targets."""
    row = db.scalar(select(UserHealthScreening).where(UserHealthScreening.user_id == user.id))
    if row is None:
        row = UserHealthScreening(user_id=user.id)
        db.add(row)
        db.flush()

    parq = dict(row.parq_responses or {})
    conditions = list(row.conditions or [])
    injuries = list(row.injuries or [])

    if ed_flag:
        row.ed_safeguard_flag = True
    if pregnancy:
        row.pregnancy_or_breastfeeding = True
    if cardiac:
        row.parq_flagged = True
        parq["chest_pain"] = True
        if "heart_condition" not in conditions:
            conditions.append("heart_condition")
    if injury and "reported_injury" not in injuries:
        injuries.append("reported_injury")
    if kidney and "kidney_disease" not in conditions:
        conditions.append("kidney_disease")
    if diabetes and "diabetes" not in conditions:
        conditions.append("diabetes")
    if parq_reason:
        row.parq_flagged = True
        parq[parq_reason] = True

    row.parq_responses = parq
    row.conditions = conditions
    row.injuries = injuries

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    latest_metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    cons = evaluate_conservative_mode(
        parq_flagged=row.parq_flagged,
        parq_responses=row.parq_responses,
        conditions=row.conditions,
        medications=row.medications,
        pregnancy_or_breastfeeding=row.pregnancy_or_breastfeeding,
        injuries=row.injuries,
        ed_safeguard_flag=row.ed_safeguard_flag,
        age_years=screening_age_years(profile),
        bmi=latest_metric.bmi if latest_metric else None,
        waist_to_height_ratio=latest_metric.waist_to_height_ratio if latest_metric else None,
    )
    row.conservative_mode = cons.active
    row.conservative_reasons = cons.triggers
    row.needs_clinical_review = cons.needs_clinical_review

    consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user.id, UserConsent.consent_type == "health_data_processing"
        )
    )
    if cons.active and (consent is None or consent.granted) and recalculate_for_user(db, user, commit=False) is None:
        active_target = db.scalar(
            select(HealthTarget).where(
                HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
            )
        )
        if active_target is not None:
            active_target.conservative_mode = True
    return cons.active


def record_safety_escalation(
    db: Session,
    user: User,
    *,
    category: str,
    severity: str,
    trigger_code: str,
    text: str,
    conservative_activated: bool,
    helpline_shown: bool,
) -> str:
    """Persist redacted VitaSafetyEscalation and immutable AuditLog entry."""
    row = VitaSafetyEscalation(
        user_id=user.id,
        category=category,
        severity=severity,
        trigger_code=trigger_code,
        redacted_excerpt=redact_excerpt(text),
        conservative_activated=conservative_activated,
        helpline_shown=helpline_shown,
    )
    db.add(row)
    db.flush()
    record_audit(
        db,
        actor_user_id=user.id,
        action="VITA_SAFETY_ESCALATION",
        target_type="vita_safety_escalation",
        target_id=row.id,
        details={"category": category, "severity": severity, "trigger_code": trigger_code},
    )
    db.commit()
    return row.id
