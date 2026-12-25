"""Hindi/English lexicon constants and clause extraction helpers for voice/NL meal parsing."""

import re
from typing import Final

from app.modules.nutrition.densities import (
    PIECE_UNIT_ALIASES,
    UTENSIL_UNIT_ALIASES,
    resolve_unit_to_grams,
)
from app.modules.nutrition.text_matching import clean_food_text

DEVANAGARI_DIGITS: Final[dict[int, str]] = str.maketrans("०१२३४५६७८९", "0123456789")
NUMBER_WORDS: Final[dict[str, float]] = {
    "a": 1.0, "an": 1.0, "one": 1.0, "ek": 1.0, "two": 2.0, "do": 2.0,
    "three": 3.0, "teen": 3.0, "four": 4.0, "char": 4.0, "five": 5.0, "paanch": 5.0, "panch": 5.0,
    "six": 6.0, "seven": 7.0, "eight": 8.0, "nine": 9.0, "ten": 10.0,
    "half": 0.5, "aadha": 0.5, "adha": 0.5, "quarter": 0.25, "paav": 0.25, "pau": 0.25,
    "dedh": 1.5, "dhai": 2.5,
}
MULTI_WORD_UNITS: Final[tuple[tuple[str, str], ...]] = (
    ("small katoris", "small_katori"), ("small katori", "small_katori"),
    ("medium bowls", "medium_bowl"), ("medium bowl", "medium_bowl"),
    ("large bowls", "large_bowl"), ("large bowl", "large_bowl"),
    ("standard plate portion", "standard_plate_portion"),
    ("table spoons", "tbsp"), ("table spoon", "tbsp"), ("tea spoons", "tsp"), ("tea spoon", "tsp"),
)
SINGLE_UNITS: Final[frozenset[str]] = frozenset({
    "g", "gm", "gms", "gram", "grams", "kg", "ml", "l",
    "piece", "pieces", "pc", "pcs", "serving", "servings", "portion", "portions",
    *UTENSIL_UNIT_ALIASES.keys(), *PIECE_UNIT_ALIASES.keys(),
})
FOOD_CUE_UNITS: Final[frozenset[str]] = frozenset({"roti", "idli", "egg", "dosa", "banana"})
COMPOUND_HALF_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(\d+|one|ek|two|do|three|teen|four|char|five)\s+and\s+(?:a\s+)?half\b", re.IGNORECASE
)
CLAUSE_SPLIT_RE: Final[re.Pattern[str]] = re.compile(
    r"(?:,|\+|;|\n+|\s+\b(?:and|aur|evam|tatha)\b\s+)", re.IGNORECASE
)
_ATTACHED_NUM_UNIT_RE: Final[re.Pattern[str]] = re.compile(r"^(\d+(?:\.\d+)?|\d+/\d+)\s*([a-zA-Z_]+)$")
_FILLER_PREFIX_RE: Final[re.Pattern[str]] = re.compile(
    r"^(?:i\s+(?:ate|had)|maine|aaj|had|ate)\s+", re.IGNORECASE
)
_FILLER_SUFFIX_RE: Final[re.Pattern[str]] = re.compile(
    r"\s+(?:khaya|liya|piya|for\s+(?:breakfast|lunch|dinner|snack))$", re.IGNORECASE
)
_FAT_WITH_RE: Final[re.Pattern[str]] = re.compile(
    r"\s+(?:with|in)\s+(?:(?P<fqty>\d+(?:\.\d+)?|\d+/\d+|half|aadha|adha|one|ek|two|do)\s+"
    r"(?:(?P<funit>tsp|tbsp|teaspoon|teaspoons|tablespoon|tablespoons|g|gm|gms|gram|grams)\s+)?)?"
    r"(?P<ftype>ghee|oil|tel|butter|makkhan)$",
    re.IGNORECASE,
)
_FAT_SAATH_RE: Final[re.Pattern[str]] = re.compile(
    r"\s+(?:(?P<fqty>\d+(?:\.\d+)?|\d+/\d+|half|aadha|adha|one|ek|two|do)\s+"
    r"(?:(?P<funit>tsp|tbsp|teaspoon|teaspoons|tablespoon|tablespoons|g|gm|gms|gram|grams)\s+)?)?"
    r"(?P<ftype>ghee|oil|tel|butter|makkhan)\s+ke\s+saa?th$",
    re.IGNORECASE,
)
_FAT_DENSITY: Final[dict[str, float]] = {"ghee": 0.91, "butter": 0.91, "makkhan": 0.91, "oil": 0.92, "tel": 0.92}


def parse_number_token(token: str) -> float | None:
    if token in NUMBER_WORDS:
        return NUMBER_WORDS[token]
    if "/" in token:
        parts = token.split("/", 1)
        if parts[0].replace(".", "", 1).isdigit() and parts[1].replace(".", "", 1).isdigit():
            denom = float(parts[1])
            return float(parts[0]) / denom if denom > 0 else None
    try:
        val = float(token)
        return val if val > 0 else None
    except ValueError:
        return None


def strip_added_fat(cleaned: str) -> tuple[str, float]:
    for pat in (_FAT_SAATH_RE, _FAT_WITH_RE):
        m = pat.search(cleaned)
        if not m:
            continue
        rem = cleaned[: m.start()].strip()
        if not rem:
            continue
        fqty = parse_number_token((m.group("fqty") or "1").lower()) or 1.0
        funit = (m.group("funit") or "tsp").lower()
        dens = _FAT_DENSITY.get(m.group("ftype").lower(), 0.92)
        oil_g, _ = resolve_unit_to_grams(fqty, funit, density_g_per_ml=dens)
        return rem, round(oil_g, 2)
    return cleaned, 0.0


def extract_qty_unit_query(clause: str) -> tuple[float, str | None, str, float]:
    cleaned = clean_food_text(clause.translate(DEVANAGARI_DIGITS))
    cleaned = _FILLER_SUFFIX_RE.sub("", _FILLER_PREFIX_RE.sub("", cleaned)).strip()
    cleaned, added_oil_g = strip_added_fat(cleaned)
    for phrase, canonical in MULTI_WORD_UNITS:
        cleaned = re.sub(rf"\b{re.escape(phrase)}\b", canonical, cleaned)
    tokens = cleaned.split()
    if not tokens:
        return 1.0, None, "", 0.0

    attached = _ATTACHED_NUM_UNIT_RE.match(tokens[0])
    if attached:
        num = parse_number_token(attached.group(1))
        unit_cand = attached.group(2).lower()
        if num is not None and unit_cand in SINGLE_UNITS:
            return num, unit_cand, " ".join(t for t in tokens[1:] if t != "of"), added_oil_g

    qty, idx = 1.0, 0
    parsed_num = parse_number_token(tokens[0])
    if parsed_num is not None:
        qty, idx = parsed_num, 1

    unit: str | None = None
    if idx < len(tokens) and tokens[idx] in SINGLE_UNITS:
        unit = tokens[idx]
        idx += 1

    rest = [t for t in tokens[idx:] if t != "of"]
    if unit is None and rest and rest[-1] in PIECE_UNIT_ALIASES:
        unit = rest[-1]
    query = " ".join(rest)
    if not query and unit:
        canonical_piece = PIECE_UNIT_ALIASES.get(unit, unit)
        if canonical_piece in FOOD_CUE_UNITS:
            query = canonical_piece
    return qty, unit, query, added_oil_g
