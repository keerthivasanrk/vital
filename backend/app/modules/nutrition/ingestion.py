"""Pure multi-source food normalization, license validation, and dedupe engine."""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Final

from app.modules.nutrition.densities import get_density_for_food
from app.modules.nutrition.seed_data.sources import TRACKED_24_NUTRIENT_KEYS

type JsonScalar = str | float | int | bool | None
type JsonValue = JsonScalar | Sequence[JsonValue] | Mapping[str, JsonValue]
type RawFoodMapping = Mapping[str, JsonValue]

SOURCE_PRECEDENCE: Final[dict[str, int]] = {
    "INDB": 4,
    "USDA_FDC": 3,
    "OPEN_FOOD_FACTS": 2,
    "VITAL_CURATED_IN": 1,
    "IFCT_2017": 0,
}

_ALLERGEN_KEYWORDS: Final[dict[str, tuple[str, ...]]] = {
    "dairy": ("milk", "curd", "dahi", "paneer", "cheese", "ghee", "butter", "whey", "lassi"),
    "gluten": ("wheat", "roti", "chapati", "maida", "barley", "oats", "dalia", "bread"),
    "peanuts": ("peanut", "moongphali", "groundnut"),
    "soy": ("soy", "soya", "tofu", "tempeh", "soybean"),
    "tree_nuts": ("almond", "badam", "walnut", "cashew", "kaju", "pistachio"),
    "eggs": ("egg", "anda"),
    "seafood": ("fish", "salmon", "tuna", "rohu", "prawn", "shrimp"),
}

_USDA_MAP: Final[dict[str, str]] = {
    "energy": "energy_kcal", "protein": "protein_g", "carbohydrate, by difference": "carbs_g",
    "total lipid (fat)": "fat_g", "fiber, total dietary": "fibre_g",
    "sugars, total including nlea": "sugar_g", "fatty acids, total saturated": "saturated_fat_g",
    "fatty acids, total monounsaturated": "mufa_g", "fatty acids, total polyunsaturated": "pufa_g",
    "sodium, na": "sodium_mg", "potassium, k": "potassium_mg", "calcium, ca": "calcium_mg",
    "iron, fe": "iron_mg", "magnesium, mg": "magnesium_mg", "zinc, zn": "zinc_mg",
    "vitamin a, rae": "vitamin_a_mcg", "vitamin b-12": "vitamin_b12_mcg",
    "vitamin c, total ascorbic acid": "vitamin_c_mg", "vitamin d (d2 + d3)": "vitamin_d_mcg",
    "vitamin e (alpha-tocopherol)": "vitamin_e_mg", "vitamin k (phylloquinone)": "vitamin_k_mcg",
    "folate, total": "folate_mcg",
}

_OFF_MAP: Final[dict[str, tuple[str, float]]] = {
    "energy-kcal_100g": ("energy_kcal", 1.0), "proteins_100g": ("protein_g", 1.0),
    "carbohydrates_100g": ("carbs_g", 1.0), "sugars_100g": ("sugar_g", 1.0),
    "fat_100g": ("fat_g", 1.0), "saturated-fat_100g": ("saturated_fat_g", 1.0),
    "fiber_100g": ("fibre_g", 1.0), "sodium_100g": ("sodium_mg", 1000.0),
}

_FLAT_ALIASES: Final[dict[str, str]] = {
    "calories_per_100g": "energy_kcal", "calories": "energy_kcal", "carb_g": "carbs_g",
    "protein_g_per_100g": "protein_g", "carbs_g_per_100g": "carbs_g",
    "fat_g_per_100g": "fat_g", "fibre_g_per_100g": "fibre_g", "fiber_g": "fibre_g",
}
_BASE_5: Final[tuple[str, ...]] = ("energy_kcal", "protein_g", "carbs_g", "fibre_g", "fat_g")


class LicenseGateError(PermissionError):
    """Raised when restricted IFCT 2017 ingestion lacks verified commercial permission."""


class IngestionFormatError(ValueError):
    """Raised when ingestion input file is missing or malformed."""


