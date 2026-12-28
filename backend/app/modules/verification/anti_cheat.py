"""Anti-cheat signal detectors for live verification evidence."""

from __future__ import annotations

import io
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Final, Literal

from PIL import ExifTags, Image, UnidentifiedImageError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.modules.verification.image_checks import hamming_distance_hex
from app.modules.verification.models import ActivityEvidence

TAMPER_SOFTWARE_MARKERS: Final[tuple[str, ...]] = (
    "photoshop",
    "gimp",
    "screenshot",
    "canva",
    "snipping",
    "lightroom",
)
_EXIF_IFD_TAG: Final[int] = 0x8769
_EXIF_INSPECTED_TAGS: Final[frozenset[str]] = frozenset(
    {"Software", "UserComment", "ImageDescription", "ProcessingSoftware", "Artist"}
)
_INFO_INSPECTED_KEYS: Final[frozenset[str]] = frozenset(
    {"software", "usercomment", "imagedescription", "comment", "description", "source", "xmp", "xml:com.adobe.xmp"}
)


@dataclass(frozen=True, slots=True)
class AntiCheatFinding:
    """Typed anti-cheat anomaly queued for moderation review."""

    signal_type: str
    severity: Literal["low", "medium", "high"]
    details: dict[str, Any]
    reason: str


def _to_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip())
        except ValueError:
            return None
    return None


def _decode_meta_text(raw: Any) -> str:
    if isinstance(raw, bytes):
        text = raw.decode("utf-8", errors="ignore") or raw.decode("latin-1", errors="ignore")
        return text.replace("\x00", " ")
    return str(raw)


def check_cross_user_phash_duplicate(
    db: Session, user_id: str, phash_hex: str, max_distance: int = 4
) -> AntiCheatFinding | None:
    """Detect perceptual-hash reuse of evidence submitted by other user accounts."""
    clean_hex = phash_hex.strip()
    if len(clean_hex) < 8:
        return None
    others = db.execute(
        select(ActivityEvidence.id, ActivityEvidence.phash_hex).where(ActivityEvidence.user_id != user_id)
    ).all()
    for other_id, other_phash in others:
        dist = hamming_distance_hex(other_phash, clean_hex)
        if dist <= max_distance:
            return AntiCheatFinding(
                signal_type="cross_user_duplicate_hash",
                severity="high",
                details={"phash": clean_hex, "matched_evidence_id": other_id, "hamming_distance": dist},
                reason="Image matches evidence submitted by another account; queued for review.",
            )
    return None


def check_submission_velocity(
    db: Session, user_id: str, window_minutes: int = 15, max_count: int = 6, *, now_utc: datetime | None = None
) -> AntiCheatFinding | None:
    """Flag rapid submission bursts exceeding max_count within window_minutes."""
    cutoff = (now_utc or utcnow()) - timedelta(minutes=max(1, window_minutes))
    recent_count = int(
        db.scalar(
            select(func.count(ActivityEvidence.id)).where(
                ActivityEvidence.user_id == user_id,
                ActivityEvidence.created_at >= cutoff,
            )
        )
        or 0
    )
    if recent_count >= max_count:
        return AntiCheatFinding(
            signal_type="velocity_burst",
            severity="high",
            details={"window_minutes": window_minutes, "max_count": max_count, "recent_count": recent_count},
            reason="Rapid burst of evidence submissions detected; queued for review.",
        )
    return None


def _sensor_finding(reason: str, details: dict[str, Any]) -> AntiCheatFinding:
    return AntiCheatFinding(signal_type="implausible_velocity", severity="medium", details=details, reason=reason)


