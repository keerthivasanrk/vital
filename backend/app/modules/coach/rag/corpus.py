"""Idempotent seeder and deterministic 64-dim trigram+token embedder for license-safe RAG."""

import hashlib
import math
import re
from typing import Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.coach.models_v2 import VitaRagChunk
from app.modules.health.references import SCIENTIFIC_REFERENCES_BY_ID

EMBEDDING_DIM: Final[int] = 64

_RESTRICTED_QUERY_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)(?:\bifct[_\s-]?2017\b|verbatim\s+textbook|raw\s+copyrighted|copyrighted\s+excerpt|"
    r"full\s+textbook\s+chapter|reproduce\s+textbook)"
)

# Tuple fields: (source_id, section, summary_text, keywords)
RAG_GUIDELINE_CHUNKS: Final[tuple[tuple[str, str, str, tuple[str, ...]], ...]] = (
    (
        "icmr-nin-dgi-2024",
        "Indian Dietary Fibre, Sugar, Fat & Sodium Balance",
        "For Indian adults, ICMR-NIN 2024 guidelines emphasize >= 25 g/day dietary fibre from dals, whole grains, and vegetables, keeping free sugars under 5% of energy, saturated fat below 7% of energy, and sodium below 2000 mg/day.",
        ("fibre", "fiber", "sugar", "sodium", "salt", "saturated", "indian", "icmr", "nin", "dal", "vegetables"),
    ),
    (
        "icmr-nin-rda-2024",
        "Indian Adult Micronutrient RDAs & Tolerable Upper Limits",
        "ICMR-NIN 2024 defines sex-specific adult micronutrient RDAs (iron 19 mg male / 29 mg female, calcium 1000 mg, zinc 17 / 13.2 mg, vitamin B12 2.2 mcg) and Tolerable Upper Limits for supplements; a single day's log never diagnoses a deficiency.",
        ("micronutrient", "rda", "iron", "calcium", "zinc", "b12", "vitamin", "supplement", "tul", "upper", "limit", "icmr"),
    ),
    (
        "who-pa-2020",
        "Weekly Aerobic Movement & Muscle-Strengthening Baseline",
        "WHO 2020 recommends adults accumulate 150-300 minutes of moderate aerobic activity (or 75-150 vigorous) weekly alongside >= 2 days of muscle-strengthening work, while limiting prolonged sedentary time and honoring medical clearance.",
        ("who", "aerobic", "cardio", "walking", "steps", "strength", "activity", "minutes", "sedentary", "weekly"),
    ),
    (
        "who-bmi-asia-pacific-2000",
        "South Asian & Asia-Pacific Adult BMI Thresholds",
        "Asia-Pacific BMI cutoffs classify < 18.5 kg/m2 as underweight, 18.5-22.9 as normal, 23.0-24.9 as overweight, and >= 25.0 as obesity to reflect cardiometabolic risk in South Asian adults; BMI is always paired with waist context and never blocks muscle nuance.",
        ("bmi", "south", "asian", "indian", "underweight", "overweight", "cutoffs", "weight", "asia", "pacific"),
    ),
    (
        "nice-whtr-2022",
        "Waist-to-Height Ratio Central Adiposity Screening",
        "NICE CG189 advises keeping waist circumference under half of height: WHtR < 0.50 reflects healthy central proportion, 0.50-0.59 indicates increased central risk, and >= 0.60 warrants gentle lifestyle support and routine clinical check-ins.",
        ("waist", "height", "whtr", "nice", "central", "adiposity", "ratio", "0.50"),
    ),
    (
        "acsm-rt-2026",
        "Resistance Training Volume, Frequency & Injury Adaptation",
        "ACSM resistance guidelines support >= 2 weekly strength sessions targeting major muscle groups (typically 10-20 weekly sets per muscle group across trained lifters), adapting exercise choice, tempo, and load around soreness, equipment, and injuries.",
        ("acsm", "resistance", "strength", "hypertrophy", "sets", "volume", "muscle", "injury", "soreness", "gym", "home"),
    ),
    (
        "acsm-progression-2009",
        "ACSM 2-for-2 Double Progression & Periodized Deloads",
        "Under the ACSM 2-for-2 rule, when you complete 1-2 reps above your top rep target across two consecutive sessions with clean form, increase load by ~2.5 kg (upper) or ~5 kg (lower) or advance calisthenics progressions; periodic deload weeks trim set volume ~45%.",
        ("progression", "double", "2-for-2", "overload", "deload", "reps", "weight", "calisthenics", "acsm", "load"),
    ),
    (
        "issn-protein-2017",
        "Sports Nutrition Protein Scaling & Renal Safety Cap",
        "ISSN guidance scales protein to 1.3 g/kg/day for general fitness, 1.6 g/kg/day during sustainable fat loss, and up to 1.8 g/kg/day for hypertrophy distributed across meals; when renal/kidney risk is flagged, protein is capped conservatively at <= 0.9 g/kg/day.",
        ("protein", "issn", "hypertrophy", "muscle", "loss", "kidney", "renal", "g/kg", "recovery", "satiety"),
    ),
    (
        "issn-diets-2017",
        "Sustainable Calorie Deficits & Clinical Safety Floors",
        "ISSN body-composition guidance bounds sustainable fat loss to <= 0.75% body weight/week and <= 500 kcal/day deficit while upholding adult calorie floors (1500 male / 1200 female / 1350 default); deficits are blocked for underweight BMI, pregnancy, ED risk, or cardiac flags.",
        ("calorie", "deficit", "floor", "1200", "1500", "fat", "loss", "weight", "issn", "safe", "sustainable", "underweight"),
    ),
    (
        "efsa-water-2010",
        "Daily Fluid Baseline & Exercise-Associated Hyponatremia Pacing",
        "EFSA-informed fluid targets start near 35 mL/kg/day (bounded 1600-4800 mL/day across warm climate and training duration) paired with a <= 800 mL/hour pacing caution to avoid exercise-associated hyponatremia; clinician fluid limits always take priority.",
        ("hydration", "water", "fluid", "efsa", "hyponatremia", "eah", "800", "ml", "climate", "sweat", "renal"),
    ),
    (
        "maughan-bhi-2016",
        "Beverage Hydration Index (BHI) & Everyday Drink Retention",
        "Maughan et al. (2016) showed beverages vary in short-term fluid retention: plain water serves as the 1.0 reference while milk, ORS, buttermilk/chaas, tea, and coffee contribute distinct effective hydration fractions alongside steady hourly sipping.",
        ("bhi", "beverage", "maughan", "milk", "buttermilk", "chaas", "tea", "coffee", "ors", "electrolyte", "hydration"),
    ),
    (
        "aasm-sleep-2015",
        "Adult Sleep Duration & Readiness Recovery Window",
        "The AASM and Sleep Research Society recommend 7.0-9.0 hours of regular nightly sleep for adults to support metabolic balance, cognitive focus, and training recovery; shorter sleep lowers next-day readiness and favors lighter movement.",
        ("sleep", "aasm", "recovery", "rest", "readiness", "hours", "fatigue", "circadian", "insomnia"),
    ),
    (
        "parq-plus-2024",
        "PAR-Q+ Pre-Participation Screening & Conservative Mode",
        "PAR-Q+ screening routes chest pain, dizziness, fainting, cardiac history, pregnancy, renal disease, active injuries, or disordered-eating safeguards into Conservative Mode, blocking aggressive deficits and advising qualified physician clearance.",
        ("parq", "screening", "conservative", "chest", "dizziness", "pregnancy", "medical", "clearance", "safety"),
    ),
    (
        "mifflin-st-jeor-1990",
        "Mifflin-St Jeor Resting Energy & South Asian Uncertainty Range",
        "Mifflin-St Jeor estimates resting energy expenditure from weight, height, age, and sex (+5 male / -161 female / midpoint) before TDEE activity scaling; because it can overestimate resting energy by 5-7% in South Asian adults, VITAL displays an adaptive calibration range.",
        ("bmr", "tdee", "mifflin", "energy", "resting", "expenditure", "south", "asian", "calibration", "range"),
    ),
    (
        "katch-mcardle-1996",
        "Katch-McArdle Lean-Body-Mass Energy Estimate",
        "When valid body-fat percentage (5-60%) is known, Katch-McArdle estimates resting energy from lean body mass (370 + 21.6 * LBM kg), helping muscular users avoid under-estimation while noting consumer BIA scale variance compared to clinical DXA.",
        ("katch", "mcardle", "lean", "mass", "body", "fat", "bmr", "bia", "dxa"),
    ),
)


