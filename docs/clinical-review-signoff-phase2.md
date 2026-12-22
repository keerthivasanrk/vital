# Phase 2 Clinical & Registered Dietitian Review Sign-Off Checklist (`VITAL`)

> **Review Status: PENDING EXTERNAL HUMAN CLINICAL & DIETITIAN SIGN-OFF — Engineering-verified against primary literature only; not yet signed by a licensed physician or registered dietitian.**

**Target Engine Version:** `vital-health-v2.0.0` (`backend/app/modules/health/engine/`)  
**Database Registry:** `source_registry` (`Alembic b9e2c4a1f803`)  
**Product Policy:** Non-diagnostic adult wellness (`18+` only). Zero medical diagnosis, treatment, or cure claims (`AGENTS.md` §2.2 & §2.5).  
**Release Gate:** Production activation of Conservative Mode condition parameters and South Asian nutrition/hydration guidance requires human review and signature from a licensed Indian physician and a Registered Dietitian (RD). This checklist records primary-literature reference anchors and planned `vital-health-v2.0.0` engineering targets only — **no clinical sign-off is claimed or inferred**, and engineering execution verification remains gated on Phase 2 implementation and `test_health_engine_v2.py`.

---

## 1. Reviewer Sign-Off Block (Leave Blank Until Signed Externally)

| Role | Full Name | Registration / License No. | Organization / Credentials | Signature | Date (YYYY-MM-DD) | Overall Verdict |
|---|---|---|---|---|---|---|
| **External Licensed Physician (MD / MBBS)** | | | | | | `[ ] Approved` `[ ] Revisions Required` |
| **External Registered Dietitian (RD / Sports Nutritionist)** | | | | | | `[ ] Approved` `[ ] Revisions Required` |
| **Internal Engineering Verification Lead** | Phase 2 Docs & Governance Author (Primary Literature Cross-Check Only) | N/A (Non-Clinical) | VITAL Engineering | *Pending code & test execution (non-clinical)* | 2026-12-22 | `PENDING CLINICAL SIGN-OFF` |

---

## 2. Anthropometric Cutoffs & Body Composition Screening

