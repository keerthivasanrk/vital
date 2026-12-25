"""Deterministic Indian/FSSAI and USDA nutrition facts label OCR parser."""

import re
from typing import Any, Final

_SERVING_RE: Final[re.Pattern[str]] = re.compile(
    r"(?:serving\s*size|serve\s*size|per\s*serv(?:e|ing))\s*[:\-]?\s*"
    r"(?:[^(\n]{0,30}\()?\s*(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams?|ml)\b",
    re.IGNORECASE,
)
_NUM_PAIR_RE: Final[re.Pattern[str]] = re.compile(
    r"(\d+(?:\.\d+)?)\s*(kcal|kj|mcg|ug|mg|g|%)?", re.IGNORECASE
)
_OCR_FIELD_PATTERNS: Final[tuple[tuple[str, re.Pattern[str], str], ...]] = (
    ("calories", re.compile(r"\b(?:energy|calories?)\b", re.IGNORECASE), "kcal"),
    ("protein_g", re.compile(r"\bproteins?\b", re.IGNORECASE), "g"),
    ("carbs_g", re.compile(r"\b(?:total\s+)?carbohydrates?\b|\bcarbs?\b", re.IGNORECASE), "g"),
    ("sugar_g", re.compile(r"\b(?:total\s+)?sugars?\b", re.IGNORECASE), "g"),
    (
        "saturated_fat_g",
        re.compile(r"\bsat(?:urated)?\s*(?:fat|fatty\s*acids|saturates)\b", re.IGNORECASE),
        "g",
    ),
    ("fat_g", re.compile(r"\b(?:total\s+)?fat\b", re.IGNORECASE), "g"),
    ("fibre_g", re.compile(r"\b(?:dietary\s+)?fib(?:re|er)\b", re.IGNORECASE), "g"),
    ("sodium_mg", re.compile(r"\bsodium\b", re.IGNORECASE), "mg"),
    ("iron_mg", re.compile(r"\biron\b", re.IGNORECASE), "mg"),
    ("calcium_mg", re.compile(r"\bcalcium\b", re.IGNORECASE), "mg"),
)


def _extract_segment_value(segment: str, kind: str, col_idx: int) -> float | None:
    matches = [
        (float(m.group(1)), (m.group(2) or "").lower())
        for m in _NUM_PAIR_RE.finditer(segment)
        if (m.group(2) or "") != "%"
    ]
    if not matches:
        return None
    if kind == "kcal":
        kcal_hits = [v for v, u in matches if u == "kcal"]
        if kcal_hits:
            return round(kcal_hits[col_idx if col_idx < len(kcal_hits) else 0], 2)
        kj_hits = [v for v, u in matches if u == "kj"]
        if kj_hits and len(matches) == len(kj_hits):
            return round(kj_hits[col_idx if col_idx < len(kj_hits) else 0] / 4.184, 2)
    chosen_val, chosen_unit = matches[col_idx if col_idx < len(matches) else 0]
    if kind == "mg" and chosen_unit == "g":
        return round(chosen_val * 1000.0, 2)
    if kind == "mg" and chosen_unit in {"mcg", "ug"}:
        return round(chosen_val / 1000.0, 3)
    return round(chosen_val, 2)


def parse_nutrition_label_ocr(raw_text: str) -> dict[str, Any]:
    """Deterministically parse FSSAI and USDA nutrition label text into per-100g/serving drafts."""
    text = raw_text.strip()
    low = text.lower()
    m_100 = re.search(r"per\s*100\s*(?:g|ml)\b", low)
    m_srv = re.search(r"per\s*serv(?:e|ing)\b", low)
    serving_match = _SERVING_RE.search(text)
    serving_size_g = round(float(serving_match.group(1)), 2) if serving_match else None

    if m_100 and m_srv:
        basis = "per_100g"
        col_idx = 0 if m_100.start() < m_srv.start() else 1
    elif m_100:
        basis, col_idx = "per_100g", 0
    elif m_srv or serving_size_g is not None:
        basis, col_idx = "per_serving", 0
    else:
        basis, col_idx = "unknown", 0

    segments = [s.strip() for s in re.split(r"\n|;|,(?=\s*[a-zA-Z])", text) if s.strip()]
    extracted: dict[str, float | None] = {k: None for k, _, _ in _OCR_FIELD_PATTERNS}
    for seg in segments:
        seg_low = seg.lower()
        for field_name, pat, kind in _OCR_FIELD_PATTERNS:
            if extracted[field_name] is not None:
                continue
            if field_name == "fat_g" and any(
                w in seg_low for w in ("saturated", "sat ", "trans", "mono", "poly", "unsaturated")
            ):
                continue
            if field_name == "sugar_g" and "added sugar" in seg_low and "total sugar" not in seg_low:
                continue
            m_pat = pat.search(seg)
            if m_pat:
                val = _extract_segment_value(seg[m_pat.end():], kind, col_idx)
                if val is not None:
                    extracted[field_name] = val

    scale = (
        (100.0 / serving_size_g)
        if (basis == "per_serving" and serving_size_g and serving_size_g > 0)
        else 1.0
    )
    per_100g = {
        (f"{k}_per_100g" if k != "calories" else "calories_per_100g"): (
            round(v * scale, 2) if v is not None else None
        )
        for k, v in extracted.items()
    }
    count = sum(1 for v in extracted.values() if v is not None) + (
        1 if serving_size_g is not None else 0
    )
    warnings: list[str] = []
    macro_kcal_ok = True
    if extracted["calories"] is not None and all(
        extracted[k] is not None for k in ("protein_g", "carbs_g", "fat_g")
    ):
        est_kcal = (
            (extracted["protein_g"] or 0.0) * 4.0
            + (extracted["carbs_g"] or 0.0) * 4.0
            + (extracted["fat_g"] or 0.0) * 9.0
        )
        if abs(extracted["calories"] - est_kcal) > max(
            45.0, 0.35 * max(extracted["calories"], est_kcal)
        ):
            macro_kcal_ok = False
            warnings.append(
                "Label calories differ significantly from 4/4/9 macro sum; verify OCR digits."
            )
    if basis == "unknown":
        warnings.append(
            "Could not determine per-100g vs per-serving header; verify serving basis."
        )
    if count == 0:
        warnings.append("No nutrition fields detected on label.")

    overall = (
        "high"
        if (count >= 6 and basis != "unknown" and macro_kcal_ok)
        else ("medium" if count >= 3 else "low")
    )
    return {
        "serving_size_g": serving_size_g,
        "basis": basis,
        **extracted,
        "per_100g": per_100g,
        "extracted_fields_count": count,
        "needs_confirmation": True,
        "confidence_flags": {
            "has_basis": basis != "unknown",
            "has_serving_size": serving_size_g is not None,
            "calories_kcal_consistency": macro_kcal_ok,
            "overall_confidence": overall,
            "warnings": warnings,
        },
    }
