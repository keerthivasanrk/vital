# 02 — Product Requirements & Technical Architecture (`VITAL`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md)  
**Scope:** Mobile-first consumer experience (`Today`, `Inbox`, `VITA`, `Pulse`, `You`, `Fuel`, `Flow`, `Train`, `Account Centre`) + FastAPI Backend APIs  
**Policy:** No sales funnels, pricing upsells, or dark patterns.

---

## 1. User Stories & Acceptance Criteria

### Epic 1 — Adaptive Multi-Persona Onboarding & DPDP Informed Consent
- **US-1.1 (Explicit DPDP Consent & Screening):** As an adult user (`18+`), I must explicitly review and opt into health-data processing consent (never pre-checked without visibility) and acknowledge VITAL's non-diagnostic wellness & specialized-condition boundary before creating an account.
  - **AC:** `RegisterRequest.dpdp_health_consent` defaults to `False` on the backend; `auth.tsx` renders an explicit consent toggle and non-diagnostic screening notice; registration fails with `400` if adult age `< 18` or health consent is not explicitly accepted.
- **US-1.2 (Complete 5-Stage Onboarding Persistence):** As a new user routed by my starting point (`gym`, `home`, `calisthenics`, `weight_management`, `general_wellness`), all stages `1..5` must persist cleanly so I start with a tailored 3–4 core mission focus rather than an overwhelming 11-item wall.
  - **AC:** `submit_onboarding_stage` persists stages `1`, `2` (measurements/body composition), `3` (primary/secondary goals), `4` (lifestyle/schedule/food preferences), and `5` (training preferences). `Today` highlights core missions first and excludes bedroom/sleep tasks (`wake_up`, `sleep_prep`, `recovery`) from camera verification.

### Epic 2 — Strict Live-Camera Verification & Dignified Error Recovery
- **US-2.1 (Server-Bound XP Integrity):** As a fair competitor, XP for verified activities must only be issued server-side from validated `ActivityEvidence` or verified workout/meal sessions—never from an unverified client-trusted XP endpoint.
  - **AC:** Remove/restrict arbitrary client XP minting on `/gamification/award-activity` (require a valid `evidence_id` owned by the user with `status == "evidence_accepted"` or verified session ownership; reject unverified client requests with `400`/`403`).
- **US-2.2 (Low-Light, Offline & Permission Recovery):** As a user in a dark or low-connectivity gym, I get a Torch/Flash toggle, immediate retry on `review_required` (no auto-dismiss), local offline pending queue (`Pending Sync`), and an OS Settings link if camera permission is permanently denied.
  - **AC:** `camera-verify.tsx` provides a Torch toggle, preserves modal state on `review_required` with a **Retry Capture** button, stores failed uploads into an on-device **Pending Verification Queue** (`AsyncStorage`/SecureStore) with retry sync, and offers `Linking.openSettings()` when `canAskAgain === false`.

### Epic 3 — Timezone-Accurate Nutrition, Hydration & Multi-Day Training
- **US-3.1 (Timezone-Aware Daily Windows):** As a user in India (`Asia/Kolkata`) or globally, my daily nutrition summary, hydration timeline, today's workout, and Rhythm streaks must reset at midnight in my configured `UserProfile.timezone`, not `UTC`.
  - **AC:** Backend helper `user_local_day_bounds(timezone_str)` using Python `zoneinfo.ZoneInfo` computes local start-of-day/date across `nutrition`, `fitness`, and `gamification`.
- **US-3.2 (Portion, Bowl Preset & Richness Consistency):** As a user logging Indian meals via Food Camera or Fuel Editor, changing portions (`-25g/+25g`), selecting Indian utensil presets (`small_katori`, `medium_bowl`, `large_bowl`), or toggling richness (`home_light`, `standard`, `restaurant_rich`) recalculates displayed calories/protein accurately using the same deterministic math as the backend.
  - **AC:** `camera-verify.tsx` exposes utensil preset & cooking-richness selectors and updates item calories/macros live on `-25g/+25g`; `fuel.tsx` preview uses the exact fat-multiplier delta (`0.90/1.20` on `fat_g`, ±`9 kcal/g`) matching `nutrition/calculator.py`.