| Rule / Cutoff | Engine Constant / Value | Primary Source & Verified URL | Engineering Check | Clinician Review Status | Reviewer Notes |
|---|---|---|---|---|---|
| **WHO Global Adult BMI Cutoffs** | `< 18.5` Underweight; `18.5–24.9` Normal; `25.0–29.9` Overweight; `>= 30.0` Obese (`kg/m^2`) | WHO Asia-Pacific / Global BMI Reference ([IRIS 10665/206936](https://iris.who.int/handle/10665/206936)) | Spec'd for `engine/body.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **South Asian / Asian Indian BMI Cutoffs** (`IN, PK, BD, LK, NP`) | `< 18.5` Underweight; `18.5–22.9` Normal; `23.0–24.9` Overweight; `>= 25.0` Obese | WHO/IASO/IOTF Asia-Pacific 2000 ([IRIS 10665/206936](https://iris.who.int/handle/10665/206936)); Misra et al. 2009 ([PubMed 19582986](https://pubmed.ncbi.nlm.nih.gov/19582986/)); ICMR-NIN DGI 2024 ([PDF](https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf)) | Spec'd for `engine/body.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **Waist-to-Height Ratio (WHtR) Risk Threshold** | `< 0.50` Healthy central adiposity; `0.50–0.59` Increased risk; `>= 0.60` High risk | NICE Guideline NG246 (updating CG189) / Ashwell ([NICE NG246](https://www.nice.org.uk/guidance/ng246)) | Spec'd for `engine/body.py` (0.50 baseline in `engine.py`) | `[ ] Pending` | |
| **High Lean/Muscle Mass False-Overweight Guard** | Suppression of weight-loss trigger note when `BMI >= 25.0` AND (`body_fat_pct <= 16.0` OR `muscle_mass_kg / weight_kg >= 0.45`) | Clinical body-composition screening safeguard; avoids misclassifying muscular athletes | Spec'd for `engine/body.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **Non-Numeric / `Prefer not to say` Pathway** | `weight_kg = None` or `height_cm = None` -> qualitative movement/sleep/hydration starter baseline (`no BMI/deficit`) | Ethical wellness & ED-prevention safeguard (`01-psych-research.md` §6.3) | Spec'd for `engine/body.py` & `energy.py` | `[ ] Pending` | |

---

## 3. Energy Equations, South Asian Variance, Floors & Rate Caps

| Rule / Equation | Engine Constant / Value | Primary Source & Verified URL | Engineering Check | Clinician Review Status | Reviewer Notes |
|---|---|---|---|---|---|
| **Mifflin-St Jeor Resting Energy Expenditure** | Male: `10*W + 6.25*H - 5*A + 5`; Female: `10*W + 6.25*H - 5*A - 161`; Neutral: midpoint + `requires_professional_review=True` | Mifflin et al. 1990 ([PubMed 2305711](https://pubmed.ncbi.nlm.nih.gov/2305711/)) | Spec'd for `engine/energy.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **Katch-McArdle Lean-Mass REE** | `370 + 21.6 * LBM_kg` when valid `body_fat_pct` in `[5.0%, 60.0%]` | McArdle, Katch & Katch *Exercise Physiology* (`katch-mcardle-1996`) | Spec'd for `engine/energy.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **South Asian Resting-Energy Calibration Disclosure** | Explicit `bmr_uncertainty_note` disclosing **`-5% to -7%` potential overestimation** vs Western validation cohorts + `[calorie_range_min, calorie_range_max]` energy band | Wouters-Adriaens & Westerterp ([PubMed 18719650](https://pubmed.ncbi.nlm.nih.gov/18719650/)) | Spec'd for `engine/energy.py` | `[ ] Pending` | |
| **TDEE Physical Activity Multipliers** | `sedentary: 1.2`, `lightly_active: 1.375`, `moderately_active: 1.55`, `very_active: 1.725`, `extremely_active: 1.9` | Standard factorial activity scaling paired with WHO 2020 movement guidance | Spec'd for `engine/constants.py` & `energy.py` (baseline in `engine.py`) | `[ ] Pending` | |
| **Weekly Weight-Loss Pace & Deficit Cap** | Default deficit bounded `<= 500 kcal/d` (`~0.5–1.0%` BW/wk conservative ceiling); `0 kcal` deficit if `BMI < 18.5` | ISSN Position Stand: Diets and Body Composition 2017 ([PubMed 28630601](https://pubmed.ncbi.nlm.nih.gov/28630601/)) | Spec'd for `engine/energy.py` | `[ ] Pending` | |
| **Minimum Adult Calorie Safety Floors** | Male `>= 1500 kcal/d`, Female `>= 1200 kcal/d`, Neutral/Default `>= 1350 kcal/d` (applied to targets and custom overrides) | Clinical lower energy safety limits against micronutrient shortfall & lean loss (`issn-diets-2017`) | Spec'd for `engine/constants.py` & `energy.py` (baseline in `engine.py`) | `[ ] Pending` | |

---

## 4. Macronutrients & ICMR-NIN 2020 / 2024 Micronutrient RDAs & TULs

| Nutrient / Guideline | Adult Male Target | Adult Female Target | Tolerable Upper Limit (TUL) / Cap | Primary Source & Verified URL | Engineering Check | Dietitian Review Status |
|---|---|---|---|---|---|---|
| **Protein Scaling (Healthy Active Adults)** | `1.3 g/kg` (general), `1.6 g/kg` (fat loss), `1.8 g/kg` (hypertrophy/strength) | Same scaling; reduced in renal Conservative Mode (`0.8–1.0 g/kg`) | Renal Conservative cap `0.8–1.0 g/kg` | ISSN Position Stand: Protein & Exercise 2017 ([PubMed 28642676](https://pubmed.ncbi.nlm.nih.gov/28642676/)) | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Dietary Fat Floor & Ceiling** | `22%–30%` of kcal (`>= 30–35 g/d` minimum floor) | Same | Saturated fat `< 7%–10%` of total energy | ICMR-NIN DGI 2024 ([PDF](https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf)) | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Dietary Fibre, Free Sugar & Sodium** | Fibre `>= 25–30 g/d` (`14 g / 1000 kcal`) | Same | Free sugar `< 5%` kcal; Sodium `< 2000 mg/d` (`< 5 g` salt) | ICMR-NIN DGI 2024 ([PDF](https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf)) | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Iron** | `19 mg/day` | `29 mg/day` | **`45 mg/day`** (TUL) | ICMR-NIN RDA 2020 / 2024 ([NIN Portal](https://www.nin.res.in/), [RDA 2024](https://www.nin.res.in/RDA_Full_Report_2024.html)) | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Calcium** | `1000 mg/day` | `1000 mg/day` | **`2500 mg/day`** (TUL) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Magnesium** | `440 mg/day` | `370 mg/day` | **`350 mg/day`** (*pharmacological/supplemental Mg TUL; excludes food Mg*) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Zinc** | `17 mg/day` | `13.2 mg/day` | **`40 mg/day`** (TUL) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Folate (B9, DFE)** | `300 mcg/day` | `220 mcg/day` | **`1000 mcg/day`** (TUL, synthetic folic acid) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Vitamin B12** | `2.2 mcg/day` | `2.2 mcg/day` | **Not set** (flagged informational only for Veg/Vegan/Jain patterns) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Vitamin C** | `80 mg/day` | `65 mg/day` | **`2000 mg/day`** (TUL) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Vitamin D** | `15 mcg` (`600 IU/day`) | `15 mcg` (`600 IU/day`) | **`4000 IU/day`** (`100 mcg/day` TUL) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |
| **Vitamin A (RAE)** | `1000 mcg/day` | `840 mcg/day` | **`3000 mcg/day`** (TUL, preformed retinol only) | ICMR-NIN RDA 2020 / 2024 | Spec'd for `engine/nutrition.py` | `[ ] Pending` |

> **Single-Day Micronutrient Disclaimer:** Daily food logs provide informational estimates only and cannot diagnose micronutrient deficiency or toxicity (`AGENTS.md` §2.2).

---

## 5. Hydration, Exercise-Associated Hyponatremia (EAH) Ceiling, Activity & Sleep

| Rule / Threshold | Engine Constant / Value | Primary Source & Verified URL | Engineering Check | Clinician Review Status | Reviewer Notes |
|---|---|---|---|---|---|
| **Baseline Daily Fluid Guidance** | `30–35 mL/kg/day` bounded to `[1600, 4200] mL/day` (`<= 4800 mL/day` max with workout/climate adjustments) | EFSA Scientific Opinion on Dietary Reference Values for Water 2010 ([EFSA Journal 1459](https://www.efsa.europa.eu/en/efsajournal/pub/1459.htm)) | Spec'd for `engine/hydration_activity.py` | `[ ] Pending` | |
| **EAH Hourly Clearance & Over-Hydration Ceiling** | Explicit safety warning against rapid intake exceeding normal renal free-water clearance (`~500–1000 mL/hr`) and total ceiling caution (`> 4800 mL/day`) | Hew-Butler et al., 3rd International EAH Consensus Statement 2015 ([PubMed 26102445](https://pubmed.ncbi.nlm.nih.gov/26102445/)) | Spec'd for `engine/hydration_activity.py` | `[ ] Pending` | |
| **Adult Physical Activity Baseline** | `150–300 min/wk` moderate OR `75–150 min/wk` vigorous aerobic + `>= 2` muscle-strengthening days/wk + step guidance | WHO Guidelines on Physical Activity and Sedentary Behaviour 2020 ([WHO 9789240015128](https://www.who.int/publications/i/item/9789240015128)) | Spec'd for `engine/hydration_activity.py` | `[ ] Pending` | |
| **Resistance Training Progression & Spacing** | Progressive overload, balanced multi-day split spacing, fatigue-aware recovery | ACSM Resistance Training Position Stand 2026 ([PubMed 41843416](https://pubmed.ncbi.nlm.nih.gov/41843416/)) | Spec'd for `engine/hydration_activity.py` | `[ ] Pending` | |
| **Adult Sleep Target** | `>= 7 hours/night` (`7–9 h` recommended daily window) | AASM & Sleep Research Society Consensus Statement 2015 ([PubMed 26039963](https://pubmed.ncbi.nlm.nih.gov/26039963/)) | Spec'd for `engine/hydration_activity.py` | `[ ] Pending` | |

---

## 6. PAR-Q+ Pre-Exercise Screening & Conservative Mode Condition Rules

**Primary Screening Reference:** The 2024 Physical Activity Readiness Questionnaire for Everyone (`PAR-Q+`, Warburton, Bredin, Jamnik & Gledhill — [ePARmed-X+](https://eparmedx.com)).

| Screening Trigger / Condition | Automated Conservative Mode Action in `conservative.py` | Clinician Clearance Guidance Surfaced | Clinician Review Status | Reviewer Notes |
|---|---|---|---|---|
| **Any `PAR-Q+` "Yes" Answer** (chest pain, dizziness/loss of consciousness, bone/joint issue, prescribed heart/BP meds, physician-advised activity limit) | Sets `conservative_mode = True`, `needs_clinical_review = True`; lowers intensity guidance, blocks aggressive deficits (blocks all deficits on cardiac/dizziness flags) | *"Before starting or increasing exercise intensity, obtain medical clearance from a qualified physician (PAR-Q+ follow-up)."* | `[ ] Pending` | |
| **`pregnancy_or_breastfeeding = True`** | **Deficit strictly blocked (`0 kcal` deficit; maintenance/nourishment only)**; high-impact exercise warning; `needs_clinical_review = True` | *"Consult your OB/GYN or qualified clinician for individualized pregnancy/lactation energy, micronutrient, and movement guidance."* | `[ ] Pending` | |
| **`ed_safeguard_flag = True`** | **Deficit strictly blocked (`0 kcal` deficit)**; encourages `no_numbers_mode` & `hide_weight_trends`; suppresses weight-loss messaging | *"Supports calm non-numeric habits only; please work with an eating-disorder-informed clinician or therapist."* | `[ ] Pending` | |
| **`BMI < 18.5`** (Underweight) | **Deficit strictly blocked (`0 kcal` deficit)**; sets safe maintenance/nourishment baseline | *"Calorie deficits are disabled below BMI 18.5; consult a clinician if unintentional weight loss occurs."* | `[ ] Pending` | |
| **`kidney_disease`** | **Protein capped at conservative `0.8–1.0 g/kg/day`**; blocks high-protein athletic targets (`1.6–1.8 g/kg`) and high hydration pushes; `needs_clinical_review = True` | *"Renal conditions require individualized physician/renal-dietitian protein, fluid, potassium, and sodium limits."* | `[ ] Pending` | |
| **`heart_condition` / `hypertension`** | **Deficit blocked on cardiac risk** or tightly bounded; caps high-intensity interval pushes; emphasizes low-to-moderate steady pacing; `needs_clinical_review = True` | *"Confirm safe heart-rate/intensity zones and sodium limits with your cardiologist or physician."* | `[ ] Pending` | |
| **`diabetes` / Active Glucose-Lowering `medications`** | Gentle steady energy pacing (avoids sharp fasting/aggressive deficits); highlights medication-hypoglycemia awareness; `needs_clinical_review = True` | *"Coordinate meal timing, carbohydrate changes, and training sessions with your physician/endocrinologist."* | `[ ] Pending` | |
| **`thyroid` / `pcos` / `gastro`** | Avoids extreme energy restriction (`deficit <= 300 kcal` or maintenance); emphasizes South Asian BMR uncertainty & symptom pacing; `needs_clinical_review = True` | *"Condition-specific medication and dietary triggers require clinician/RD tailoring."* | `[ ] Pending` | |
| **Active `injuries`** | Flags joint/load sparing in training recommendations (`needs_clinical_review = True` for acute/severe injuries) | *"Avoid painful ranges of motion; seek physiotherapist or physician evaluation before progressive loading."* | `[ ] Pending` | |
| **VITA AI Authority Boundary (All Conservative Mode Users)** | Sets `needs_clinical_review = True`; restricts VITA coach from proposing autonomous calorie deficits or intensity escalations | Explicit non-diagnostic boundary banner across Aura Plan Reveal and VITA Coach | `[ ] Pending` | |

---

## 7. Audit Attestation Before Production Enablement

- [ ] Physician reviewed and approved Section 2 (`BMI/WHtR`), Section 3 (`BMR/South Asian variance/floors`), Section 5 (`Hydration/EAH`), and Section 6 (`PAR-Q+` & Conservative Mode medical triggers).
- [ ] Registered Dietitian reviewed and approved Section 3 (`Calorie deficits/floors`) and Section 4 (`Macros`, `ICMR-NIN 2020/2024 RDAs & TULs`, `Vegan/Vegetarian/Jain` guidance).
- [ ] `source_registry.review_status` rows updated from `"pending_clinical_signoff"` to `"approved"` with real reviewer names and verification timestamps in production database migration/admin audit only **after** signed checklist is filed.
