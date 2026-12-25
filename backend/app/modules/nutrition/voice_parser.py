"""Natural language and voice transcript meal parser with Hindi/English numerals and units."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Protocol

from app.modules.nutrition.calculator import (
    compute_ingredient_nutrition,
    estimate_portion_with_range,
)
from app.modules.nutrition.densities import (
    PIECE_UNIT_ALIASES,
    UTENSIL_UNIT_ALIASES,
    get_density_for_food,
    resolve_unit_to_grams,
)
from app.modules.nutrition.text_matching import match_food_entry
from app.modules.nutrition.voice_lexicon import (
    CLAUSE_SPLIT_RE,
    COMPOUND_HALF_RE,
    DEVANAGARI_DIGITS,
    extract_qty_unit_query,
    parse_number_token,
)


class CatalogFoodLike(Protocol):
    """Structural interface satisfied by SeedFoodSpec and CatalogFoodEntry."""

    @property
    def canonical_name(self) -> str: ...
    @property
    def category(self) -> str: ...
    @property
    def default_serving_g(self) -> float: ...
    @property
    def density_g_per_ml(self) -> float: ...
    @property
    def nutrient_basis(self) -> str: ...
    @property
    def calories_per_100g(self) -> float: ...
    @property
    def protein_g_per_100g(self) -> float: ...
    @property
    def carbs_g_per_100g(self) -> float: ...
    @property
    def fat_g_per_100g(self) -> float: ...
    @property
    def fibre_g_per_100g(self) -> float: ...
    @property
    def aliases(self) -> Sequence[str]: ...
    @property
    def serving_options(self) -> Mapping[str, float]: ...


@dataclass(frozen=True, slots=True)
class CatalogFoodEntry:
    """In-memory catalog entry used by the pure NL meal parser."""

    canonical_name: str
    category: str
    default_serving_g: float
    density_g_per_ml: float
    nutrient_basis: str
    calories_per_100g: float
    protein_g_per_100g: float
    carbs_g_per_100g: float
    fat_g_per_100g: float
    fibre_g_per_100g: float
    aliases: tuple[str, ...] = ()
    serving_options: Mapping[str, float] = field(default_factory=dict)
    food_id: str | None = None


@dataclass(frozen=True, slots=True)
class ParsedMealItem:
    """Single resolved food item parsed from natural language meal text."""

    raw_segment: str
    food_name: str
    food_id: str | None
    quantity: float
    unit: str
    quantity_g: float
    confidence_low_g: float
    confidence_high_g: float
    unit_basis: str
    match_confidence: float
    calories: float
    protein_g: float
    carbs_g: float
    fat_g: float
    fibre_g: float
    added_oil_g: float = 0.0


@dataclass(frozen=True, slots=True)
class ParsedMealResult:
    """Structured output of natural language meal parsing without invented placeholders."""

    raw_text: str
    items: tuple[ParsedMealItem, ...]
    unresolved_segments: tuple[str, ...]
    total_calories: float
    total_protein_g: float
    total_carbs_g: float
    total_fat_g: float
    total_fibre_g: float


def parse_meal_text(
    text: str,
    catalog_entries: Sequence[CatalogFoodLike],
    custom_utensils: Mapping[str, float] | None = None,
    *,
    language: str = "en-IN",
) -> ParsedMealResult:
    """Parse natural language meal text into resolved foods, gram ranges, and unresolved clauses."""
    _ = language
    normalized_text = COMPOUND_HALF_RE.sub(
        lambda m: str((parse_number_token(m.group(1).lower()) or 1.0) + 0.5),
        text.translate(DEVANAGARI_DIGITS).strip(),
    )
    raw_clauses = [seg.strip() for seg in CLAUSE_SPLIT_RE.split(normalized_text) if seg.strip()]
    items: list[ParsedMealItem] = []
    unresolved: list[str] = []

    for clause in raw_clauses:
        qty, unit, query, added_oil_g = extract_qty_unit_query(clause)
        entry, score = match_food_entry(query, catalog_entries)
        if entry is None:
            unresolved.append(clause)
            continue

        density = entry.density_g_per_ml or get_density_for_food(entry.canonical_name, entry.category)
        raw_unit = unit or "serving"
        effective_unit = PIECE_UNIT_ALIASES.get(
            raw_unit, UTENSIL_UNIT_ALIASES.get(raw_unit, raw_unit)
        )
        piece_wt = entry.serving_options.get(effective_unit) or (
            entry.default_serving_g if effective_unit == "serving" else None
        )
        grams, unit_basis = resolve_unit_to_grams(
            qty,
            effective_unit,
            density_g_per_ml=density,
            piece_weight_g=piece_wt,
            custom_utensils=custom_utensils,
        )
        portion = estimate_portion_with_range(
            estimated_g=grams,
            method="basic" if unit else "catalog_default",
            confidence=score,
        )
        nutr = compute_ingredient_nutrition(
            weight_g=portion.estimated_g,
            calories_per_100g=entry.calories_per_100g,
            protein_g_per_100g=entry.protein_g_per_100g,
            carbs_g_per_100g=entry.carbs_g_per_100g,
            fat_g_per_100g=entry.fat_g_per_100g,
            fibre_g_per_100g=entry.fibre_g_per_100g,
            nutrient_basis=entry.nutrient_basis,
        )
        oil_kcal = round(added_oil_g * 9.0, 2)
        food_id = getattr(entry, "food_id", None) or getattr(entry, "id", None)
        items.append(
            ParsedMealItem(
                raw_segment=clause,
                food_name=entry.canonical_name,
                food_id=str(food_id) if food_id is not None else None,
                quantity=qty,
                unit=effective_unit,
                quantity_g=portion.estimated_g,
                confidence_low_g=portion.confidence_low_g,
                confidence_high_g=portion.confidence_high_g,
                unit_basis=unit_basis,
                match_confidence=score,
                calories=round(nutr["calories"] + oil_kcal, 2),
                protein_g=nutr["protein_g"],
                carbs_g=nutr["carbs_g"],
                fat_g=round(nutr["fat_g"] + added_oil_g, 2),
                fibre_g=nutr["fibre_g"],
                added_oil_g=added_oil_g,
            )
        )

    return ParsedMealResult(
        raw_text=text,
        items=tuple(items),
        unresolved_segments=tuple(unresolved),
        total_calories=round(sum(i.calories for i in items), 2),
        total_protein_g=round(sum(i.protein_g for i in items), 2),
        total_carbs_g=round(sum(i.carbs_g for i in items), 2),
        total_fat_g=round(sum(i.fat_g for i in items), 2),
        total_fibre_g=round(sum(i.fibre_g for i in items), 2),
    )