def is_restricted_excerpt_query(query: str) -> bool:
    """Detect requests asking for non-commercial datasets (IFCT_2017) or verbatim textbook text."""
    return bool(_RESTRICTED_QUERY_RE.search(query))


def embed_text(text: str, dims: int = EMBEDDING_DIM) -> list[float]:
    """Build a deterministic unit-norm hashed dense vector from word tokens and char trigrams."""
    vec = [0.0] * dims
    cleaned = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    tokens = [tok for tok in cleaned.split() if len(tok) >= 2]
    if not tokens:
        return vec

    features: list[tuple[str, float]] = [(f"w:{tok}", 2.0) for tok in tokens]
    joined = " ".join(tokens)
    for idx in range(max(0, len(joined) - 2)):
        tri = joined[idx : idx + 3]
        if tri.strip():
            features.append((f"t:{tri}", 1.0))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        raw_int = int.from_bytes(digest, "little")
        bucket = raw_int % dims
        sign = 1.0 if ((raw_int >> 8) & 1) == 0 else -1.0
        vec[bucket] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm <= 0.0:
        return vec
    return [round(v / norm, 6) for v in vec]


def seed_rag_corpus(db: Session, *, commit: bool = True) -> list[VitaRagChunk]:
    """Idempotently seed paraphrased, commercially permitted guideline chunks into VitaRagChunk."""
    existing = {
        (row.source_id, row.section): row for row in db.scalars(select(VitaRagChunk)).all()
    }
    changed = False
    seeded: list[VitaRagChunk] = []

    for source_id, section, summary_text, keywords in RAG_GUIDELINE_CHUNKS:
        ref = SCIENTIFIC_REFERENCES_BY_ID[source_id]
        emb_input = f"{ref['title']} {section} {' '.join(keywords)} {summary_text}"
        emb = embed_text(emb_input)
        kw_list = list(keywords)
        row = existing.get((source_id, section))
        if row is None:
            row = VitaRagChunk(
                source_id=source_id,
                title=ref["title"],
                section=section,
                year=ref["publication_year"],
                licence=ref["licence"],
                url=ref["url"],
                is_paraphrased_summary=True,
                commercial_redistribution_allowed=True,
                summary_text=summary_text,
                keywords_json=kw_list,
                embedding_json=emb,
            )
            db.add(row)
            changed = True
        else:
            updates = {
                "title": ref["title"],
                "year": ref["publication_year"],
                "licence": ref["licence"],
                "url": ref["url"],
                "is_paraphrased_summary": True,
                "commercial_redistribution_allowed": True,
                "summary_text": summary_text,
                "keywords_json": kw_list,
                "embedding_json": emb,
            }
            for fname, target in updates.items():
                if getattr(row, fname) != target:
                    setattr(row, fname, target)
                    changed = True
        seeded.append(row)

    if changed and commit:
        db.commit()
    elif changed:
        db.flush()
    return seeded