def check_sensor_plausibility(
    activity_type: str, sensor_metadata: Mapping[str, Any] | None
) -> AntiCheatFinding | None:
    """Check step, distance, cadence, and heart-rate metadata for physical plausibility."""
    if not sensor_metadata:
        return None
    for key in (
        "steps", "distance_km", "distance_m", "duration_minutes", "duration_seconds",
        "cadence", "heart_rate", "hr", "avg_heart_rate", "max_heart_rate",
    ):
        val = _to_float(sensor_metadata.get(key))
        if val is not None and val < 0:
            return _sensor_finding("Negative sensor measurement detected; queued for review.", {"field": key, "value": val, "activity_type": activity_type})

    for hr_key in ("heart_rate", "hr", "avg_heart_rate", "max_heart_rate"):
        hr_val = _to_float(sensor_metadata.get(hr_key))
        if hr_val is not None and (hr_val > 240.0 or (0.0 < hr_val < 25.0)):
            return _sensor_finding("Heart-rate reading outside physiological range; queued for review.", {"field": hr_key, "value": hr_val})

    cadence = _to_float(sensor_metadata.get("cadence"))
    if cadence is not None and cadence > 320.0:
        return _sensor_finding("Cadence reading outside plausible range; queued for review.", {"field": "cadence", "value": cadence})

    duration_min = _to_float(sensor_metadata.get("duration_minutes"))
    if duration_min is None:
        dur_sec = _to_float(sensor_metadata.get("duration_seconds"))
        duration_min = (dur_sec / 60.0) if dur_sec is not None else None

    steps = _to_float(sensor_metadata.get("steps"))
    if steps is not None and steps > 35000.0 and (duration_min is None or duration_min <= 30.0):
        return _sensor_finding("Step count exceeds plausible rate for session duration; queued for review.", {"steps": steps, "duration_minutes": duration_min})

    dist_km = _to_float(sensor_metadata.get("distance_km"))
    if dist_km is None:
        dist_m = _to_float(sensor_metadata.get("distance_m"))
        dist_km = (dist_m / 1000.0) if dist_m is not None else None
    if dist_km is not None and dist_km > 0.0 and duration_min is not None and duration_min > 0.0:
        speed_kmh = dist_km / (duration_min / 60.0)
        max_speed = 90.0 if activity_type == "cycling" else (38.0 if activity_type in {"running", "walking"} else 60.0)
        if speed_kmh > max_speed:
            return _sensor_finding("Implied speed exceeds plausible human pace; queued for review.", {"speed_kmh": round(speed_kmh, 2), "activity_type": activity_type})
    return None


def check_exif_tamper_signals(image_bytes: bytes) -> AntiCheatFinding | None:
    """Inspect Pillow EXIF tags, PNG info, and XMP packet for editor/screenshot markers."""
    chunks: list[tuple[str, str]] = []
    try:
        with Image.open(io.BytesIO(image_bytes)) as opened:
            for key, val in opened.info.items():
                if key.lower() in _INFO_INSPECTED_KEYS or "xmp" in key.lower():
                    chunks.append((f"info:{key}", _decode_meta_text(val)))
            exif = opened.getexif()
            for tag_id, val in exif.items():
                tag_name = str(ExifTags.TAGS.get(tag_id, tag_id))
                if tag_name in _EXIF_INSPECTED_TAGS:
                    chunks.append((f"exif:{tag_name}", _decode_meta_text(val)))
            if hasattr(exif, "get_ifd"):
                for tag_id, val in exif.get_ifd(_EXIF_IFD_TAG).items():
                    tag_name = str(ExifTags.TAGS.get(tag_id, tag_id))
                    if tag_name in _EXIF_INSPECTED_TAGS:
                        chunks.append((f"exif_ifd:{tag_name}", _decode_meta_text(val)))
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return None

    if b"<x:xmpmeta" in image_bytes or b"adobe:ns:meta" in image_bytes:
        chunks.append(("xmp_packet", image_bytes.decode("utf-8", errors="ignore")))

    matched_markers: list[str] = []
    matched_sources: list[str] = []
    for source, text in chunks:
        lowered = text.lower()
        for marker in TAMPER_SOFTWARE_MARKERS:
            if marker in lowered:
                if marker not in matched_markers:
                    matched_markers.append(marker)
                if source not in matched_sources:
                    matched_sources.append(source)
    if matched_markers:
        return AntiCheatFinding(
            signal_type="screenshot_suspected",
            severity="high",
            details={"matched_markers": matched_markers, "sources": matched_sources},
            reason="Image metadata suggests editing software or a screenshot; queued for review.",
        )
    return None


def collect_anti_cheat_findings(
    db: Session,
    *,
    user_id: str,
    activity_type: str,
    raw_bytes: bytes,
    phash_hex: str,
    valid_image: bool,
    sensor_metadata: Mapping[str, Any] | None,
) -> list[AntiCheatFinding]:
    """Run all Stage B2 verification anti-cheat detectors and return active findings."""
    candidates: list[AntiCheatFinding | None] = [
        check_cross_user_phash_duplicate(db, user_id, phash_hex) if valid_image else None,
        check_submission_velocity(db, user_id),
        check_sensor_plausibility(activity_type, sensor_metadata),
        check_exif_tamper_signals(raw_bytes),
    ]
    return [finding for finding in candidates if finding is not None]
