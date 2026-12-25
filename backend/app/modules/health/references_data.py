"""Primary-source scientific & technical reference catalog for VITAL."""

from typing import Final, TypedDict

_VERIFIED_DATE: Final[str] = "2026-12-22"
_PHASE4_VERIFIED_DATE: Final[str] = "2026-12-25"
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
    *,
    verified_at: str = _VERIFIED_DATE,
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
        "last_verified_at": verified_at,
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
        ("Physical Activity Readiness Questionnaire for Everyone (PAR-Q+ 2024)", "PAR-Q+ Pre-Participation Health Screening (2024)", "https://eparmedx.com/"),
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
    _ref(
        ("maughan-bhi-2016", "AJCN / Maughan et al.", 2016, "2016", "Peer-Reviewed Literature"),
        ("A randomized trial to assess the potential of different beverages to affect hydration status: development of a beverage hydration index", "Maughan et al. Beverage Hydration Index (AJCN 2016, PMID 26702122)", "https://pubmed.ncbi.nlm.nih.gov/26702122/"),
        ("Healthy adults hydrating across water, dairy/buttermilk, tea/coffee, and electrolyte beverages", "FLOW v2 beverage autonomy and BHI-informed effective hydration factors alongside <= 800 mL/hr EAH pacing", "4-hour acute trial in fasted males; fluid retention varies by sweat rate, climate, and renal status.", "Maughan 2016 BHI study (PMID 26702122) verified; pending external clinician sign-off."),
        verified_at=_PHASE4_VERIFIED_DATE,
    ),
    _ref(
        ("acsm-progression-2009", "ACSM", 2009, "2009", "Academic Position Stand"),
        ("Progression Models in Resistance Training for Healthy Adults", "ACSM 2-for-2 Double Progression & Periodized Deloads (MSSE 2009, PMID 19204579)", "https://pubmed.ncbi.nlm.nih.gov/19204579/"),
        ("Novice, intermediate, and advanced healthy adults performing resistance training", "TRAIN v2 2-for-2 double progression (2-10% load step after +1-2 reps across 2 sessions) and readiness-guided deloads", "Progression pacing depends on sleep, soreness, technique quality, and clinical clearance.", "ACSM 2009 progression stand (PMID 19204579) verified; pending external clinician sign-off."),
        verified_at=_PHASE4_VERIFIED_DATE,
    ),
    _ref(
        ("movenet-apache-2021", "Google Research / TensorFlow", 2021, "Lightning/Thunder-2021", "Apache-2.0"),
        ("Next-Generation Pose Detection with MoveNet and TensorFlow Lite", "Google MoveNet On-Device Pose Estimation (Apache 2.0, 2021)", "https://github.com/tensorflow/tfjs-models/tree/master/pose-detection"),
        ("Experimental opt-in Form Lens Spike users on EAS Development Build devices (form_lens_spike=False default)", "On-device ephemeral 17-keypoint pose cues without cloud video retention or biometric faceprints", "Experimental spike only; 2D angle heuristics vary with camera framing and never diagnose injury.", "Google MoveNet Apache 2.0 technical reference verified; pending external clinician sign-off."),
        verified_at=_PHASE4_VERIFIED_DATE,
    ),
]