@dataclass(frozen=True, slots=True)
class NormalizedFoodRecord:
    """Normalized food record ready for deterministic dedupe and persistence."""

    normalized_key: str
    canonical_name: str
    category: str
    source_code: str
    is_indian_dish: bool
    default_serving_g: float
    density_g_per_ml: float
    nutrient_basis: str
    calories_per_100g: float
    protein_g_per_100g: float
    carbs_g_per_100g: float
    fat_g_per_100g: float
    fibre_g_per_100g: float
    micronutrients_per_100g: Mapping[str, float]
    available_nutrients: tuple[str, ...]
    aliases: tuple[str, ...]
    allergens: tuple[str, ...]
    dietary_tags: tuple[str, ...]
    barcode: str | None = None


@dataclass(frozen=True, slots=True)
class DedupeReport:
    """Deterministic dedupe and barcode collision outcome."""

    records: tuple[NormalizedFoodRecord, ...]
    merged_duplicates_count: int
    barcode_collisions: tuple[str, ...]


def verify_source_license(source_code: str, *, confirm_ifct_commercial_license: bool = False) -> None:
    """Block IFCT 2017 ingestion unless explicit verified commercial license flag is provided."""
    if source_code == "IFCT_2017" and not confirm_ifct_commercial_license:
        raise LicenseGateError(
            "IFCT_2017 requires verified commercial permission (--confirm-ifct-commercial-license)."
        )


def canonicalize_food_key(name: str) -> str:
    """Build deterministic alphanumeric lookup key for food deduplication."""
    return " ".join(re.sub(r"[^a-z0-9\s]", " ", name.lower()).split())


def _split_strings(raw_value: JsonValue) -> list[str]:
    if isinstance(raw_value, str):
        return [part.strip() for part in re.split(r"[,;|]", raw_value) if part.strip()]
    if isinstance(raw_value, Sequence):
        return [str(part).strip() for part in raw_value if str(part).strip()]
    return []


def extract_aliases(name: str, raw_aliases: JsonValue = None) -> tuple[str, ...]:
    """Extract unique aliases from raw lists, delimited strings, and parenthetical labels."""
    items = _split_strings(raw_aliases)
    items.extend(paren.strip() for paren in re.findall(r"\(([^)]+)\)", name) if paren.strip())
    seen: set[str] = {name.strip().lower()}
    out: list[str] = []
    for alias in items:
        low = alias.lower()
        if low not in seen:
            seen.add(low)
            out.append(alias)
    return tuple(out)


def extract_allergens(name: str, raw_allergens: JsonValue = None) -> tuple[str, ...]:
    """Extract canonical allergen tags from OFF tags and food name keywords."""
    raw_items = _split_strings(raw_allergens)
    lowered_text = " ".join([name.lower(), *(item.lower() for item in raw_items)])
    found = {
        allergen
        for allergen, kws in _ALLERGEN_KEYWORDS.items()
        if any(re.search(rf"\b{re.escape(kw)}\b", lowered_text) or kw in lowered_text for kw in kws)
    }
    return tuple(sorted(found))


def _to_float(value: JsonValue) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return None
        try:
            return float(stripped)
        except ValueError:
            return None
    return None


def _extract_nutrients(raw: RawFoodMapping) -> dict[str, float]:
    nutrients: dict[str, float] = {}
    raw_usda = raw.get("foodNutrients")
    if isinstance(raw_usda, Sequence) and not isinstance(raw_usda, str):
        for entry in raw_usda:
            if not isinstance(entry, Mapping):
                continue
            key = _USDA_MAP.get(str(entry.get("nutrientName") or entry.get("name") or "").strip().lower())
            val = _to_float(entry.get("value") if entry.get("value") is not None else entry.get("amount"))
            if key and val is not None:
                nutrients[key] = round(val, 3)

    raw_off = raw.get("nutriments")
    if isinstance(raw_off, Mapping):
        for off_k, (target_k, scale) in _OFF_MAP.items():
            val = _to_float(raw_off.get(off_k))
            if val is not None:
                nutrients[target_k] = round(val * scale, 3)
        if "sodium_mg" not in nutrients:
            salt_val = _to_float(raw_off.get("salt_100g"))
            if salt_val is not None:
                nutrients["sodium_mg"] = round(salt_val * 400.0, 3)

    for key in (*TRACKED_24_NUTRIENT_KEYS, *_FLAT_ALIASES):
        if key in raw:
            val = _to_float(raw.get(key))
            if val is not None:
                nutrients[_FLAT_ALIASES.get(key, key)] = round(val, 3)
    return nutrients