- **US-3.3 (Multi-Day Split Variety):** As a trainee, my generated weekly workout plan varies exercises across training days (e.g., Upper / Lower / Core & Conditioning / Mobility) instead of repeating identical exercises every day.
  - **AC:** `generate_workout_plan` constructs distinct daily focus blocks across `weekly_days`.

### Epic 4 — Ethical Social, Category-Fair Battles & Explicit AI Confirmation
- **US-4.1 (Opt-In Leaderboards & True Category Ranking):** As a beginner or private user, new accounts default to `show_on_leaderboards = False` (opt-in) and `allow_messages_from = "chasers"`, and category leaderboards rank by actual category metrics (`consistency`, `walking`, `calisthenics`, `nutrition`).
  - **AC:** `UserSettings.show_on_leaderboards` defaults to `False`; `get_category_leaderboard` computes rankings per category (steps/walking sessions, calisthenics completions, meal logs, consistency streak/XP) rather than ignoring `category`.
- **US-4.2 (Explicit VITA Coach Confirmations):** As a user talking to VITA, dietary preference or memory changes must ask confirmation via `pending_action` before mutating my profile preferences.
  - **AC:** `coach/service.py` returns a `pending_action` (`save_diet_preference`) for `"no eggs"` / dietary changes and applies it only through `/coach/actions/execute`.

### Epic 5 — DPDP Completeness & WCAG 2.2 AA Accessibility
- **US-5.1 (Full DPDP Export, Consent Controls & Cascading Purge):** As a user, I can inspect and toggle my DPDP consents in Account Centre, download my actual exported records, and confirm account deletion via a modal that purges all PII (`UserProfile`, `HealthMeasurement`, `Meal`, `CoachMessage`, `CoachMemory`, `ActivityEvidence` files & metadata).
  - **AC:** `account-centre.tsx` includes a confirmation modal before deletion and consent toggles; `export_user_data` returns structured profile/measurement/meal/workout/XP records; `delete_user_account_dpdp` removes/anonymizes all user PII tables.
- **US-5.2 (WCAG AA Contrast, 44pt Targets, Reduced Motion & Error Resilience):**
  - **AC:** Raise `textMuted` (`#9AA8B5` / `#52606D` compliant >= 4.5:1) and light-mode text accent (`#3F6212`); enforce `minWidth: 44, minHeight: 44` on all interactive buttons; wire `reducedMotion` into `VitalBottomSheet` (`animationType`); add `accessibilityRole="progressbar"` on `ProgressRing` and `NutrientBar`; wrap async actions in `try/catch` error banners.

---

## 2. Target Architecture Spec

```text
Mobile (Expo SDK 58 / React Native 0.88)
 ├── ThemeProvider (Dark #0A1017 | Warm Light #F7F6F2 | System + Reduced Motion)
 ├── AuthProvider (SecureStore refresh tokens + EXPO_PUBLIC_API_BASE_URL)
 ├── OfflineEvidenceQueue (SecureStore-backed retry queue for gym/low-signal captures)
 ├── Reusable UI Kit (>= 44pt targets, WCAG AA contrast, progressbar semantics)
 └── 5-Position Nav (Today | Inbox | [VITA AI] | Pulse | You) + Fuel, Flow, Train, Battles, Account Centre
         │
         ▼ HTTPS REST (/api/v1)
FastAPI Modular Monolith (backend/app/)
 ├── Core: ZoneInfo user-local day bounds, Outbox, Idempotency, AuditLog, PBKDF2 + JWT rotation
 ├── Identity: 5-stage persistence, opt-in DPDP consents, privacy-safe defaults
 ├── Health & Nutrition: Deterministic v1.0.0 math, unified richness formula, Scientific Registry
 ├── Fitness: Multi-day split generator, calisthenics progressions, PRs, rest-aware Missions
 ├── Verification & Gamification: Evidence-bound XP (no client minting), category leaderboards
 ├── Coach: Confirmation-gated preference/action tools + reviewable memories
 └── Platform: Full DPDP record export & cascading PII purge + Admin console
```

---

