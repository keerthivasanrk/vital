"""Photo Assist portion-tier estimation and transient evidence disposal."""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Final

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.outbox import record_audit
from app.core.storage import storage
from app.modules.nutrition.calculator import estimate_portion_with_range
from app.modules.nutrition.densities import (
    DEFAULT_FOOD_DENSITY_G_PER_ML,
    HOUSEHOLD_UTENSIL_PRESETS,
)
from app.modules.verification.models import ActivityEvidence, VerificationResult

_TIER_CONFIG: Final[dict[str, tuple[str, float]]] = {
    "small": ("small_portion", 0.72),
    "small_portion": ("small_portion", 0.72),
    "medium": ("standard_portion", 1.00),
    "standard": ("standard_portion", 1.00),
    "standard_portion": ("standard_portion", 1.00),
    "large": ("generous_portion", 1.25),
    "generous": ("generous_portion", 1.25),
    "generous_portion": ("generous_portion", 1.25),
}


@dataclass(frozen=True, slots=True)
class PortionTierEstimate:
    """Calibrated portion estimate with tier classification and bounding interval."""

    low_g: float
    est_g: float
    high_g: float
    tier_label: str
    utensil_ml: float
    effective_fill_ratio: float


def estimate_portion_with_tier(
    density_g_per_ml: float,
    utensil_preset: str,
    fill_ratio: float,
    detected_tier: str,
    personalized_g: float | None = None,
    custom_utensils: Mapping[str, float] | None = None,
) -> PortionTierEstimate:
    """Combine FAO/INFOODS density, utensil capacity, fill fraction, and tier into bounded grams."""
    utensil_key = "_".join(utensil_preset.strip().lower().replace("-", " ").split())
    utensil_ml = float(
        (custom_utensils or {}).get(utensil_key)
        or HOUSEHOLD_UTENSIL_PRESETS.get(utensil_key, HOUSEHOLD_UTENSIL_PRESETS["medium_bowl"])
    )
    effective_fill = max(0.1, min(1.0, float(fill_ratio)))

    if personalized_g is not None and personalized_g > 0:
        bounds = estimate_portion_with_range(
            estimated_g=float(personalized_g),
            method="user_correction",
            personalized=True,
        )
        return PortionTierEstimate(
            low_g=bounds.confidence_low_g,
            est_g=bounds.estimated_g,
            high_g=bounds.confidence_high_g,
            tier_label="personalized",
            utensil_ml=round(utensil_ml, 1),
            effective_fill_ratio=round(effective_fill, 2),
        )

    tier_key = detected_tier.strip().lower()
    tier_label, tier_scale = _TIER_CONFIG.get(tier_key, ("standard_portion", 1.00))
    density = (
        float(density_g_per_ml)
        if density_g_per_ml and density_g_per_ml > 0
        else DEFAULT_FOOD_DENSITY_G_PER_ML
    )
    raw_grams = density * utensil_ml * effective_fill * tier_scale
    bounds = estimate_portion_with_range(
        estimated_g=raw_grams,
        method="basic",
        personalized=False,
    )
    return PortionTierEstimate(
        low_g=bounds.confidence_low_g,
        est_g=bounds.estimated_g,
        high_g=bounds.confidence_high_g,
        tier_label=tier_label,
        utensil_ml=round(utensil_ml, 1),
        effective_fill_ratio=round(effective_fill, 2),
    )


def dispose_transient_evidence(
    db: Session,
    user_id: str,
    evidence_id: str,
    *,
    commit: bool = True,
) -> bool:
    """Safely delete unretained transient capture file and DB evidence row with audit logging."""
    ev = db.get(ActivityEvidence, evidence_id)
    if ev is None or ev.user_id != user_id:
        return False

    storage.delete_object(bucket=ev.storage_bucket, key=ev.storage_key)
    db.execute(delete(VerificationResult).where(VerificationResult.evidence_id == ev.id))
    storage_key = ev.storage_key
    db.delete(ev)
    record_audit(
        db,
        actor_user_id=user_id,
        action="TRANSIENT_EVIDENCE_DISPOSED",
        target_type="activity_evidence",
        target_id=evidence_id,
        details={"storage_key": storage_key},
    )
    if commit:
        db.commit()
    return True
