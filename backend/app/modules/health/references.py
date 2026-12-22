"""Traceable scientific & behavioural reference registry for VITAL calculation rules."""

from typing import Any, Final, TypedDict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.health.models import SourceRegistry

_VERIFIED_DATE: Final[str] = "2026-12-22"
_DEFAULT_REVIEWER: Final[str] = "engineering-verified-awaiting-clinician"
_DEFAULT_STATUS: Final[str] = "pending_clinical_signoff"


class ScientificReferenceEntry(TypedDict):
    """Typed primary-source registry record exposed via API and seeded into DB."""

    id: str
    org: str
    title: str
    source: str
    url: str
    publication_year: int
    version: str
    licence: str
    intended_population: str
    mapped_rule: str
    evidence_limitation: str
    last_verified_at: str
    reviewer: str
    review_status: str
    review_notes: str
    is_active: bool


def _ref(
    meta: tuple[str, str, int, str, str],
    text: tuple[str, str, str],
    scope: tuple[str, str, str, str],
) -> ScientificReferenceEntry:
    ref_id, org, year, version, licence = meta
    title, source, url = text
    population, mapped_rule, limitation, notes = scope
    return {
        "id": ref_id,
        "org": org,
        "title": title,
        "source": source,
        "url": url,
        "publication_year": year,
        "version": version,
        "licence": licence,
        "intended_population": population,
        "mapped_rule": mapped_rule,
        "evidence_limitation": limitation,
        "last_verified_at": _VERIFIED_DATE,
        "reviewer": _DEFAULT_REVIEWER,
        "review_status": _DEFAULT_STATUS,
        "review_notes": notes,
        "is_active": True,
    }