## 3. Phase 2 Specification (`US-2.1` – `US-2.8`) — Versioned Science Engine, Clinical Governance & 13-Step Aura Onboarding

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§6)  
**Clinical Governance Companion:** [clinical-review-signoff-phase2.md](file:///c:/Users/keert/Documents/vital/docs/clinical-review-signoff-phase2.md) (*Pending external clinician & registered dietitian sign-off*)  
**Target Branch & Schema Revision:** `feat/phase-2-science-engine-onboarding` / Alembic `b9e2c4a1f803` (from `a7c4e1b2d904`)  
**Policy:** Deterministic math only (LLMs never compute targets), unticked granular DPDP consents, calm `18+` & Conservative Mode guardrails, and zero paywalls or dark patterns.

### 3.1 User Stories & Concrete Acceptance Criteria

#### `US-2.1` — Versioned Deterministic Science Engine (`vital-health-v2.0.0`)
As a VITAL user, every physiological metric and daily target must be calculated deterministically using peer-reviewed guidelines, explicit attribution metadata, and honest uncertainty bands rather than opaque estimates or LLM arithmetic.
- **Modular Package (`backend/app/modules/health/engine/`):** Replaces monolithic `engine.py` with cohesive pure modules (`__init__.py`, `constants.py`, `body.py`, `energy.py`, `nutrition.py`, `hydration_activity.py`, `conservative.py`, `explanations.py`), each `<= 250` pure LOC while re-exporting legacy Phase 0 dataclasses and functions via `__init__.py` for zero breaking changes.
- **Core Physiological & Nutritional Rules (`FORMULA_VERSION = "vital-health-v2.0.0"`):**
  - **Body Metrics (`body.py`):** Computes standard WHO BMI (`< 18.5 / 25.0 / 30.0`) alongside South Asian / Asia-Pacific cardiometabolic cutoffs (`< 18.5 / 23.0 / 25.0`) for South Asian country codes (`IN, PK, BD, LK, NP`), Ashwell/NICE Waist-to-Height Ratio (`WHtR >= 0.50` central adiposity risk indicator), muscular/lean-mass false-overweight protection (`body_fat_pct <= 16.0` or `muscle_mass_kg / weight_kg >= 0.45` at `BMI >= 25.0`), and graceful non-numeric handling when weight/height are omitted.
  - **Energy & South Asian BMR Calibration (`energy.py`):** Uses Katch-McArdle (`370 + 21.6 * LBM`) when valid `body_fat_pct` (`5%–60%`) is reported; otherwise Mifflin-St Jeor (`+5` male / `-161` female / midpoint neutral review pathway requiring professional review).
    - **South Asian BMR Calibration Disclosure:** Retains the published anchor equation and explicitly populates `bmr_uncertainty_note` disclosing the documented **`-5% to -7%` resting energy expenditure variance** observed in South Asian cohorts due to lower skeletal muscle-to-fat ratio, alongside `[calorie_range_min, calorie_range_max]` bands in `HealthTarget` so users and clinicians see realistic energy uncertainty rather than false single-integer precision.
    - **TDEE, Rate Caps & Safety Floors:** Applies the 5 `ACTIVITY_FACTORS` (`1.2` to `1.9`), caps weight-loss deficit at `<= 500 kcal/d` (`~0.5–1.0% BW/wk` conservative pace), and enforces adult calorie safety floors (`1500 kcal/d` male, `1200 kcal/d` female, `1350 kcal/d` neutral/default).
  - **Macros & ICMR-NIN 2020/2024 Micronutrients (`nutrition.py`):** Deterministic objective conflict arbitration; ISSN protein scaling (`1.3 g/kg` general, `1.6 g/kg` weight loss, `1.8 g/kg` hypertrophy/strength, safely capped under renal/medical constraints); fat `22–30%` floor; carbohydrate allocation for training load; ICMR-NIN 2024 dietary fibre (`>= 25–30 g/d`), sodium `< 2000 mg/d`, free sugars `< 5%` kcal, saturated fat `< 7–10%` kcal; sex-specific ICMR-NIN 2020/2024 adult RDAs (`iron`: `19 mg` M / `29 mg` F, `calcium`: `1000 mg`, `magnesium`: `440 mg` M / `370 mg` F, `zinc`: `17 mg` M / `13.2 mg` F, `folate`: `300 mcg` M / `220 mcg` F, `vitamin_b12`: `2.2 mcg`, `vitamin_c`: `80 mg` M / `65 mg` F, `vitamin_d`: `15 mcg / 600 IU`, `vitamin_a`: `1000 mcg` M / `840 mcg` F) paired with Tolerable Upper Limits (`MICRONUTRIENT_TUL`) for supplement caution.
  - **Hydration, Activity, Sleep & Readiness (`hydration_activity.py`):** Computes `30–35 mL/kg` fluid baseline bounded to `[1600, 4200] mL/d` (`<= 4800 mL/d` with workout/climate adjustments) paired with explicit Exercise-Associated Hyponatremia (EAH) hourly clearance warnings (`<= 500–1000 mL/hr` guidance); WHO 2020 aerobic/strength baseline (`150–300 min` moderate or `75–150 min` vigorous + `>= 2` resistance days/wk + steps); AASM/SRS `7–9 hours` adult sleep target; and transparent rule-based Readiness score skeleton with visible input factors.
  - **Structured Attribution (`explanations.py`):** Every target/metric calculation returns deterministic explanation payloads (`value`, `unit`, `range`, `formula`, `inputs`, `assumptions`, `source_ids`, `confidence`, `formula_version`, `conservative_adjustments`) powering *"Why this number?"* drawers.
- **AC:**
  - `FORMULA_VERSION == "vital-health-v2.0.0"` across `health_metrics` and `health_targets.engine_version`.
  - Golden worked-example tests and monotonicity/bounds property tests in `backend/tests/test_health_engine_v2.py` pass for every equation, South Asian cutoff/disclosure, RDA/TUL, EAH limit, and safety floor.
  - Legacy Phase 0 `/health/calculate/{bmi,bmr,tdee}` and `test_identity_and_health.py` suites pass without regression.

#### `US-2.2` — Database-Backed Source Registry & Scientific Reference Registry Screen
As a user or clinical auditor, I can inspect every guideline, publication year, intended population, evidence limitation, and clinical review status directly inside the app and verify that no unsourced physiological constants exist in code.
- **AC:**
  - `source_registry` table persists `id`, `org`, `title`, `publication_year`, `url`, `version`, `licence`, `intended_population`, `mapped_rule`, `evidence_limitation`, `last_verified_at`, `reviewer`, `review_status`, `review_notes`, and `is_active`, seeded with all verified Phase 2 guidelines (`who-pa-2020`, `who-bmi-asia-pacific-2000`, `nice-whtr-2022`, `mifflin-st-jeor-1990`, `katch-mcardle-1996`, `icmr-nin-dgi-2024`, `icmr-nin-rda-2020`, `issn-protein-2017`, `issn-diets-2017`, `acsm-rt-2026`, `efsa-water-2010`, `aasm-sleep-2015`, `parq-plus-2024`, `habit-formation-2024`, `bct-mhealth-2023`, `social-health-comp`).
  - `GET /api/v1/health/scientific-references` reads live records from `source_registry` (auto-seeding deterministically if empty), preserving `review_status = "pending_clinical_signoff"` transparently until external clinician sign-off is recorded.
  - `apps/mobile/app/scientific-references.tsx` renders the searchable/browsable Scientific Reference Registry linked from `Account Centre`, **Your Aura Plan Reveal**, and *"Why this number?"* sheets.
  - CI script `scripts/ci/check_health_sources.py` fails the build if any engine function returns missing/unregistered `source_ids` or introduces unsourced physiological magic constants.

#### `US-2.3` — Welcome 3-Slide Value Story & Read-Only Sample Day Preview
As a prospective adult user, I can understand VITAL's calm, privacy-first philosophy and explore a realistic read-only Sample Day before creating an account.
- **AC:**
  - `GET /api/v1/health/sample-day` is unauthenticated, read-only, deterministic, and returns `is_demo: true` along with sample schedule, fueling, hydration, and movement guidance without mutating DB state or awarding XP.
  - `apps/mobile/app/welcome.tsx` presents a 3-slide Value Story (`Aura` visual language, zero upsells) with a **"Try a sample day"** preview sheet/mode displaying `DemoBadge` prominently alongside **"Continue to Sign In / Sign Up"**.

#### `US-2.4` — Calm `18+` Age Gate, Body-Metrics Skip & No-Numbers Mode
As an adult user (or a person experiencing scale/calorie distress), I am respectfully verified as `18+`, never forced to enter body weight/height, and able to switch VITAL into **No-Numbers Mode**.
- **AC:**
  - `apps/mobile/app/auth.tsx` validates DOB client-side and server-side (`POST /api/v1/auth/register` rejects `< 18` with `400`/`422`); under-18 input displays a calm, non-punitive adult-only notice without persisting sensitive body measurements.
  - `health_measurements.weight_kg` and `height_cm` are nullable (`batch_alter_table`); submitting `"Prefer not to say"` / skipping body basics produces a qualitative baseline (`"qualitative_no_numbers"`, `7–9h` sleep, WHO `150+ min/wk` movement, `~2.0 L` hydration baseline) clearly marked as an estimated starter baseline.
  - `UserSettings` persists `no_numbers_mode` and `hide_weight_trends` (also editable from `Account Centre`); when active, numeric calorie, macro-gram, BMI, and weight-trend displays convert to qualitative range framing across **Your Aura Plan Reveal** and target readouts.

#### `US-2.5` — `PAR-Q+` Health Screening & Conservative Mode Guardrails
As a user with pre-existing conditions, medications, pregnancy/breastfeeding, active injuries, or disordered-eating sensitivity, VITAL screens gently and enables **Conservative Mode** automatically so plans stay safe and non-prescriptive.
- **AC:**
  - `user_health_screenings` stores `parq_responses`, `parq_flagged`, `conditions` (`diabetes`, `hypertension`, `kidney_disease`, `heart_condition`, `thyroid`, `pcos`, `gastro`), `medications`, `pregnancy_or_breastfeeding`, `injuries`, `ed_safeguard_flag`, `conservative_mode`, `conservative_reasons`, and `needs_clinical_review`.
  - `POST /api/v1/health/screening` and `GET /api/v1/health/screening` persist screening answers, compute `conservative_mode` + `conservative_reasons` deterministically (`conservative.py`), and trigger target recalculation (`recalculate_for_user`) immediately.
  - When `conservative_mode=True`: calorie deficits are blocked (`0 kcal` deficit) for `ed_safeguard_flag`, `pregnancy_or_breastfeeding`, `BMI < 18.5`, or cardiac/dizziness PAR-Q+ triggers (and gently bounded otherwise); `kidney_disease` caps protein at `0.8–1.0 g/kg`; VITA autonomous target changes are restricted (`needs_clinical_review=True`); and calm clinician-consultation guidance is attached.

#### `US-2.6` — Food Profile, Modality & Lifestyle Intake, Reminder Controls & Granular Unticked Consents
As a user setting up VITAL, I can record my cultural dietary pattern, training modalities, daily schedule, reminder boundaries, and explicit per-purpose DPDP consents without pre-checked boxes.
- **AC:**
  - `UserPreference` stores `dietary_pattern` (`vegetarian`, `eggitarian`, `non_vegetarian`, `vegan`, `jain`), `modalities` (array), `onboarding_draft` (resumable JSON), `notification_tone` (`gentle` default), `daily_reminder_cap` (`4` default), `quiet_hours_start` (`"22:30"`), and `quiet_hours_end` (`"07:00"`).
  - `POST /api/v1/users/me/onboarding/stage` supports steps `1..13` (plus string step key / `skipped` tracking and `onboarding_draft` persistence) while preserving full backward compatibility for Phase 0 callers submitting integer stages `1..5` (and honoring `identity !-> health` decoupling via `register_onboarding_stage_handler`).
  - Five granular optional DPDP consent keys (`photo_analysis`, `ai_personalization`, `sensor_health_sync`, `analytics_telemetry`, `marketing_updates`) strictly default to `False` (unticked) until explicitly toggled by the user via `PUT /api/v1/users/me/consents` or onboarding consent submission, with immutable `audit_logs` entries on every change.

#### `US-2.7` — Your Aura Plan Reveal, *"Why This Number?"* & Guardrailed Overrides
As a newly onboarded user, I can inspect my personalized daily Aura Plan, tap any target to read its deterministic calculation proof and sources, or adjust targets within safe clinical boundaries.
- **AC:**
  - `GET /api/v1/health/aura-plan` returns active `health_targets` (`calorie_target_kcal`, `calorie_range_min`, `calorie_range_max`, macros, fibre, hydration, steps, sleep, micronutrients), `no_numbers_mode`, `conservative_mode`, `bmr_uncertainty_note`, per-metric deterministic *"Why this number?"* structured explainers (`explanations`), and linked `source_registry` citations.
  - Interactive overrides call `PUT /api/v1/health/targets/custom`, enforcing adult calorie floors (`1500/1200/1350`) and Conservative Mode deficit/protein guards (rejecting unsafe overrides with RFC 7807 `422` `VitalAppError`).
  - Mobile Aura Plan Reveal opens an accessible `BottomSheet` for each *"Why this number?"* card and links directly to `apps/mobile/app/scientific-references.tsx`.

#### `US-2.8` — Contextual Permissions Preview & 1-Tap First Win Onboarding Completion
As a user finishing onboarding, I see clear privacy explanations before OS permission dialogs and complete a 1-tap starter healthy action to enter `Today` with earned Momentum.
- **AC:**
  - Step 12 renders pre-prompt rationale cards (Camera private bucket isolation / Notifications / Health Sync) with equal-weight **"Skip for now"** options.
  - `POST /api/v1/onboarding/first-win` accepts starter choice (`log_water` or `mobility_starter`), verifies user identity, awards **`+15 VITAL XP`** (`T0_SELF_REPORT`) idempotently via `xp_ledger` with `source_event_key = f"onboarding_first_win:{user_id}"` (strictly once per user; replay returns existing grant without double-minting), marks `onboarding_completed = True` if finalizing, and navigates cleanly to `/(tabs)`.

---

### 3.2 Phase 2 API Contract Overview

| Endpoint | Method | Auth | Domain | Purpose & Contract Notes |
|---|---|---|---|---|
| `/api/v1/health/sample-day` | `GET` | Public | `health` | Unauthenticated read-only Sample Day preview (`is_demo=True`, sample targets/schedule, zero DB writes). |
| `/api/v1/health/scientific-references` | `GET` | Public | `health` | Reads active `source_registry` rows (org, title, year, url, version, licence, intended_population, mapped_rule, evidence_limitation, review_status). |
| `/api/v1/health/screening` | `GET`, `POST` | JWT | `health` | Reads/saves `UserHealthScreening` (`PAR-Q+`, conditions, meds, pregnancy, injuries, ED flag), computes `conservative_mode`, triggers `recalculate_for_user`. |
| `/api/v1/health/aura-plan` | `GET` | JWT | `health` | Returns active targets, `[calorie_range_min, calorie_range_max]`, `bmr_uncertainty_note`, `no_numbers_mode`, per-card deterministic *"Why this number?"* explainers, and source citations. |
| `/api/v1/health/targets/custom` | `PUT` | JWT | `health` | Updates editable user target overrides while clamping/enforcing calorie floors and Conservative Mode limits (`422` `VitalAppError` on unsafe requests). |
| `/api/v1/users/me/onboarding/stage` | `POST` | JWT | `identity` (+ registered `health` handlers) | Persists resumable steps `1..13` (backward-compatible with `1..5`), `skipped` metadata, `onboarding_draft`, dietary pattern, modalities, reminder cadence, and dispatches registered `health` handlers cleanly without violating `import-linter`. |
| `/api/v1/users/me/consents` | `GET`, `PUT` | JWT | `identity` | Manages core + 5 optional DPDP consents (`photo_analysis`, `ai_personalization`, `sensor_health_sync`, `analytics_telemetry`, `marketing_updates`), defaulting `False`, writing `audit_logs`. |
| `/api/v1/onboarding/first-win` | `POST` | JWT | `gamification` / `identity` | Idempotent 1-tap starter (`log_water` / `mobility_starter`) awarding `+15 XP` (`T0_SELF_REPORT`) once per user (`source_event_key = onboarding_first_win:{user_id}`). |

---

### 3.3 Alembic Migration `b9e2c4a1f803` Summary

**Revision:** `b9e2c4a1f803_phase2_science_engine_and_onboarding.py` (`down_revision = "a7c4e1b2d904"`) — uses SQLite-safe `batch_alter_table` and `sa.false()` / `sa.true()` defaults with verified `upgrade -> downgrade -> upgrade` reversibility.

| Table | Change Type | Columns & Semantics |
|---|---|---|
| `source_registry` | **CREATE** | `id` PK (`String`), `org`, `title`, `publication_year`, `url`, `version`, `licence`, `intended_population`, `mapped_rule`, `evidence_limitation`, `last_verified_at`, `reviewer`, `review_status` (default `"pending_clinical_signoff"`), `review_notes`, `is_active` (`sa.true()`). |
| `user_health_screenings` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`, unique), `parq_responses` JSON, `parq_flagged` (`sa.false()`), `conditions` JSON, `medications` JSON, `pregnancy_or_breastfeeding` (`sa.false()`), `injuries` JSON, `ed_safeguard_flag` (`sa.false()`), `conservative_mode` (`sa.false()`), `conservative_reasons` JSON, `needs_clinical_review` (`sa.false()`), `updated_at`. |
| `health_measurements` | **ALTER (`batch`)** | `weight_kg` -> `nullable=True`; `height_cm` -> `nullable=True` (supports `"Prefer not to say"` skips). |
| `health_metrics` | **ALTER (`batch`)** | Add `source_ids` JSON (`"[]"`), `bmr_uncertainty_note` (`String(512)`, nullable — carries South Asian `-5% to -7%` BMR disclosure). |
| `health_targets` | **ALTER (`batch`)** | Add `engine_version` (`String(32)`, default `"vital-health-v2.0.0"`), `source_ids` JSON (`"[]"`), `explanations` JSON (`"{}"`), `conservative_mode` (`sa.false()`), `calorie_range_min` (`Integer`, nullable), `calorie_range_max` (`Integer`, nullable). |
| `user_settings` | **ALTER (`batch`)** | Add `no_numbers_mode` (`sa.false()`), `hide_weight_trends` (`sa.false()`). |
| `user_preferences` | **ALTER (`batch`)** | Add `dietary_pattern` (`String(32)`, nullable), `modalities` JSON (`"[]"`), `onboarding_draft` JSON (`"{}"`), `notification_tone` (`String(24)`, server_default `"gentle"`), `daily_reminder_cap` (`Integer`, server_default `"4"`), `quiet_hours_start` (`String(16)`, server_default `"22:30"`), `quiet_hours_end` (`String(16)`, server_default `"07:00"`). |

---

### 3.4 South Asian BMR Calibration Disclosure Policy

1. **Why Disclosed Instead of Silently Mutated:** Peer-reviewed metabolic body-composition research (e.g., Wouters-Adriaens & Westerterp, PMID `18719650`) demonstrates that Western-derived predictive equations (Mifflin-St Jeor) can overestimate resting energy expenditure by roughly **`5% to 7%` (up to ~10% in specific cohorts)** in South Asian adults due to lower lean skeletal mass at equivalent BMI.
2. **Engine Implementation (`energy.py`):**
   - Retain published Mifflin-St Jeor (`+5 / -161`) or Katch-McArdle (`370 + 21.6 * LBM` when reliable body-fat % is available) as the deterministic anchor value (`bmr_kcal`).
   - Emit an explicit `bmr_uncertainty_note` for South Asian country profiles (`IN, PK, BD, LK, NP`) or unmeasured lean mass, disclosing the **`-5% to -7%` resting energy variance**.
   - Compute and persist `[calorie_range_min, calorie_range_max]` alongside `calorie_target_kcal` (respecting calorie safety floors) and surface both the band and uncertainty rationale inside **Your Aura Plan Reveal** -> *"Why this number?"*.
```
