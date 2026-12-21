"""Deterministic verification decision, quality-derived confidence, and provenance policy."""

from dataclasses import dataclass
from typing import Any

from app.modules.verification.image_checks import (
    ImageAnalysisResult,
    guidance_for_quality_failure,
)


@dataclass(frozen=True, slots=True)
class EvidenceDecision:
    """Evaluated verification status, quality-calibrated confidence, and provenance flags."""

    status: str
    ai_confidence: float
    reason: str
    is_demo: bool
    provider_name: str
    leaderboard_verified: bool
    quality_metrics: dict[str, Any]


def evaluate_evidence_decision(
    *,
    img_info: ImageAnalysisResult,
    is_duplicate: bool,
    integrity_failed: bool,
    capture_source: str,
    device_integrity_attested: bool,
    sensor_supported: bool,
    env_name: str,
    configured_provider: str,
) -> EvidenceDecision:
    """Compute honest verification decision and confidence from image quality and attestation."""
    attested = (capture_source == "attested_camera") and device_integrity_attested
    env_is_prod = env_name.strip().lower() == "production"
    provider_key = configured_provider.strip().lower()
    is_demo = (not attested) or (provider_key == "demo")
    provider_name = (
        "attested_camera"
        if attested and not is_demo
        else ("demo" if provider_key == "demo" else "camera_quality")
    )

    q_score = img_info["quality_score"]
    if is_duplicate:
        ev_status = "review_required"
        ai_conf = round(min(0.30, 0.05 + (0.25 * q_score)), 3)
        reason = "Near-duplicate image detected; queued for review instead of auto-accepting."
    elif not img_info["quality_ok"]:
        ev_status = "review_required"
        ai_conf = round(min(0.42, 0.08 + (0.34 * q_score)), 3)
        reason = guidance_for_quality_failure(img_info["failure_reason"])
    elif (
        integrity_failed
        or (capture_source == "attested_camera" and not attested)
        or (env_is_prod and not attested)
    ):
        ev_status = "review_required"
        ai_conf = round(min(0.48, 0.15 + (0.33 * q_score)), 3)
        reason = "Unverified or failed device integrity; manual review required."
    else:
        ev_status = "evidence_accepted"
        raw_conf = (
            0.58
            + (0.24 * q_score)
            + (0.06 if sensor_supported else 0.0)
            + (0.08 if attested else 0.0)
        )
        ai_conf = round(min(0.96, raw_conf), 3)
        reason = (
            "Demo capture passed image-quality checks; not leaderboard-verified."
            if is_demo
            else "Attested live capture validated with quality & anti-duplicate checks."
        )

    leaderboard_verified = (ev_status == "evidence_accepted") and (not is_demo) and attested
    quality_metrics: dict[str, Any] = {
        **img_info["quality_metrics"],
        "quality_score": q_score,
        "attested": attested,
        "leaderboard_verified": leaderboard_verified,
    }
    return EvidenceDecision(
        status=ev_status,
        ai_confidence=ai_conf,
        reason=reason,
        is_demo=is_demo,
        provider_name=provider_name,
        leaderboard_verified=leaderboard_verified,
        quality_metrics=quality_metrics,
    )