def normalize_food_record(raw: RawFoodMapping, source_code: str) -> NormalizedFoodRecord:
    """Normalize USDA, INDB, Open Food Facts, or IFCT row into a typed food record."""
    name = str(
        raw.get("canonical_name") or raw.get("description") or raw.get("product_name") or raw.get("food_name") or raw.get("name") or ""
    ).strip()
    if not name:
        raise IngestionFormatError("Food record missing canonical name/description")

    cat = str(raw.get("category") or raw.get("foodCategory") or "composite").strip().lower() or "composite"
    nutrients = _extract_nutrients(raw)
    micros = {k: nutrients[k] for k in TRACKED_24_NUTRIENT_KEYS if k in nutrients and k not in _BASE_5}
    avail = tuple(k for k in TRACKED_24_NUTRIENT_KEYS if k in nutrients or k in _BASE_5)
    barcode_raw = str(raw.get("barcode") or raw.get("code") or "").strip() or None
    dens = _to_float(raw.get("density_g_per_ml")) or get_density_for_food(name, cat)
    serv = _to_float(raw.get("default_serving_g")) or 100.0
    tags = tuple(s.lower() for s in _split_strings(raw.get("dietary_tags")))

    return NormalizedFoodRecord(
        normalized_key=canonicalize_food_key(name), canonical_name=name, category=cat,
        source_code=source_code, is_indian_dish=bool(raw.get("is_indian_dish", source_code == "INDB")),
        default_serving_g=serv, density_g_per_ml=dens,
        nutrient_basis=str(raw.get("nutrient_basis") or "cooked").strip().lower(),
        calories_per_100g=nutrients.get("energy_kcal", 0.0), protein_g_per_100g=nutrients.get("protein_g", 0.0),
        carbs_g_per_100g=nutrients.get("carbs_g", 0.0), fat_g_per_100g=nutrients.get("fat_g", 0.0),
        fibre_g_per_100g=nutrients.get("fibre_g", 0.0), micronutrients_per_100g=micros,
        available_nutrients=avail, aliases=extract_aliases(name, raw.get("aliases")),
        allergens=extract_allergens(name, raw.get("allergens_tags") or raw.get("allergens")),
        dietary_tags=tags, barcode=barcode_raw,
    )


def deduplicate_food_records(records: Sequence[NormalizedFoodRecord]) -> DedupeReport:
    """Deduplicate foods using INDB > USDA_FDC > OPEN_FOOD_FACTS > VITAL_CURATED_IN and guard barcodes."""
    ordered = sorted(records, key=lambda r: (r.normalized_key, -SOURCE_PRECEDENCE.get(r.source_code, 0), r.canonical_name))
    merged_by_key: dict[str, NormalizedFoodRecord] = {}
    merged_dupes = 0

    for rec in ordered:
        existing = merged_by_key.get(rec.normalized_key)
        if existing is None:
            merged_by_key[rec.normalized_key] = rec
            continue
        merged_dupes += 1
        merged_by_key[rec.normalized_key] = replace(
            existing,
            micronutrients_per_100g={**rec.micronutrients_per_100g, **existing.micronutrients_per_100g},
            available_nutrients=tuple(k for k in TRACKED_24_NUTRIENT_KEYS if k in existing.available_nutrients or k in rec.available_nutrients),
            aliases=tuple(dict.fromkeys((*existing.aliases, *rec.aliases))),
            allergens=tuple(sorted(set(existing.allergens) | set(rec.allergens))),
            dietary_tags=tuple(sorted(set(existing.dietary_tags) | set(rec.dietary_tags))),
            barcode=existing.barcode or rec.barcode,
        )

    final_list = sorted(merged_by_key.values(), key=lambda r: (-SOURCE_PRECEDENCE.get(r.source_code, 0), r.normalized_key))
    seen_barcodes: dict[str, str] = {}
    collisions: list[str] = []
    safe_records: list[NormalizedFoodRecord] = []
    for rec in final_list:
        if rec.barcode:
            owner = seen_barcodes.get(rec.barcode)
            if owner is not None:
                collisions.append(f"Barcode {rec.barcode} kept on '{owner}', cleared from '{rec.canonical_name}'")
                rec = replace(rec, barcode=None)
            else:
                seen_barcodes[rec.barcode] = rec.canonical_name
        safe_records.append(rec)

    safe_records.sort(key=lambda r: r.normalized_key)
    return DedupeReport(tuple(safe_records), merged_dupes, tuple(collisions))
