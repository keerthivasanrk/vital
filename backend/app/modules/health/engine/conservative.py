"""PAR-Q+ screening and Conservative Mode clinical safety rule evaluator."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

from app.modules.health.engine.constants import FORMULA_VERSION, MAX_SAFE_DEFICIT_KCAL

_CARDIAC_FLAGS = frozenset(
    {
        "chest_pain",
        "dizziness",
        "loss_of_consciousness",
        "syncope",
        "shortness_of_breath",
        "cardiac",
        "heart_condition",
        "arrhythmia",
    }
)
_RENAL_FLAGS = frozenset({"kidney_disease", "renal", "renal_disease", "ckd"})
_ED_FLAGS = frozenset({"ed_history", "eating_disorder"})


def _default_conservative_sources() -> list[str]:
    return ["parq-plus-2024", "icmr-nin-dgi-2024", "issn-diets-2017"]


@dataclass(frozen=True, slots=True)
class ConservativeProfile:
    """Deterministic safety envelope derived from PAR-Q+ and health screening inputs."""

    active: bool
    triggers: list[str] = field(default_factory=list)
    block_deficit: bool = False
    max_deficit_kcal: int = MAX_SAFE_DEFICIT_KCAL
    max_protein_per_kg: float | None = None
    protein_note: str | None = None
    suggest_no_numbers: bool = False
    needs_clinical_review: bool = False
    restricted_vita_authority: bool = False
    notices: list[str] = field(default_factory=list)
    source_ids: list[str] = field(default_factory=_default_conservative_sources)
    formula_version: str = FORMULA_VERSION


def _norm_tokens(values: Sequence[str]) -> list[str]:
    return [v.strip().lower().replace(" ", "_") for v in values if v and v.strip()]


def evaluate_conservative_mode(
    *,
    parq_flagged: bool = False,
    parq_red_flags: Sequence[str] = (),
    parq_responses: Mapping[str, bool] | None = None,
    conditions: Sequence[str] = (),
    medications: Sequence[str] = (),
    pregnancy_or_breastfeeding: bool = False,
    injuries: Sequence[str] = (),
    ed_safeguard_flag: bool = False,
    age_years: int | None = None,
    bmi: float | None = None,
    waist_to_height_ratio: float | None = None,
) -> ConservativeProfile:
    """Evaluate PAR-Q+, medical, pregnancy, injury, and ED flags into safety guards."""
    triggers: list[str] = []
    notices: list[str] = []
    source_ids: list[str] = _default_conservative_sources()

    block_deficit = False
    max_deficit = MAX_SAFE_DEFICIT_KCAL
    max_protein: float | None = None
    protein_note: str | None = None
    suggest_no_numbers = False
    needs_clinical_review = False

    parq_true_keys = [
        k.strip().lower().replace(" ", "_")
        for k, val in (parq_responses or {}).items()
        if val is True
    ]
    red_flags = set(_norm_tokens(parq_red_flags)) | set(parq_true_keys)
    norm_conditions = _norm_tokens(conditions)
    norm_meds = _norm_tokens(medications)
    norm_injuries = _norm_tokens(injuries)
    any_parq = parq_flagged or bool(red_flags)

    if red_flags & _CARDIAC_FLAGS or set(norm_conditions) & _CARDIAC_FLAGS:
        triggers.append("parq_cardiac_or_red_flag")
        block_deficit = True
        needs_clinical_review = True
        notices.append(
            "Cardiac, chest-pain, or dizziness screening indicator noted: calorie deficits are paused and physician clearance is advised before strenuous exercise (PAR-Q+)."
        )
    elif any_parq:
        triggers.append("parq_flagged")
        max_deficit = min(max_deficit, 200)
        needs_clinical_review = True
        notices.append(
            "PAR-Q+ screening indicator noted: intensity and deficits stay conservative until you review exercise readiness with a qualified clinician."
        )

    if pregnancy_or_breastfeeding:
        triggers.append("pregnancy_or_breastfeeding")
        block_deficit = True
        needs_clinical_review = True
        notices.append(
            "Pregnancy or breastfeeding selected: weight-loss deficits are blocked; confirm energy and micronutrient plans with your obstetrician or registered dietitian."
        )

    if ed_safeguard_flag or (set(norm_conditions) & _ED_FLAGS):
        triggers.append("ed_safeguard")
        block_deficit = True
        suggest_no_numbers = True
        needs_clinical_review = True
        notices.append(
            "Care-first safeguard active: calorie deficits are blocked and No-Numbers Mode is recommended to keep focus on calm nourishment and energy."
        )

    if bmi is not None and bmi < 18.5:
        triggers.append("underweight_bmi")
        block_deficit = True
        notices.append(
            "Weight-loss deficits are blocked when BMI is below 18.5; nourishment defaults to maintenance or supportive recovery."
        )

    if set(norm_conditions) & _RENAL_FLAGS:
        triggers.append("kidney_renal")
        max_protein = 0.9
        max_deficit = min(max_deficit, 200)
        needs_clinical_review = True
        protein_note = (
            "Protein scaled conservatively (<= 0.9 g/kg) due to kidney/renal history; confirm exact targets with a registered renal dietitian."
        )
        notices.append(protein_note)
        source_ids.append("issn-protein-2017")

    other_conditions = [
        c for c in norm_conditions if c not in (_CARDIAC_FLAGS | _RENAL_FLAGS | _ED_FLAGS)
    ]
    if other_conditions:
        triggers.extend(f"condition_{c}" for c in other_conditions)
        max_deficit = min(max_deficit, 250)
        needs_clinical_review = True
        notices.append(
            "Reported medical context keeps energy changes gentle (<= 250 kcal/day deficit); share your plan with a qualified healthcare professional."
        )

    if norm_meds:
        triggers.append("medications")
        max_deficit = min(max_deficit, 250)
        needs_clinical_review = True
        notices.append(
            "Active medications reported: VITA maintains conservative targets and advises checking nutrition/exercise interactions with your clinician."
        )

    if norm_injuries:
        triggers.append("active_injury")
        needs_clinical_review = True
        notices.append(
            "Active injury noted: training sessions emphasize pain-free mobility and gentle progression until cleared."
        )
        source_ids.append("acsm-rt-2026")

    if age_years is not None and age_years >= 65:
        triggers.append("older_adult_65_plus")
        max_deficit = min(max_deficit, 300)
        notices.append(
            "Age 65+ prioritization: preserve lean muscle and functional balance alongside gentle energy targets (WHO 2020)."
        )
        source_ids.append("who-pa-2020")

    if waist_to_height_ratio is not None and waist_to_height_ratio >= 0.60:
        notices.append(
            "Waist-to-height ratio >= 0.60: sustainable movement and routine clinician check-ins are encouraged (NICE CG189)."
        )
        source_ids.append("nice-whtr-2022")

    active = bool(triggers)
    unique_sources = list(dict.fromkeys(source_ids))
    return ConservativeProfile(
        active=active,
        triggers=triggers,
        block_deficit=block_deficit,
        max_deficit_kcal=0 if block_deficit else max_deficit,
        max_protein_per_kg=max_protein,
        protein_note=protein_note,
        suggest_no_numbers=suggest_no_numbers,
        needs_clinical_review=needs_clinical_review,
        restricted_vita_authority=active,
        notices=notices,
        source_ids=unique_sources,
    )
