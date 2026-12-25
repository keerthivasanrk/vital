"""24-nutrient provenance analytics engine with honest not-available tracking and TUL warnings."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Literal, TypedDict

from app.modules.health.engine import MICRONUTRIENT_TUL, select_micronutrient_reference
from app.modules.nutrition.nutrient_specs import (
    MODERATION_NUTRIENTS,
    NUTRIENT_SPEC_BY_KEY,
    NUTRIENT_SPECS,
    SINGLE_DAY_DISCLAIMER,
    SUMMARY_NOTICE,
    TARGET_KEY_ALIASES,
    UPPER_LIMITS,
)
from app.modules.nutrition.seed_data.sources import TRACKED_24_NUTRIENT_KEYS

NutrientStatus = Literal["not_available", "low", "on_track", "high", "above_ul"]


class NutrientItemDict(TypedDict, total=False):
    """Mapping shape accepted by compute_24_nutrient_summary."""

    display_name: str
    weight_g: float
    is_supplement: bool
    energy_kcal: float | None
    calories: float | None
    protein_g: float | None
    carbs_g: float | None
    sugar_g: float | None
    added_sugar_g: float | None
    fibre_g: float | None
    fat_g: float | None
    saturated_fat_g: float | None
    mufa_g: float | None
    pufa_g: float | None
    omega3_g: float | None
    nutrients: Mapping[str, float]
    micronutrients: Mapping[str, float]
    available_nutrients: Sequence[str] | None


@dataclass(frozen=True, slots=True)
class NutrientLogItem:
    """Typed logged meal or supplement item input for 24-nutrient provenance summary."""

    display_name: str
    weight_g: float = 0.0
    nutrients: Mapping[str, float] = field(default_factory=dict)
    available_nutrients: tuple[str, ...] | None = None
    is_supplement: bool = False


@dataclass(frozen=True, slots=True)
class NutrientContributor:
    """Single logged item contribution toward a specific nutrient."""

    display_name: str
    amount: float
    unit: str
    share_pct: float


@dataclass(frozen=True, slots=True)
class NutrientSummaryEntry:
    """24-nutrient entry with honest not-available semantics, TUL checks, and contributors."""

    key: str
    label: str
    category: str
    unit: str
    consumed: float | None
    target: float | None
    pct_of_target: float | None
    status: NutrientStatus
    measured_coverage_pct: float
    tul_limit: float | None
    tul_warning: str | None
    explanation: str
    top_contributors: tuple[NutrientContributor, ...]


@dataclass(frozen=True, slots=True)
class NutrientSummaryReport:
    """Complete 24-nutrient daily report with coverage summary and disclaimer."""

    summary_notice: str
    disclaimer: str
    item_count: int
    measured_nutrient_count: int
    nutrients: tuple[NutrientSummaryEntry, ...]
    by_key: Mapping[str, NutrientSummaryEntry]


@dataclass(frozen=True, slots=True)
class _ParsedItem:
    display_name: str
    weight_g: float
    is_supplement: bool
    values: Mapping[str, float]
    measured_keys: frozenset[str]


def _coerce_item(raw: NutrientLogItem | NutrientItemDict) -> _ParsedItem:
    if isinstance(raw, NutrientLogItem):
        vals = {k: float(v) for k, v in raw.nutrients.items() if v is not None}
        avail = frozenset(raw.available_nutrients) if raw.available_nutrients is not None else frozenset(vals)
        return _ParsedItem(raw.display_name, max(0.0, float(raw.weight_g)), raw.is_supplement, vals, avail)

    vals: dict[str, float] = {}
    for nested in (raw.get("micronutrients"), raw.get("nutrients")):
        if nested:
            for k, v in nested.items():
                if v is not None:
                    vals[k] = float(v)

    energy = raw.get("energy_kcal")
    top_pairs: tuple[tuple[str, float | None], ...] = (
        ("energy_kcal", energy if energy is not None else raw.get("calories")),
        ("protein_g", raw.get("protein_g")), ("carbs_g", raw.get("carbs_g")),
        ("sugar_g", raw.get("sugar_g")), ("added_sugar_g", raw.get("added_sugar_g")),
        ("fibre_g", raw.get("fibre_g")), ("fat_g", raw.get("fat_g")),
        ("saturated_fat_g", raw.get("saturated_fat_g")), ("mufa_g", raw.get("mufa_g")),
        ("pufa_g", raw.get("pufa_g")), ("omega3_g", raw.get("omega3_g")),
    )
    for key, val in top_pairs:
        if val is not None:
            vals[key] = float(val)

    raw_avail = raw.get("available_nutrients")
    measured = frozenset(raw_avail) if raw_avail is not None else frozenset(vals)
    return _ParsedItem(
        display_name=str(raw.get("display_name", "Logged Food")),
        weight_g=max(0.0, float(raw.get("weight_g", 0.0))),
        is_supplement=bool(raw.get("is_supplement", False)),
        values=vals,
        measured_keys=measured,
    )


def _resolve_targets(targets: Mapping[str, float] | None, biological_sex: str | None) -> dict[str, float]:
    resolved = {spec[0]: spec[4] for spec in NUTRIENT_SPECS}
    for k, v in select_micronutrient_reference(biological_sex).items():
        if k in NUTRIENT_SPEC_BY_KEY:
            resolved[k] = float(v)
    if targets:
        for raw_key, val in targets.items():
            canonical = TARGET_KEY_ALIASES.get(raw_key, raw_key)
            if canonical in NUTRIENT_SPEC_BY_KEY and val is not None:
                resolved[canonical] = float(val)
    return resolved


def _classify_entry(
    key: str, unit: str, consumed: float, target: float | None, tul_limit: float | None, supp_mg_mg: float
) -> tuple[NutrientStatus, str | None, str]:
    supp_ul = MICRONUTRIENT_TUL["magnesium_supplement_mg"]
    if key == "magnesium_mg" and supp_mg_mg > supp_ul:
        warn = f"Supplemental magnesium ({supp_mg_mg:g} mg) exceeds daily supplement UL ({supp_ul:g} mg)."
        return "above_ul", warn, warn
    if tul_limit is not None and consumed > tul_limit:
        warn = f"Exceeds daily upper limit ({tul_limit:g} {unit}); review fortified foods or supplements."
        return "above_ul", warn, warn
    if target is None or target <= 0:
        return "on_track", None, "Measured from logged foods; no target limit set."

    pct = (consumed / target) * 100.0
    if key in MODERATION_NUTRIENTS:
        if pct > 100.0:
            return "high", None, f"Above suggested daily ceiling of {target:g} {unit}."
        return "on_track", None, f"Within suggested daily ceiling of {target:g} {unit}."
    if pct < 75.0:
        return "low", None, f"At {round(pct, 1)}% of daily reference ({target:g} {unit})."
    if pct <= 125.0:
        return "on_track", None, f"On track at {round(pct, 1)}% of daily reference ({target:g} {unit})."
    return "high", None, f"Above daily reference ({round(pct, 1)}% of {target:g} {unit})."


def compute_24_nutrient_summary(
    items: Sequence[NutrientLogItem | NutrientItemDict],
    targets: Mapping[str, float] | None = None,
    biological_sex: str | None = None,
) -> NutrientSummaryReport:
    """Compute honest 24-nutrient daily totals, coverage %, TUL cautions, and top contributors."""
    parsed = [_coerce_item(item) for item in items]
    resolved_targets = _resolve_targets(targets, biological_sex)
    total_weight = sum(p.weight_g for p in parsed)
    use_weight_cov = bool(parsed) and all(p.weight_g > 0 for p in parsed) and total_weight > 0

    entries: list[NutrientSummaryEntry] = []
    by_key: dict[str, NutrientSummaryEntry] = {}

    for key in TRACKED_24_NUTRIENT_KEYS:
        _, label, category, unit, _ = NUTRIENT_SPEC_BY_KEY[key]
        target, tul_limit = resolved_targets.get(key), UPPER_LIMITS.get(key)
        measured = [p for p in parsed if key in p.measured_keys or key in p.values]
        if not measured:
            entry = NutrientSummaryEntry(
                key=key, label=label, category=category, unit=unit, consumed=None, target=target,
                pct_of_target=None, status="not_available", measured_coverage_pct=0.0,
                tul_limit=tul_limit, tul_warning=None, top_contributors=(),
                explanation="Not available in logged foods — unmeasured nutrients are never shown as zero.",
            )
            entries.append(entry)
            by_key[key] = entry
            continue

        total_val = round(sum(p.values.get(key, 0.0) for p in measured), 3)
        supp_mg = sum(p.values.get("magnesium_mg", 0.0) for p in measured if p.is_supplement)
        cov = (sum(p.weight_g for p in measured) / total_weight) * 100.0 if use_weight_cov else (len(measured) / len(parsed)) * 100.0
        pct = round((total_val / target) * 100.0, 1) if target and target > 0 else None
        status, tul_warn, explanation = _classify_entry(key, unit, total_val, target, tul_limit, supp_mg)

        ranked = sorted(
            ((p.display_name, round(p.values.get(key, 0.0), 3)) for p in measured if p.values.get(key, 0.0) > 0),
            key=lambda pair: pair[1],
            reverse=True,
        )[:5] if total_val > 0 else []
        contribs = tuple(NutrientContributor(name, amt, unit, round((amt / total_val) * 100.0, 1)) for name, amt in ranked)
        entry = NutrientSummaryEntry(
            key=key, label=label, category=category, unit=unit, consumed=total_val, target=target,
            pct_of_target=pct, status=status, measured_coverage_pct=round(cov, 1),
            tul_limit=tul_limit, tul_warning=tul_warn, explanation=explanation, top_contributors=contribs,
        )
        entries.append(entry)
        by_key[key] = entry

    return NutrientSummaryReport(
        summary_notice=SUMMARY_NOTICE, disclaimer=SINGLE_DAY_DISCLAIMER, item_count=len(parsed),
        measured_nutrient_count=sum(1 for e in entries if e.status != "not_available"),
        nutrients=tuple(entries), by_key=by_key,
    )