SCIENTIFIC_REFERENCES: Final[list[ScientificReferenceEntry]] = [
    _ref(
        ("who-pa-2020", "WHO", 2020, "2020", "CC BY-NC-SA 3.0 IGO"),
        ("WHO Guidelines on Physical Activity and Sedentary Behaviour", "WHO Guidelines on Physical Activity and Sedentary Behaviour", "https://www.who.int/publications/i/item/9789240015128"),
        ("Adults aged 18-64 and older adults", "Weekly aerobic (150-300 min moderate) and >= 2 strength days baseline", "General population guidance; medical conditions require clinical review.", "Primary WHO 2020 guideline verified; pending external clinician sign-off."),
    ),
    _ref(
        ("who-bmi-asia-pacific-2000", "WHO / IASO / IOTF", 2000, "2000", "Public Health Reference"),
        ("The Asia-Pacific Perspective: Redefining Obesity and Its Treatment", "WHO / IASO / IOTF Asia-Pacific BMI Consensus", "https://iris.who.int/handle/10665/206936"),
        ("South Asian and Asia-Pacific adults alongside global WHO adult BMI cutoffs", "Regional BMI cutoffs (< 18.5 underweight, 18.5-22.9 normal, 23.0-24.9 overweight, >= 25.0 obese)", "BMI does not distinguish fat from skeletal muscle; pair with WHtR and body-fat context.", "WHO WPRO Asia-Pacific consensus verified; pending external clinician sign-off."),
    ),
    _ref(
        ("nice-whtr-2022", "NICE / Ashwell", 2022, "CG189-2022", "NICE Open Content"),
        ("NICE Obesity Identification and Assessment: Waist-to-Height Ratio", "NICE CG189 / Ashwell Waist-to-Height Ratio Threshold (< 0.50)", "https://www.nice.org.uk/guidance/cg189"),
        ("Adults across ethnicities assessing central adiposity risk", "WHtR < 0.50 healthy, 0.50-0.59 increased central risk, >= 0.60 high risk", "Waist measurement accuracy depends on consistent tape placement.", "NICE 2022 WHtR threshold verified; pending external clinician sign-off."),
    ),
    _ref(
        ("mifflin-st-jeor-1990", "AJCN", 1990, "1990", "Peer-Reviewed Literature"),
        ("A New Predictive Equation for Resting Energy Expenditure in Healthy Individuals", "Mifflin-St Jeor Resting Energy Expenditure Equation (AJCN 1990)", "https://pubmed.ncbi.nlm.nih.gov/2305711/"),
        ("Healthy non-pregnant adults when body-fat percentage is unavailable", "Predictive BMR (+5 male / -161 female / neutral midpoint) and TDEE activity multipliers", "Can overestimate resting energy by ~5% to -7% in South Asian cohorts; surfaced as range.", "Mifflin-St Jeor 1990 primary formula verified; pending external clinician sign-off."),
    ),
    _ref(
        ("katch-mcardle-1996", "McArdle, Katch & Katch", 1996, "4th-ed", "Academic Reference"),
        ("Exercise Physiology: Energy, Nutrition, and Human Performance (Katch-McArdle REE)", "Katch-McArdle Lean-Body-Mass BMR Equation", "https://search.worldcat.org/isbn/9780683181036"),
        ("Adults providing valid body-fat percentage (5%-60%), including muscular athletes", "BMR = 370 + 21.6 * lean_body_mass_kg", "Accuracy depends on body-fat estimation method (consumer BIA has wider error than DXA).", "Katch-McArdle LBM equation verified; pending external clinician sign-off."),
    ),
    _ref(
        ("icmr-nin-dgi-2024", "ICMR-NIN", 2024, "2024", "Indian Public Health Guideline"),
        ("ICMR-NIN Dietary Guidelines for Indians (2024)", "ICMR-NIN Dietary Guidelines for Indians", "https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf"),
        ("Indian adult population", "Dietary fibre >= 25 g/d, free sugars < 5% kcal, saturated fat < 7% kcal, sodium < 2000 mg/d", "Population dietary guidance, not individualized medical nutrition therapy.", "ICMR-NIN DGI 2024 verified; pending external Indian dietitian sign-off."),
    ),
    _ref(
        ("icmr-nin-rda-2024", "ICMR-NIN", 2024, "2020-2024", "Indian Public Health Reference"),
        ("ICMR-NIN Nutrient Requirements and Recommended Dietary Allowances for Indians", "ICMR-NIN Recommended Dietary Allowances & Tolerable Upper Limits", "https://www.nin.res.in/RDA_Full_Report_2024.html"),
        ("Indian adult males and females (reference 65 kg M / 55 kg F)", "Sex-specific micronutrient RDAs (iron 19/29 mg, calcium 1000 mg, zinc 17/13.2 mg, B12 2.2 mcg) and ULs", "Single-day food logs cannot diagnose clinical micronutrient deficiencies.", "ICMR-NIN RDA/UL verified; pending external Indian dietitian sign-off."),
    ),
    _ref(
        ("issn-protein-2017", "ISSN", 2017, "2017", "Open Access Peer-Reviewed"),
        ("International Society of Sports Nutrition Position Stand: Protein and Exercise", "International Society of Sports Nutrition Position Stand: Protein and Exercise", "https://pubmed.ncbi.nlm.nih.gov/28642676/"),
        ("Exercising adults pursuing strength, hypertrophy, or lean-mass retention", "Protein scaling (1.3-1.8 g/kg/d); capped <= 0.9 g/kg/d when renal flag active", "High athletic protein targets are contraindicated without clearance in renal disease.", "ISSN 2017 protein stand verified; pending external clinician sign-off."),
    ),
    _ref(
        ("issn-diets-2017", "ISSN", 2017, "2017", "Open Access Peer-Reviewed"),
        ("International Society of Sports Nutrition Position Stand: Diets and Body Composition", "ISSN Diets and Body Composition Position Stand", "https://pubmed.ncbi.nlm.nih.gov/28630601/"),
        ("Adults pursuing sustainable fat loss or body-composition change", "Weekly loss cap (<= 0.75% BW/wk, <= 500 kcal/d) and adult energy floors (1500 M / 1200 F / 1350 default)", "Aggressive deficits are blocked for underweight, pregnancy, ED history, or cardiac flags.", "ISSN 2017 diets stand verified; pending external clinician sign-off."),
    ),
    _ref(
        ("acsm-rt-2026", "ACSM", 2026, "2026", "Academic Position Stand"),
        ("ACSM Resistance Training Position Stand", "ACSM Resistance Training Position Stand", "https://pubmed.ncbi.nlm.nih.gov/41843416/"),
        ("Healthy adults across beginner to advanced training levels", "Progressive overload, >= 2 weekly resistance days, and readiness-guided recovery spacing", "Exercise volume should adapt to soreness, equipment, and injury history.", "ACSM RT stand verified; pending external clinician sign-off."),
    ),
    _ref(
        ("efsa-water-2010", "EFSA", 2010, "2010", "EFSA Open Scientific Opinion"),
        ("Scientific Opinion on Dietary Reference Values for Water", "EFSA Dietary Reference Values for Water (2010)", "https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459"),
        ("Healthy adults across temperate and warm climates", "Weight-scaled hydration (35 mL/kg bounded 1600-4800 mL/d) plus <= 800 mL/hr EAH clearance caution", "Renal/heart fluid restrictions override general hydration equations.", "EFSA water opinion & EAH pacing verified; pending external clinician sign-off."),
    ),
    _ref(
        ("aasm-sleep-2015", "AASM / SRS", 2015, "2015", "Consensus Statement"),
        ("Recommended Amount of Sleep for a Healthy Adult: Joint Consensus Statement", "AASM & SRS Adult Sleep Duration Consensus (7-9 Hours)", "https://pubmed.ncbi.nlm.nih.gov/26039963/"),
        ("Adults aged 18-60+", "Recommended 7.0-9.0 hours nightly sleep target and readiness weighting", "Individual sleep needs and clinical sleep disorders vary beyond duration alone.", "AASM 2015 consensus verified; pending external clinician sign-off."),
    ),
    _ref(
        ("parq-plus-2024", "PAR-Q+ Collaboration", 2024, "2024", "Open Clinical Screening Tool"),
        ("Physical Activity Readiness Questionnaire for Everyone (PAR-Q+ 2024)", "PAR-Q+ Pre-Participation Health Screening (2024)", "https://eparmedx.com/",
        ),
        ("Adults initiating or increasing physical activity", "Any positive PAR-Q+, medical condition, pregnancy, or ED safeguard activates Conservative Mode", "Screening tool only; does not replace physician evaluation or exercise clearance.", "PAR-Q+ 2024 gating logic verified; pending external clinician sign-off."),
    ),
    _ref(
        ("habit-formation-2024", "Health Psychology", 2024, "2024", "Peer-Reviewed Meta-Analysis"),
        ("Habit Formation Systematic Review and Meta-analysis", "Habit Formation Systematic Review and Meta-analysis", "https://pubmed.ncbi.nlm.nih.gov/39685110/"),
        ("Adults adopting daily health habits", "Daily Missions cue-routine structure and flexible Rhythm recovery grace days", "Habit automaticity varies widely across individuals and contexts.", "Habit formation review verified; pending behavioral review."),
    ),
    _ref(
        ("bct-mhealth-2023", "Digital Health", 2023, "2023", "Peer-Reviewed Literature"),
        ("Behaviour Change Techniques and Mobile Health App Engagement", "Behaviour Change Techniques and Mobile Health App Engagement", "https://pubmed.ncbi.nlm.nih.gov/37794916/"),
        ("Digital health app users", "Autonomy-supportive goal setting, transparent explainers, and qualitative no-numbers option", "Engagement varies with user motivation and context.", "BCT review verified; pending behavioral review."),
    ),
    _ref(
        ("social-health-comp", "PMC Social Health", 2020, "2020", "Open Access Literature"),
        ("Social Health App and Social Comparison Research", "Social Health App and Social Comparison Research", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7755540/"),
        ("Social fitness platform participants", "Opt-in leaderboards, category fairness, and supportive Cheers over shaming comparisons", "Requires explicit privacy controls and opt-out settings.", "Social comparison review verified; pending behavioral review."),
    ),
]

SCIENTIFIC_REFERENCE_IDS: Final[frozenset[str]] = frozenset(
    entry["id"] for entry in SCIENTIFIC_REFERENCES
)
SCIENTIFIC_REFERENCES_BY_ID: Final[dict[str, ScientificReferenceEntry]] = {
    entry["id"]: entry for entry in SCIENTIFIC_REFERENCES
}

_SYNCED_META_FIELDS: Final[tuple[str, ...]] = (
    "org",
    "title",
    "publication_year",
    "url",
    "version",
    "licence",
    "intended_population",
    "mapped_rule",
    "evidence_limitation",
    "last_verified_at",
    "is_active",
)


def sync_source_registry(db: Session, *, commit: bool = True) -> list[SourceRegistry]:
    """Idempotently upsert SCIENTIFIC_REFERENCES into the source_registry DB table."""
    existing = {row.id: row for row in db.scalars(select(SourceRegistry)).all()}
    changed = False
    ordered_rows: list[SourceRegistry] = []
    for entry in SCIENTIFIC_REFERENCES:
        row = existing.get(entry["id"])
        if row is None:
            row = SourceRegistry(
                id=entry["id"],
                org=entry["org"],
                title=entry["title"],
                publication_year=entry["publication_year"],
                url=entry["url"],
                version=entry["version"],
                licence=entry["licence"],
                intended_population=entry["intended_population"],
                mapped_rule=entry["mapped_rule"],
                evidence_limitation=entry["evidence_limitation"],
                last_verified_at=entry["last_verified_at"],
                reviewer=entry["reviewer"],
                review_status=entry["review_status"],
                review_notes=entry["review_notes"],
                is_active=entry["is_active"],
            )
            db.add(row)
            changed = True
        else:
            for field_name in _SYNCED_META_FIELDS:
                target_val = entry[field_name]
                if getattr(row, field_name) != target_val:
                    setattr(row, field_name, target_val)
                    changed = True
            if row.review_status == "pending_clinical_signoff":
                for rev_field in ("reviewer", "review_notes"):
                    if getattr(row, rev_field) != entry[rev_field]:
                        setattr(row, rev_field, entry[rev_field])
                        changed = True
        ordered_rows.append(row)

    if changed and commit:
        db.commit()
    elif changed:
        db.flush()
    return ordered_rows


def _serialize_source_row(row: SourceRegistry) -> dict[str, Any]:
    static_entry = SCIENTIFIC_REFERENCES_BY_ID.get(row.id)
    return {
        "id": row.id,
        "org": row.org,
        "title": row.title,
        "source": static_entry["source"] if static_entry else row.title,
        "url": row.url,
        "publication_year": row.publication_year,
        "version": row.version,
        "licence": row.licence,
        "intended_population": row.intended_population,
        "mapped_rule": row.mapped_rule,
        "evidence_limitation": row.evidence_limitation,
        "last_verified_at": row.last_verified_at,
        "reviewer": row.reviewer,
        "review_status": row.review_status,
        "review_notes": row.review_notes,
        "is_active": row.is_active,
    }


def list_source_registry(db: Session) -> list[dict[str, Any]]:
    """Sync and read all scientific references from source_registry."""
    rows = sync_source_registry(db, commit=True)
    return [_serialize_source_row(row) for row in rows if row.is_active]
