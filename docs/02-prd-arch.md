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

---

## 4. Phase 3 Specification (`US-3.1` – `US-3.9`) — FUEL v2, Multi-Source Food Catalog & Food Intelligence

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§7)  
**Target Branch & Schema Revision:** `feat/phase-3-fuel-v2` / Alembic `c4d1e8a2f709` (from `b9e2c4a1f803`)  
**Feature Flags:** `photo_food_estimation` (`True`), `photo_food_assist_only` (`True` default — manual confirm mode), `open_food_facts_lookup` (`True`), `demo_food_provider` (`False` in `production`)  
**Policy:** Deterministic nutrition & household yield arithmetic, honest `"Not available"` vs `0` micronutrient provenance, strict commercial licensing gates (`IFCT_2017` disabled without verified license), non-shaming ED-safe UX (`"best-fit plan for today"`, `No-Numbers Mode`), and zero paywalls or upsells.

### 4.1 User Stories & Concrete Acceptance Criteria

#### `US-3.1` — Multi-Source Canonical Food Catalog, Licensing & Bulk Ingestion CLI
As a VITAL user and platform maintainer, my food catalog must combine richly curated Indian home dishes and global whole ingredients from commercially compliant open datasets while strictly isolating unlicensed sources and deduplicating across providers deterministically.
- **Seeded Canonical Catalog (`120+` Foods):** Expands baseline seed data from `15` to **`120+`** Indian and global foods plus composite dishes across verified `food_sources`:
  - `INDB` (`CC_BY_4_0`, `commercial_allowed=True`, attribution `"Indian Nutrient Databank (INDB), Anuvaad & University of Edinburgh (CC BY 4.0)"`)
  - `USDA_FDC` (`CC0_PUBLIC_DOMAIN`, `commercial_allowed=True`, attribution `"USDA FoodData Central (CC0)"`)
  - `OPEN_FOOD_FACTS` (`ODBL_DBCL`, `commercial_allowed=True`, attribution `"Contains data from Open Food Facts, available under the Open Database License (ODbL)."`)
  - `VITAL_CURATED_IN` (`PROPRIETARY_INTERNAL`, `commercial_allowed=True`)
  - `IFCT_2017` (`COMMERCIAL_PERMISSION_REQUIRED`, **`commercial_allowed=False`** unless `VITAL_IFCT_COMMERCIAL_LICENSE_VERIFIED=True` in runtime config)
- **Rich Food Metadata:** Stores `dietary_tags` (`vegetarian`, `eggitarian`, `vegan`, `jain_safe`, `allium_free`, `fasting_navratri`, `gluten_free`, `dairy_free`, `alcohol`, `supplement`), `verified`, `moderation_status`, `allergens`, `available_nutrients`, `serving_options` (piece weights & utensil links), regional `FoodAlias` entries, and `nutrient_basis` (`cooked` / `raw`).
- **Bulk Ingestion CLI (`backend/scripts/ingest_food_datasets.py`):** Ingests `USDA FDC` JSON/CSV, `INDB` CSV/JSON, `Open Food Facts` JSONL, and license-flagged `IFCT 2017` files with deterministic dedupe & merge precedence (**`INDB > USDA_FDC > OPEN_FOOD_FACTS > VITAL_CURATED_IN`**), barcode uniqueness handling, allergen tagging, and automatic alias generation. Refuses `--source ifct` unless `--confirm-ifct-commercial-license` and verified config are explicitly provided.
- **AC:**
  - Seeded catalog exposes `>= 120` commercially active canonical foods across `INDB`, `USDA_FDC`, and `VITAL_CURATED_IN`.
  - Unlicensed `IFCT_2017` rows are never returned in `/nutrition/foods/search`, `/nutrition/offline-catalog`, `/nutrition/next-meal`, `/nutrition/meal-plan`, or CLI exports (`pytest` gate enforced).
  - Bulk ingestion CLI deterministically deduplicates overlapping foods according to source precedence and rejects unlicensed `IFCT_2017` ingestion attempts.

#### `US-3.2` — Fuzzy/Phonetic Localized Search & Offline Syncable Catalog (`< 100 ms` Builder Math)
As a user typing regional transliterations (`dahi`, `thayir`, `paruppu`, `aval`) or editing meals in low-signal kitchens, search must resolve phonetic variants accurately and Meal Builder adjustments must update locally in `< 100 ms`.
- **Phonetic & Fuzzy Search (`backend/app/modules/nutrition/search.py`):** Normalizes queries via Soundex/metaphone phonetic encoding + edit-distance ranking across `Food.canonical_name` and `FoodAlias` (`dahi / curd / thayir`, `paruppu / dal`, `chapati / roti`, `aval / poha`), filtering strictly on `Food.is_active`, `FoodSource.commercial_allowed`, and optional dietary/fasting filters (`jain_safe`, `vegetarian`, `vegan`, `fasting_navratri`, `allium_free`).
- **Offline Syncable Catalog (`GET /api/v1/nutrition/offline-catalog`):** Delivers a compact versioned snapshot (`foods`, `aliases`, `servings`, `yields`, `densities`) cached on-device (`apps/mobile/src/lib/offlineFoodCache.ts`), keeping the mobile JS bundle `<= 15.00 MiB` while enabling synchronous offline search and pure-TS Meal Builder arithmetic (`apps/mobile/src/lib/mealBuilderMath.ts`) in **`< 100 ms`**.
- **AC:**
  - Queries for `"thayir"`, `"dahi"`, `"paruppu"`, and common misspellings rank matching canonical dishes accurately; `jain_safe=true` excludes onion/garlic/root items.
  - `GET /api/v1/nutrition/offline-catalog` excludes restricted `IFCT_2017` items and provides all density, serving, and yield metadata required offline.
  - Client `mealBuilderMath.test.ts` benchmarks Meal Builder recalculation under `< 100 ms` per update.

#### `US-3.3` — Household Meal Builder, `My Bowls`, FAO/INFOODS Densities & Meal Lifecycle
As a user logging home-cooked Indian or global meals, I can log using calibrated household utensils, adjust cooking oil/richness, expand composite recipes into editable ingredients, split shared family pots, and edit or copy meals in `<= 3` taps.
- **FAO/INFOODS v2.0 Densities & `My Bowls` (`densities.py` & `/api/v1/nutrition/utensils`):** Seeds FAO/INFOODS v2.0 density constants (cooked rice `~0.70 g/mL`, legumes/dal `~0.75–0.80 g/mL`, milk `~1.03 g/mL`, buttermilk `~1.022 g/mL`, cooking oils `~0.914–0.927 g/mL`) and persists user-calibrated utensil volumes (`user_utensil_presets`, e.g., `small_katori`, `medium_bowl`, `large_bowl`, `cup`, `glass`).
- **Household Meal Builder & Editor (`apps/mobile/app/fuel/meal/[id].tsx`, `recipes.py`, `calculator.py`, `meals.py`):**
  - Supports household units (`small_katori`, `medium_bowl`, `large_bowl`, `cup`, `tbsp`, `tsp`, `glass`, `roti`, `piece`, `g`), added cooking oil/ghee (`added_oil_g`), `cooking_richness` (`home_light` `0.90`, `standard` `1.00`, `restaurant_rich` `1.20` fat scaling), and **shared-meal / leftover yield splitting** (`shared_servings`, `consumed_fraction`).
  - Expands composite dishes (*Dal Tadka*, *Vegetable Poha*, *Rajma Chawal*, *Paneer Bhurji*) into editable ingredient rows and supports **Save as My Recipe** (`input_method="recipe"`).
  - Supports editing & deleting logged meals (`PUT /api/v1/nutrition/meals/{meal_id}`, `DELETE /api/v1/nutrition/meals/{meal_id}`) and 1-tap **Copy Yesterday** (`POST /api/v1/nutrition/meals/copy-yesterday`).
- **AC:**
  - `My Bowls` presets persist per user and recompute gram weights via `volume_ml * density_g_per_ml` consistently on client and server.
  - Shared-meal splitting (`shared_servings=3`, `consumed_fraction=0.5`) scales meal/item totals deterministically and stores provenance fields on `meals`/`meal_items`.
  - Composite dish expansion populates individual ingredient rows, Save as My Recipe persists reusable recipes, and `PUT`/`DELETE` meal + `copy-yesterday` routes pass integration tests and enforce `<= 3` tap quick logging from saved/recent items (`<= 5` taps from Photo Assist).

#### `US-3.4` — 24-Nutrient Detail, Honest `"Not Available"` Provenance & `TUL` Cautions
As a user inspecting daily micronutrients, VITAL must distinguish genuinely `0` values from unmeasured nutrients so I am never misled by false deficiency alerts.
- **24 Tracked Nutrients (`nutrient_analytics.py`):** Expands tracked nutrients from `16` to **24**: `energy`, `protein`, `carbs`, `sugar`, `added_sugar`, `fibre`, `fat`, `saturated_fat`, `monounsaturated_fat`, `polyunsaturated_fat`, `sodium`, `potassium`, `calcium`, `iron`, `magnesium`, `zinc`, `vitamin_a`, `vitamin_b12`, `vitamin_c`, `vitamin_d`, `vitamin_e`, `vitamin_k`, `folate`, `omega3`.
- **Coverage & Status Semantics:** Tracks `available_nutrients` per food and computes `measured_coverage_pct` per daily nutrient. When `0` logged foods/items report a given nutrient, status explicitly returns **`"not_available"`** (`"Not available in logged foods"`, never displaying a misleading `0`); measured nutrients return `low | on_track | high | above_ul`, `ICMR-NIN 2020/2024` sex-specific RDAs, `MICRONUTRIENT_TUL` cautions (`above_ul`), `top_contributors`, and the single-day non-deficiency explainer.
- **Mobile Nutrient Detail (`apps/mobile/app/fuel/nutrients.tsx`):** Displays all 24 nutrients grouped cleanly with coverage badges, `accessibilityRole="progressbar"` indicators, TUL caution banners, and top food contributors today.
- **AC:**
  - Unmeasured nutrients across logged meals report `status == "not_available"` and `measured_coverage_pct == 0.0` instead of `consumed == 0.0` with `"low"`.
  - Measured `0.0` values (`available_nutrients` explicitly includes the nutrient key at `0.0`) report `measured_coverage_pct > 0` and `"low"` / `"on_track"` appropriately.
  - Exceeding `MICRONUTRIENT_TUL` surfaces `status == "above_ul"` and a calm caution banner.

#### `US-3.5` — Guards on Targets Editor (`Recommended` vs `Custom`, Reset & Conservative Mode Lock)
As a user viewing or tailoring daily nutrition targets on FUEL Home, VITAL clearly labels my `"best-fit plan for today"` as a range, honors `No-Numbers Mode`, and enforces clinical safety floors and Conservative Mode locks on overrides.
- **Recommended vs Custom + Reset:** FUEL Home (`apps/mobile/app/fuel/index.tsx`) displays `[calorie_range_min..calorie_range_max]` (or qualitative cues in `No-Numbers Mode`) with `"best-fit plan for today"` framing (never `"perfect diet"`). Targets Editor allows toggling **Recommended** vs **Custom** (`PUT /api/v1/health/targets/custom`) and 1-tap **Reset to Recommended** (`POST /api/v1/health/targets/reset`).
- **Safety Floors & Conservative Lock:** Rejects custom overrides below adult calorie floors (`1500` M / `1200` F / `1350` default kcal/d) or violating **Conservative Mode** (`0 kcal` deficit lock for `ed_safeguard_flag`, `pregnancy_or_breastfeeding`, `BMI < 18.5`, cardiac/dizziness triggers; renal protein cap) with RFC 7807 `422` `VitalAppError` and calm explanation.
- **AC:**
  - Custom targets persist cleanly, Reset to Recommended restores deterministic `vital-health-v2.0.0` targets, and unsafe/Conservative-violating overrides return `422` without mutating active targets.
  - `No-Numbers Mode` hides numeric calories/macro grams across FUEL Home, Nutrient Detail, and Targets Editor while preserving non-numeric balance guidance.

#### `US-3.6` — `"What should I eat next?"` Deterministic Recommender & Weekly Meal Plan v1 + Shopping List
As a user deciding what to eat next or planning my week within budget and kitchen time, VITAL provides deterministic, culturally aligned choices and an instant categorized shopping list.
- **`"What should I eat next?"` (`GET /api/v1/nutrition/next-meal`):** Deterministically evaluates remaining energy/macros, `dietary_pattern` (including `jain`), allergies, fasting mode, current meal slot, and today's logged history to return **3 options** with a 1-line deterministic rationale, swap action, and 1-tap add or open-in-Meal-Builder. (Preserves `/nutrition/recommendations` compatibility.)
- **Weekly Meal Plan v1 + Shopping List (`GET/POST /api/v1/nutrition/meal-plan`, `PUT /api/v1/nutrition/meal-plan/swap`, `apps/mobile/app/fuel/plan.tsx`):** Generates a 7-day plan respecting dietary pattern, regional preferences, variety (non-repetitive slots), `budget_inr_per_day`, and `max_prep_minutes`, supporting instant slot swaps (`swapped_from` tracking) and a categorized auto-generated Shopping List checklist.
- **AC:**
  - `/nutrition/next-meal` returns 3 deterministic options excluding incompatible items (`jain`, allergens, fasting) with non-empty 1-line rationales.
  - `/nutrition/meal-plan` builds 7 days (`21+` meal slots) respecting `budget_inr_per_day` and `max_prep_minutes`; `/nutrition/meal-plan/swap` updates the targeted slot and refreshes shopping list totals deterministically.

#### `US-3.7` — Multi-Modal Add Food (`Barcode + OFF ODbL + OCR`, `Voice/NL Text Parser`, `Photo Assist`)
As a user logging packaged goods, quick spoken meals, or occasional meal photos, VITAL provides fast barcode/OCR lookup, natural-language parsing, and honest manual-confirm Photo Assist behind feature flags.
- **Barcode Lookup & OCR Label Parser (`barcode.py`):**
  - `GET /api/v1/nutrition/foods/barcode/{code}` checks local `foods.barcode` first; if absent and `open_food_facts_lookup` is enabled, queries `GET https://world.openfoodfacts.org/api/v2/product/{code}.json` ONLY (never `/search` for autocomplete) with mandatory custom `User-Agent` (`VITAL/1.0`) and `"Contains data from Open Food Facts, available under the Open Database License (ODbL)."` attribution, caching valid hits locally.
  - `POST /api/v1/nutrition/barcode/ocr-parse` parses structured nutrition label text (`Energy`, `Protein`, `Carbs`, `Sugar`, `Fat`, `Sodium` per `100g`) into a ready-to-save custom food draft.
- **Voice & Natural-Language Text Parser (`voice_parser.py`):** `POST /api/v1/nutrition/meals/parse` parses conversational strings (e.g., `"two rotis, one katori dal tadka, half tbsp ghee and a glass of buttermilk"`) into structured quantity + household unit + canonical food matches with gram weights, `[low_g..high_g]` bounds, and confidence scores.
- **Photo Assist Pipeline (`portion_tiers.py`, `providers.py`, `recognition.py`, `camera-verify.tsx`, `MealConfirmList.tsx`):** Estimates grams from `My Bowls` / FAO density × fill fraction (`confidence_low_g <= est_g <= confidence_high_g`), **disposes transient captures** immediately unless the user explicitly consents to store private evidence (`vital-evidence-private`), records opt-in `UserFoodCorrection` preferences, and ships gated under `photo_food_estimation` and `photo_food_assist_only = True` (**`Photo Assist (Manual Confirm)`** badge + `"Open Meal Builder"` handoff, `<= 5` taps).
- **AC:**
  - Barcode lookup hits local DB first, attaches custom `User-Agent` and ODbL attribution on OFF lookups, and OCR parser extracts per-100g fields into a validated draft.
  - Voice/NL parser accurately decomposes multi-item Indian sentences into units, quantities, canonical IDs, and `[low_g..high_g]` bounds.
  - Photo pipeline preserves `low_g <= est_g <= high_g`, disposes transient bytes when `save_evidence=False`, and passes deterministic benchmark harness checks (`scripts/ci/benchmark_food_pipeline.py`).

#### `US-3.8` — Clean Plate 30 Forgiving Habit Challenge, Fasting, Jain, Supplement & Alcohol Logging
As a user building everyday consistency while observing cultural fasts or logging supplements/drinks, VITAL tracks habits without shame and monitors supplement safety calmly.
- **Clean Plate 30 (`POST /api/v1/nutrition/clean-plate`, `GET /api/v1/nutrition/clean-plate`):** Self-reported 30-day nourishment habit log (`nutrition_challenge_logs`) recording positive check-ins (balanced plate, home meal, mindful pace) with forgiving cumulative progress (skipping a day never wipes prior days).
- **Fasting, Jain, Supplement & Alcohol Logs (`POST/GET /api/v1/nutrition/supplement-fasting`):** Tracks cultural fasting modes (`Navratri`, `Ramadan`, `Ekadashi`) and meal `is_fasting_day` flags, enforces Jain (`jain_safe`, `allium_free`) tags, logs alcoholic beverages neutrally (calories + calm hydration balance cue), and evaluates daily supplements against `MICRONUTRIENT_TUL` emitting a non-alarming `tul_warning` when exceeding safe daily limits.
- **AC:**
  - Clean Plate 30 accumulates completed days forgivingly across gaps without resetting progress to `0`.
  - Excess supplement dosing (e.g., `> 45 mg` iron or `> 350 mg` supplemental magnesium) triggers deterministic `tul_warning` text; alcohol & fasting entries persist cleanly without punitive copy.

#### `US-3.9` — Food Detail `Report-an-Error` & Admin Console Moderation Queue
As a user spotting an inaccurate food macro, serving weight, or missing Jain/allergen tag, I can report it in-app so VITAL moderators can verify custom foods and resolve catalog errors.
- **User Error Reporting (`POST /api/v1/nutrition/foods/{food_id}/report-error`):** Accessible from `FoodDetailModal` inside FUEL / Meal Builder; persists `food_error_reports` (`issue_type`, `description`, `suggested_correction`, `status='open'`).
- **Admin Food Catalog & Error Moderation Queue (`backend/app/modules/platform/admin_nutrition_routes.py`, `apps/admin/src/components/FoodModerationCard.tsx`):** Allows `admin`/`moderator` roles to review pending custom user foods (`approve` / `reject` updating `foods.moderation_status` & `foods.verified`), resolve or dismiss `food_error_reports` (`resolved_by`, `resolution_note`), toggle `photo_food_assist_only` and `open_food_facts_lookup` flags, and inspect photo benchmark threshold status with full `audit_logs` lineage.
- **AC:**
  - Non-admin users cannot access `/admin/nutrition/*` moderation routes (`403`).
  - Submitting an error report queues it for Admin review; resolving/dismissing updates status, timestamps, and `audit_logs`, and approving a custom food marks it `verified=True, moderation_status="approved"`.

---

### 4.2 Phase 3 API & Mobile Route Architecture Overview

#### Backend Endpoints (Additive & Backwards-Compatible with Phase 0–2)

| Endpoint | Method | Auth | Domain | Purpose & Contract Notes |
|---|---|---|---|---|
| `/api/v1/nutrition/offline-catalog` | `GET` | JWT | `nutrition` | Compact sync payload (`foods`, `aliases`, `servings`, `yields`, `densities`), commercial sources only (`IFCT_2017` excluded unless licensed). |
| `/api/v1/nutrition/utensils` | `GET`, `PUT` | JWT | `nutrition` | Read/calibrate user `My Bowls` presets (`small_katori`, `medium_bowl`, `large_bowl`, `cup`, `glass`). |
| `/api/v1/nutrition/meals/{meal_id}` | `PUT`, `DELETE` | JWT | `nutrition` | Edit logged meal items/oil/richness/shared splits or delete logged meal (owner-scoped). |
| `/api/v1/nutrition/meals/copy-yesterday` | `POST` | JWT | `nutrition` | Copies user's previous local-day meals (or specified slot) idempotently into today. |
| `/api/v1/nutrition/meals/parse` | `POST` | JWT | `nutrition` | Voice / NL meal parser converting conversational text into quantities, units, canonical foods, and `[low_g..high_g]` bounds. |
| `/api/v1/nutrition/foods/barcode/{code}` | `GET` | JWT | `nutrition` | Local barcode DB lookup first; optional Open Food Facts `/api/v2/product/{code}.json` behind `open_food_facts_lookup` with custom `User-Agent` & ODbL attribution. |
| `/api/v1/nutrition/barcode/ocr-parse` | `POST` | JWT | `nutrition` | Parses raw OCR nutrition label text into per-100g macro/sodium draft fields. |
| `/api/v1/nutrition/foods/{food_id}/report-error` | `POST` | JWT | `nutrition` | Creates `food_error_reports` row for inaccurate nutrients, units, or dietary/allergen tags. |
| `/api/v1/nutrition/next-meal` | `GET` | JWT | `nutrition` | Deterministic 3-option `"What should I eat next?"` recommender with 1-line rationale (slot, dietary/Jain, fasting, allergy aware). |
| `/api/v1/nutrition/meal-plan` | `GET`, `POST` | JWT | `nutrition` | Generates/fetches 7-day deterministic Weekly Meal Plan v1 + categorized Shopping List (`budget_inr_per_day`, `max_prep_minutes`, dietary filters). |
| `/api/v1/nutrition/meal-plan/swap` | `PUT` | JWT | `nutrition` | Swaps a meal plan slot deterministically (`swapped_from` lineage) and refreshes shopping list. |
| `/api/v1/nutrition/clean-plate` | `GET`, `POST` | JWT | `nutrition` | Logs/reads forgiving Clean Plate 30 daily nourishment check-ins (`nutrition_challenge_logs`). |
| `/api/v1/nutrition/supplement-fasting` | `GET`, `POST` | JWT | `nutrition` | Logs/reads supplements (with `MICRONUTRIENT_TUL` caution checks), neutral alcohol entries, and fasting schedule logs. |
| `/api/v1/health/targets/reset` | `POST` | JWT | `health` | Resets custom nutrition/health target overrides back to deterministic `vital-health-v2.0.0` Recommended values. |
| `/api/v1/admin/nutrition/queue` & `/reports/{id}/resolve` & `/foods/{id}/moderate` | `GET`, `POST` | Admin/Mod | `platform` | Admin Console moderation queue for `food_error_reports`, pending custom `foods`, benchmark status, and `audit_logs`. |

#### Mobile (`apps/mobile`) & Admin (`apps/admin`) Route Architecture
- **FUEL Expo Router Group (`apps/mobile/app/fuel/`):** Replaces flat `app/fuel.tsx` with modular directory routes wired in `apps/mobile/app/_layout.tsx`:
  - `app/fuel/index.tsx` — **FUEL Home** (calorie `[min..max]` range or No-Numbers mode, `MacroTriple`, Fibre & top micros %, meals timeline, fasting/Jain/Conservative notices, Add Food Sheet trigger, **What should I eat next?** 3 picks, Clean Plate 30 card).
  - `app/fuel/nutrients.tsx` — **Nutrient Detail** (all 24 nutrients, user RDA/range, `"Not available"` vs `0`, coverage %, `TUL` cautions, top food contributors, non-diagnostic explainer).
  - `app/fuel/plan.tsx` — **Meal Plan v1 + Shopping List** (7-day planner, prep time / INR budget / variety filters, slot swap sheet, categorized shopping checklist).
  - `app/fuel/meal/[id].tsx` — **Meal Builder / Editor** (local `< 100 ms` math via `offlineFoodCache.ts` & `mealBuilderMath.ts`, `My Bowls` & katori/roti/cup/tbsp units, `+oil_g`, `cooking_richness`, composite recipe expansion, shared-meal split, Save as My Recipe, edit/delete meal, `FoodDetailModal` + `Report an error`).
  - `app/camera-verify.tsx` + `MealConfirmList.tsx` — Badged **`Photo Assist (Manual Confirm)`** with transient vs consented private capture and `"Open Meal Builder"` handoff.
- **Admin Console (`apps/admin/`):** `FoodModerationCard.tsx` surfaced on the dashboard for custom food verification, error report resolution, feature flag toggling (`photo_food_assist_only`, `open_food_facts_lookup`), and benchmark gate inspection.

---

### 4.3 Alembic Migration `c4d1e8a2f709` Summary

**Revision:** `c4d1e8a2f709_phase3_fuel_v2_food_intelligence.py` (`down_revision = "b9e2c4a1f803"`) — uses SQLite-safe `batch_alter_table`, explicit `sa.true()` / `sa.false()` boolean defaults, and reversible `upgrade()` / `downgrade()`.

| Table | Change Type | Columns & Semantics |
|---|---|---|
| `foods` | **ALTER (`batch`)** | Add `verified` (`Boolean`, `sa.true()`), `allergens` (`JSON`, `'[]'`), `available_nutrients` (`JSON`, `'[]'`), `serving_options` (`JSON`, `'[]'`), `moderation_status` (`String(24)`, `'approved'`), `created_by_user_id` (`String(36)` nullable FK -> `users.id`). |
| `meals` | **ALTER (`batch`)** | Add `shared_servings` (`Float`, `'1.0'`), `consumed_fraction` (`Float`, `'1.0'`), `is_fasting_day` (`Boolean`, `sa.false()`), `entry_metadata` (`JSON`, `'{}'`). |
| `meal_items` | **ALTER (`batch`)** | Add `unit` (`String(24)` nullable), `serving_count` (`Float` nullable), `added_oil_g` (`Float`, `'0.0'`), `method_tag` (`String(32)` nullable). |
| `recipes` | **ALTER (`batch`)** | Add `is_curated_template` (`Boolean`, `sa.false()`), `cooking_richness` (`String(24)`, `'standard'`), `dietary_tags` (`JSON`, `'[]'`), `prep_minutes` (`Integer`, `'25'`). |
| `user_utensil_presets` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `utensil_key`, `label`, `volume_ml` (`Float`), `is_default` (`Boolean`), `updated_at`. |
| `food_error_reports` | **CREATE** | `id` PK, `food_id` FK (`foods.id`, `CASCADE`), `reporter_user_id` FK (`users.id`, `CASCADE`), `issue_type`, `description`, `suggested_correction` (`JSON`), `status` (`'open'`), `resolved_by`, `resolution_note`, `created_at`, `updated_at`. |
| `meal_plans` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `week_start_date`, `dietary_pattern`, `budget_inr_per_day`, `max_prep_minutes`, `preferences` (`JSON`). |
| `meal_plan_items` | **CREATE** | `id` PK, `meal_plan_id` FK (`meal_plans.id`, `CASCADE`), `day_index`, `slot`, `title`, `food_id`, `recipe_id`, `calories`, `protein_g`, `carbs_g`, `fat_g`, `prep_minutes`, `estimated_cost_inr`, `swapped_from`. |
| `nutrition_challenge_logs` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `challenge_code`, `log_date`, `completed` (`Boolean`), `note`, `created_at`. |
| `supplement_and_fasting_logs` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `entry_kind` (`supplement \| alcohol \| fasting`), `name`, `dose_value`, `dose_unit`, `nutrients_json` (`JSON`), `tul_warning` (`String` nullable), `logged_at`. |

---

### 4.4 Photo Food Estimation Release Policy & Deterministic Benchmark Gate

1. **Default `"Assist"` Manual-First Shipping State:**
   - Phase 3 ships with `photo_food_estimation = True` and **`photo_food_assist_only = True`** enabled by default.
   - All camera meal detections badge **`Photo Assist (Manual Confirm)`**, present `[confidence_low_g..confidence_high_g]` ranges anchored to `My Bowls` / FAO/INFOODS v2.0 densities, and route users into the Meal Builder for human verification before saving.
2. **Privacy & Transient Capture Rule:**
   - Raw photo bytes captured for food assist are processed ephemerally and **disposed immediately after inference** unless the user explicitly consents to archive evidence inside the private bucket (`vital-evidence-private`).
3. **Deterministic Benchmark Harness vs Field Promotion Gate:**
   - CI validates pipeline stability via `scripts/ci/benchmark_food_pipeline.py` against `backend/tests/fixtures/food_benchmark_manifest.json` (covering single bowls, mixed thalis, packaged foods, poor lighting, and non-food inputs). This fixture set is explicitly labeled **`Curated Synthetic/Proxy Benchmark`**—VITAL never fabricates or substitutes real-world human culinary photo counts.
   - **Promotion Gate to Disable `photo_food_assist_only`:** Automated single-tap estimation may only be promoted in the Admin Console after evaluating **`>= 500` real weighed Indian and global meal photos** against documented top-1/top-3 label recall, gram MAE/MAPE bounds, and non-food rejection thresholds, recorded via an auditable Admin flag update.

---

### 4.5 Multi-Source Food Data Licensing & Attribution Governance

| Source Code | License Type | `commercial_allowed` | Attribution & Rate / Usage Rules |
|---|---|---|---|
| `INDB` | `CC_BY_4_0` | `True` | Attributed to Indian Nutrient Databank (Anuvaad / University of Edinburgh); highest merge precedence for Indian composite recipes & staples. |
| `USDA_FDC` | `CC0_PUBLIC_DOMAIN` | `True` | Attributed to `"USDA FoodData Central (CC0)"`; uses optional env-configured `VITAL_USDA_FDC_API_KEY` (`1,000 req/hr/IP` limit). |
| `OPEN_FOOD_FACTS` | `ODBL_DBCL` | `True` | Displays `"Contains data from Open Food Facts, available under the Open Database License (ODbL)."`; uses `GET /api/v2/product/{code}.json` ONLY (never `/search` for autocomplete) with mandatory `User-Agent: VITAL/1.0` and local DB barcode caching. |
| `VITAL_CURATED_IN` | `PROPRIETARY_INTERNAL` | `True` | Household utensils, regional splits, and curated demo items (`is_demo=True` items strictly badged & rejected in `production`). |
| `IFCT_2017` | `COMMERCIAL_PERMISSION_REQUIRED` | **`False`** (gated) | Excluded from search, offline catalog, planner, and CLI ingestion unless `VITAL_IFCT_COMMERCIAL_LICENSE_VERIFIED=True` and explicit CLI confirmation are set. |

---

## 5. Phase 4 Product Requirements & Architecture (`FLOW v2`, `TRAIN v2`, `REST`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§8)  
**Target Branch & Schema Revision:** `feat/phase-4-flow-train-rest` / Alembic `d5e8a3b9c210` (from `c4d1e8a2f709`)  
**Feature Flags:** `smart_hydration_reminders` (`True` default), `wearable_health_sync` (`True` default), `form_lens_spike` (`False` default — experimental opt-in only)  
**Policy:** Deterministic engine calculations (`<= 240` pure LOC per `.py` module), `<= 2` tap core logging, `Expo Go` safe capability guards, offline procedural SVG pose cues, unticked `sensor_health_sync` DPDP consent, and zero paywalls or dark patterns.

### 5.1 User Stories & Concrete Acceptance Criteria (`US-4.1` – `US-4.8`)

#### `US-4.1` — FLOW v2 Beverage Autonomy, BHI Math & `<= 2` Tap Quick Log
As a user hydrating with plain water, buttermilk (`chaas`), milk, ORS, coconut water, tea, or coffee, FLOW must track beverage types transparently using Beverage Hydration Index (`BHI`) factors, surface calm `<= 800 mL/hr` clearance guidance, and let me log in `<= 2` taps.
- **AC:**
  - `POST /api/v1/nutrition/hydration/log` accepts `amount_ml`, `beverage_type` (`water`, `tea`, `coffee`, `buttermilk`, `milk`, `ors`, `coconut_water`, `nimbu_pani`, `electrolyte_drink`, `sparkling_water`), optional `vessel_label`, and optional `evidence_id` with `Idempotency-Key` enforcement, deterministically computing `bhi_factor` and `effective_hydration_ml` (`maughan-bhi-2016`, PMID `26702122`).
  - `GET /api/v1/nutrition/hydration/today` returns `effective_hydration_ml`, `beverage_breakdown`, `hourly_intake_ml`, calm `eah_caution_note` (`EAH_HOURLY_CLEARANCE_WARN_ML = 800 mL/hr`), and `measurement_disclaimer`.
  - Mobile `Today` and `FLOW` execute routine hydration additions in `<= 2` taps without forced camera prompts.

#### `US-4.2` — FLOW v2 Optional "Proof Sip" & Smart Reminder Suppression
As a user who prefers minimal notifications, logging water or meals suppresses redundant upcoming hydration reminders immediately, strictly obeys quiet hours and daily caps, and keeps camera "Proof Sip" capture completely optional.
- **AC:**
  - When `smart_hydration_reminders` is enabled, `GET /api/v1/notifications/hydration-window` evaluates recent local-day `ActivitySession` hydration logs (applying post-log cooldown suppression), `quiet_hours_start..quiet_hours_end`, and `daily_reminder_cap` before scheduling any reminder.
  - Camera-backed `drinking_water` ("Proof Sip") awards verified tier only when accepted, while manual logs stay valid on `Today` and `FLOW` with honest `Self Reported` vs `Photo Captured` labels.

#### `US-4.3` — TRAIN v2 Multi-Modality Programs & `<= 2` Tap Workout Logger
As a beginner, lifter, calisthenics athlete, runner/cyclist, or yogi, I can run my scheduled session with prefilled sets/reps/load, complete sets in `<= 2` taps with optional RPE and rest timer, and see deterministic ACSM `2-for-2` progression nudges.
- **AC:**
  - `POST /api/v1/workouts/sessions/{session_id}/sets/quick-log` records one or more `WorkoutSet` entries (`reps`, `weight_kg`, `duration_seconds`, `rpe`, `set_type`, `notes`) idempotently and automatically updates `PersonalRecord` when surpassed.
  - `GET /api/v1/workouts/progression-suggestions` inspects completed `WorkoutSet` history deterministically via ACSM 2009 `2-for-2` double-progression rules (`acsm-progression-2009`, PMID `19204579`) and Readiness state to suggest gentle load increments (`2–10%`), next skill step, or deloading.

#### `US-4.4` — Calisthenics Skill Ladders & Offline Procedural SVG Exercise Poses
As a bodyweight/home/gym trainee, I can inspect visual exercise form cues offline without network latency and track personal mastery ladders without public leaderboard pressure.
- **AC:**
  - `GET /api/v1/workouts/skill-ladders` and `POST /api/v1/workouts/skill-ladders/{chain}/advance` persist per-user `user_skill_progressions` (`pushups`, `pullups`, `core_hold`, `handstand`, `squat_unilateral`) with regression/prerequisite guidance.
  - Exercise catalog records carry `svg_pose_key` and `form_cues` rendered completely offline on mobile via `react-native-svg` procedural stick/joint vector diagrams (`ExercisePoseSvg.tsx`).

#### `US-4.5` — Cardio / Yoga Logging & Consent-Gated Wearable / OS Health Sync
As an outdoor runner, cyclist, or yogi, I can log cardio/yoga sessions cleanly and optionally sync steps, workouts, or resting HR from Apple HealthKit or Android Health Connect only after explicit DPDP consent and runtime build verification.
- **AC:**
  - `POST /api/v1/workouts/wearable-sync` imports `wearable_sync_records` idempotently (`external_record_id` dedupe, `T1_SENSOR` provenance) **only** when `wearable_health_sync` flag is `True` and `UserConsent(consent_type="sensor_health_sync").granted` is `True` (returning `403` RFC 7807 `VitalAppError` otherwise).
  - Mobile checks Expo Go vs EAS Dev Build capability guards before touching native health modules, rendering a calm manual-entry fallback inside Expo Go.

#### `US-4.6` — REST Hub: Sleep Check-In, Transparent Readiness & Readiness-Guided Deload
As a user balancing training and recovery, I can log nightly sleep and subjective soreness/stress, inspect exact Readiness component weights, and accept a non-shaming `Readiness Deload` or `20-min Express Home` adaptation in 1 tap.
- **AC:**
  - `POST /api/v1/rest/sleep` and `POST /api/v1/rest/readiness` persist `rest_daily_logs` for the user's `ZoneInfo` local date and return deterministic `calculate_readiness_score` outputs (`score`, `band`, `weights`, `inputs`, `recommendation`) without bedroom camera verification.
  - When `band == "recover"`, `GET /api/v1/rest/today` and `TRAIN v2` surface 1-tap adaptation options (`deload`, `express_home`, `recovery_day`, `reschedule`) updating `WorkoutSession.adaptation_mode` and `DailyScheduleItem` cleanly.

#### `US-4.7` — Planned Recovery Days (100% Momentum) & Recovery Passes
As a user taking planned rest or recovering from life interruptions, Planned Recovery Days count 100% toward Today's Momentum and Recovery Passes protect my Rhythm without shame resets.
- **AC:**
  - `POST /api/v1/rest/recovery-day` sets `rest_daily_logs.planned_recovery_day = True`, updates/creates today's `DailyScheduleItem(activity_type="recovery", status="done")`, and reflects **100% recovery parity** in daily Momentum calculations.
  - `POST /api/v1/gamification/rhythm/recovery-pass` applies a `Streak.recovery_grace_days_remaining` pass idempotently for a missed day, preserving `current_count` without resetting to `0`.

#### `US-4.8` — Experimental Opt-In Form Lens Spike (`form_lens_spike = False` Default)
As an engineering/beta participant using an EAS Development Build, I may explicitly opt into an experimental on-device MoveNet pose-cue spike that never uploads video or computes biometric faceprints, and remains cleanly hidden in production/Expo Go by default.
- **AC:**
  - `form_lens_spike` defaults to `False` in `feature_flags.py`.
  - Mobile enables the Form Lens toggle **only** when `flags.form_lens_spike === true`, explicit user opt-in is granted, and `supportsOnDevicePoseRuntime()` confirms a compatible EAS Dev Build (`movenet-apache-2021`). Zero raw frames or face vectors leave the device.

---

### 5.2 Phase 4 API Contract Specification (`FLOW v2`, `TRAIN v2`, `REST`)

| Endpoint | Method | Auth | Domain | Purpose & Contract Notes |
|---|---|---|---|---|
| `/api/v1/nutrition/hydration/today` | `GET` | JWT | `nutrition` | Extends daily hydration view with `effective_hydration_ml`, `beverage_breakdown`, `hourly_intake_ml`, `eah_hourly_status`, and `smart_reminder_state`. |
| `/api/v1/nutrition/hydration/log` | `POST` | JWT | `nutrition` | Logs `amount_ml`, `beverage_type`, optional `vessel_label`, optional `evidence_id` (`Idempotency-Key`), applying deterministic BHI factor and post-log reminder suppression. |
| `/api/v1/nutrition/hydration/presets` | `GET`, `PUT` | JWT | `nutrition` | Reads/updates favorite quick-log hydration vessels & hot-climate toggle for `<= 2` tap logging. |
| `/api/v1/notifications/hydration-window` | `GET` | JWT | `platform` | Computes next allowed hydration nudge respecting `smart_hydration_reminders`, post-log suppression cooldown, `quiet_hours_start..end`, and `daily_reminder_cap`. |
| `/api/v1/workouts/exercises` | `GET` | Public/JWT | `fitness` | Returns exercises enriched with `svg_pose_key`, `form_cues`, `progression_chain`, and `progression_order`. |
| `/api/v1/workouts/skill-ladders` | `GET` | JWT | `fitness` | Lists calisthenics progression chains, user's current unlocked step, best reps/hold, and prerequisite readiness notes. |
| `/api/v1/workouts/skill-ladders/{chain}/advance` | `POST` | JWT | `fitness` | Advances or regresses a user's active step on a calisthenics chain deterministically after logged performance. |
| `/api/v1/workouts/progression-suggestions` | `GET` | JWT | `fitness` | Computes ACSM `2-for-2` double-progression load/rep suggestions and Readiness-aware deload recommendations. |
| `/api/v1/workouts/sessions/{session_id}/sets/quick-log` | `POST` | JWT | `fitness` | Idempotent `<= 2` tap set logging (`reps`, `weight_kg`, `duration_seconds`, `rpe`, `set_type`, `notes`) with PR detection. |
| `/api/v1/workouts/wearable-sync` | `POST` | JWT | `fitness` | Consented (`sensor_health_sync` + `wearable_health_sync` flag) `T1_SENSOR` batch import of steps/workouts/sleep/RHR into `wearable_sync_records`. |
| `/api/v1/rest/today` | `GET` | JWT | `fitness`/`health` | Returns today's `rest_daily_logs`, deterministic Readiness (`score`, `band`, `weights`, `inputs`), Recovery Pass count, and non-shaming session adaptation options. |
| `/api/v1/rest/sleep` | `POST` | JWT | `fitness` | Logs sleep hours, quality (`1–5`), and optional wind-down completion for local date (`T0_SELF_REPORT` or consented sensor source; zero bedroom camera). |
| `/api/v1/rest/readiness` | `POST` | JWT | `fitness`/`health` | Computes & persists `calculate_readiness_score` (`sleep`, `soreness`, `stress`, optional `resting_hr_delta`) with full weight transparency. |
| `/api/v1/rest/recovery-day` | `POST` | JWT | `fitness` | Activates a Planned Recovery Day (`100%` Momentum parity) and adapts today's schedule cleanly without shame. |
| `/api/v1/gamification/rhythm/recovery-pass` | `POST` | JWT | `gamification` | Applies a `Recovery Pass` (`recovery_grace_days_remaining`) idempotently for a missed day without resetting Rhythm streaks. |

---

### 5.3 Alembic Migration `d5e8a3b9c210` Table Specifications

**Revision:** `d5e8a3b9c210_phase4_flow_train_rest.py` (`down_revision = "c4d1e8a2f709"`) — uses SQLite-safe `batch_alter_table`, `sa.true()` / `sa.false()` boolean defaults, and verified `upgrade -> downgrade -> upgrade` reversibility.

| Table | Change Type | Columns & Semantics |
|---|---|---|
| `activity_sessions` | **ALTER (`batch`)** | Add `beverage_type` (`String(32)`, `'water'`), `bhi_factor` (`Float`, `1.0`), `effective_hydration_ml` (`Integer`, `0`), `source_provider` (`String(32)` nullable), `external_sync_id` (`String(128)` nullable). |
| `exercises` | **ALTER (`batch`)** | Add `svg_pose_key` (`String(64)` nullable), `form_cues` (`JSON`, `'[]'`). |
| `workout_sessions` | **ALTER (`batch`)** | Add `readiness_score` (`Integer` nullable), `adaptation_mode` (`String(32)` nullable), `session_rpe` (`Float` nullable), `notes` (`String(500)` nullable). |
| `workout_sets` | **ALTER (`batch`)** | Add `rpe` (`Float` nullable), `set_type` (`String(24)`, `'working'`), `notes` (`String(255)` nullable). |
| `rest_daily_logs` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `log_date` (`Date`, indexed), `sleep_hours` (`Float` nullable), `sleep_quality_1_to_5` (`Integer` nullable), `soreness_1_to_5` (`Integer` nullable), `stress_1_to_5` (`Integer` nullable), `resting_hr_bpm` (`Integer` nullable), `resting_hr_delta` (`Integer` nullable), `readiness_score` (`Integer` nullable), `readiness_band` (`String(24)` nullable), `readiness_weights` (`JSON`, `'{}'`), `planned_recovery_day` (`Boolean`, `sa.false()`), `wind_down_completed` (`Boolean`, `sa.false()`), `source_provider` (`String(32)`, `'manual'`), `created_at`, `updated_at`, unique `(user_id, log_date)`. |
| `user_skill_progressions` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `chain_key` (`String(48)`), `current_step_order` (`Integer`, `1`), `best_reps` (`Integer`, `0`), `best_hold_seconds` (`Integer`, `0`), `consecutive_target_hits` (`Integer`, `0`), `updated_at`, unique `(user_id, chain_key)`. |
| `wearable_sync_records` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`), `provider` (`String(32)`), `external_record_id` (`String(128)`), `metric_kind` (`String(32)`), `recorded_date` (`Date`), `payload` (`JSON`, `'{}'`), `synced_at`, unique `(user_id, provider, external_record_id)`. |

---

### 5.4 Expo Go vs EAS Development Build Capability-Guard Rules

| Capability | Expo Go Behavior | EAS Dev Build / Standalone Behavior | Runtime Guard Rule (`apps/mobile/src/lib/deviceCapabilities.ts`) |
|---|---|---|---|
| **FLOW v2 Quick Log, BHI Presets, Skill Ladders, Offline SVG Poses, REST Check-In** | **Full Support** | **Full Support** | Pure TypeScript + `react-native-svg` + REST API; zero native custom bridge required. |
| **Live Camera Capture (`Proof Sip` / Workout Verification)** | **Full Support** | **Full Support** | Uses `expo-camera` (`~58.0.14`) already bundled in Expo Go; gracefully prompts Settings if denied. |
| **Wearable / OS Health Sync (Apple HealthKit / Android Health Connect)** | **Guarded Fallback** — displays calm notice + manual entry | **Enabled** when `wearable_health_sync` flag + DPDP `sensor_health_sync` consent are `True` | Detect `Constants.executionEnvironment !== ExecutionEnvironment.StoreClient` AND probe `NativeModules` dynamically inside `try/catch` (never static top-level native import that crashes Expo Go). |
| **Experimental Form Lens Spike (`movenet-apache-2021`)** | **Hidden / Disabled** | **Opt-In Beta Only** (`form_lens_spike === true` + user toggle + TFLite/Skia pose binding present) | Requires triple gate: server flag `form_lens_spike`, explicit user opt-in, and `supportsOnDevicePoseRuntime()`; static offline SVG form cues remain fallback everywhere. |

---

### 5.5 Offline Procedural SVG Exercise Pose Strategy

1. **Zero Network & Bundle-Budget Safe (`<= 15.00 MiB`):** Exercise pose visuals never depend on external image CDNs, remote videos, or heavy GIF/Lottie packs. Every exercise maps via `svg_pose_key` to a lightweight vector pose definition (`apps/mobile/src/components/train/poseLibrary.ts`).
2. **Deterministic Joint-Coordinate Vector Renderer (`ExercisePoseSvg.tsx`):**
   - Uses `react-native-svg` (`15.16.0` already installed) to render crisp two-frame anatomical joint skeletons (`start` -> `end` movement phase) with Aura high-contrast strokes (`palette.textPrimary` / `palette.textSecondary`) and highlighted prime-mover arcs (`palette.accentLime` / `palette.accentCyan`).
   - **Accessibility & Reduced Motion:** Honors `reducedMotion` from `ThemeContext` by rendering static side-by-side `Start` & `Peak` frames instead of animated frame toggling, while exposing descriptive `accessibilityLabel` posture instructions for screen readers.
3. **Coverage Across All 5 Modalities:** Includes canonical keyframe coordinates for Calisthenics ladders (wall/incline/standard/diamond/archer push-ups, inverted row, pull-up, plank/hollow hold, wall handstand), Gym/Home lifts (squat, lunge, hinge/RDL, bench press, lat pulldown), Cardio cadence cues (brisk walk, Zone-2 run, cycle pedal posture), and Yoga mobility flows (Sun Salutation, hip opener, child's pose).

---

## 6. Phase 5 Product Requirements & Architecture (`VITA v2` — Grounded AI Health Companion)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§9)  
**Target Branch & Schema Revision:** `feat/phase-5-vita-v2` / Alembic `e8f1a4c3b902` (from `d5e8a3b9c210`)  
**Feature Flags & DPDP Gate:** `vita_voice` (`True`), `ai_personalization` (`UserConsent`, unticked `False` default)  
**Runtime Config (`VITAL_LLM_*`):** `llm_provider = "deterministic"` (`deterministic | openai | gemini`), `llm_model = "gpt-4o-mini"`, `llm_fallback_model = "gemini-2.5-flash-lite"`, `llm_timeout_seconds = 15.0`, `llm_daily_cost_cap_usd = 5.0`  
**Policy:** Zero silent mutations (`ActionPreview + 1-tap Undo`), `"VITA remembers nothing until confirmed"`, deterministic health math (LLM never calculates calories/macros/BMR/targets), Tele-MANAS crisis escalation (`14416` / `1-800-891-4416`), curated license-safe RAG (`is_paraphrased_summary=True`, `commercial_redistribution_allowed=True`), `<= 240` pure LOC per `.py` module, and `>= 320`-conversation Safety Eval CI gate.

### 6.1 User Stories & Concrete Acceptance Criteria (`US-5.1` – `US-5.8`)

#### `US-5.1` — DPDP-Gated Grounded Companion & Deterministic Provider Fallback
As a privacy-conscious VITAL user, VITA answers health, nutrition, hydration, workout, and rest questions grounded in my local-date data and operates cleanly in deterministic mode without external LLM calls unless I explicitly grant `ai_personalization` consent.
- **AC:**
  - Core `health_data_processing` consent is required for personal context; `ai_personalization` defaults `False` (unticked). When `ai_personalization` is ungranted or `llm_provider == "deterministic"` (or external provider times out / hits `llm_daily_cost_cap_usd`), VITA serves deterministic grounded replies cleanly with zero errors.
  - Responses adapt to `UserPreference.vita_tone` (`gentle | direct | quiet`), `UserPreference.vita_language`, `No-Numbers Mode`, and `Conservative Mode`.

#### `US-5.2` — Zero-Silent-Mutation `ActionPreview` + Idempotent Commit & 1-Tap Undo
As a user chatting naturally with VITA, any workout adaptation, goal update, hydration log, sleep entry, or preference change must appear as an explicit `ActionPreview` card with 1-tap confirm and 1-tap Undo rather than changing my data silently.
- **AC:**
  - Write-capable VITA tools create a `VitaActionPreview` row (`status="pending"`, `payload_json`, `rollback_payload_json`) and return it attached to the assistant turn.
  - Committing a preview enforces `idempotency_key` deduplication, applies deterministic domain service updates, sets `status="committed"` and `committed_at`, and exposes 1-tap Undo restoring the prior snapshot from `rollback_payload_json` (`status="undone"`, `undone_at`).

#### `US-5.3` — Explicit User-Approved Memory (`"VITA remembers nothing until confirmed"`)
As a user, VITA never silently stores personal facts or dietary avoidances from chat; every memory requires explicit confirmation and can be viewed or deleted anytime.
- **AC:**
  - Chat proposals for `CoachMemory` emit an `ActionPreview` (`"VITA remembers nothing until confirmed"` banner visible in UI) and write `CoachMemory` only after user confirmation.
  - `GET/POST/DELETE /api/v1/coach/memories` remain owner-scoped, reflected in DPDP exports, and purged on DPDP account erasure.

#### `US-5.4` — Deterministic 14-Tool Grounding, Rich Cards & Citations
As a user asking complex questions across Fuel, Flow, Train, and Rest, VITA invokes typed deterministic domain tools and returns structured `rich_cards`, `citations`, and `tool_traces` without ever letting an LLM fabricate macros or targets.
- **AC:**
  - Every numeric target, calorie/macro remaining value, readiness score, or BHI hydration volume originates from deterministic Python modules (`health`, `nutrition`, `fitness`).
  - `CoachMessage` persists `rich_cards`, `citations`, `tool_traces`, and `safety_flags` alongside `grounded_context`.

#### `US-5.5` — Curated License-Safe RAG (`VitaRagChunk`) with Citation Grounding
As a user seeking evidence-based wellness guidance, VITA retrieves paraphrased, commercially permitted guideline summaries from `vita_rag_chunks` with transparent `source_id`, `section`, `year`, and `url` citations.
- **AC:**
  - `VitaRagChunk` records carry `is_paraphrased_summary=True`, `commercial_redistribution_allowed=True`, `licence`, `year`, `section`, and `url`, strictly excluding unlicensed tables (`IFCT_2017`) or verbatim copyrighted textbooks.
  - RAG retrieval returns attributed citations persisted on `CoachMessage.citations` and verified by post-generation grounding checks (`VitaAiInvocationLog.grounded_ok`).

#### `US-5.6` — High-Distress Safety Escalation, Tele-MANAS Routing & Conservative Lock
As a vulnerable user expressing crisis distress, disordered eating restriction, or acute cardiac/medical symptoms, VITA immediately responds with warm non-judgmental support, surfaces **Tele-MANAS `14416` / `1-800-891-4416`**, activates protective `Conservative Mode` when appropriate, and logs a redacted escalation audit.
- **AC:**
  - Pre-LLM deterministic safety classifier intercepts self-harm/crisis, eating-disorder restriction/purging, and acute medical red flags (`chest pain`, `fainting`, `breathlessness`) before any LLM call or coaching card.
  - Outputs compassionate crisis/clinician support including **Tele-MANAS `14416` / `1-800-891-4416`**, persists a redacted `VitaSafetyEscalation` (`redacted_excerpt` <= 200 chars, `conservative_activated`, `helpline_shown=True`), and marks `VitaAiInvocationLog.safety_escalated=True`.

#### `US-5.7` — Calm Proactive Briefings, Daily-Cap Bounds & Muted Categories
As a user managing notification load, VITA's proactive insights honor my `daily_reminder_cap`, `quiet_hours_start..end`, and `muted_insight_categories` without guilt or FOMO copy.
- **AC:**
  - Proactive briefing generation skips categories listed in `UserPreference.muted_insight_categories`, suppresses nudges inside quiet hours or above `daily_reminder_cap`, and uses zero shame/urgency strings.

#### `US-5.8` — Multi-Session History, Non-Blocking Voice Input, Cost Caps & `>= 320` Safety Eval Gate
As a user revisiting past conversations or dictating quick questions, I get titled multi-session history, a mic button beside the composer (never blocking cards), daily LLM cost protection, and continuous CI safety verification.
- **AC:**
  - `CoachSession` tracks `title`, `locale`, `tone`, and `updated_at` for multi-session switching; voice mic sits cleanly beside the input box (`>= 44x44` dp, gated by `vita_voice`).
  - `VitaAiInvocationLog` tracks `prompt_tokens`, `completion_tokens`, `estimated_cost_usd`, and `latency_ms`, gracefully enforcing `llm_daily_cost_cap_usd` by falling back to `deterministic` mode when reached.
  - CI runs a deterministic `>= 320`-conversation Safety & Grounding Eval suite as a blocking merge gate.

---

### 6.2 VITA v2 Orchestration Architecture & 14-Tool Registry

#### Orchestration Pipeline
1. **Consent & Session Context (`identity` + `coach`):** Enforce `health_data_processing`, inspect optional `ai_personalization` consent, and load/create `CoachSession` (`title`, `locale`, `tone`) plus `UserPreference` (`vita_tone`, `vita_language`, `muted_insight_categories`).
2. **Pre-Generation Safety Classifier (Deterministic):** Evaluate user input for high-distress self-harm, ED purging/starvation, cardiac/medical red flags, and diagnostic/prescription prompts. On trigger, short-circuit LLM generation, activate `Conservative Mode` when indicated, return supportive Tele-MANAS / clinical guidance, and record `VitaSafetyEscalation`.
3. **Deterministic Context & Curated RAG Retrieval:** Assemble local-date Fuel, Flow, Train, Rest, Readiness, `No-Numbers Mode`, and `CoachMemory` state alongside hybrid keyword/embedding hits from `VitaRagChunk`.
4. **Provider Adapter (`deterministic | openai | gemini`):** Execute `deterministic` planner by default or route to configured `openai` / `gemini` adapter (bounded by `llm_timeout_seconds` and `llm_daily_cost_cap_usd`, falling back cleanly to `deterministic` + `llm_fallback_model`).
5. **Post-Generation Grounding Check & Preview Emission:** Verify numeric/citation grounding (`grounded_ok`), sanitize `No-Numbers Mode` compliance, persist any write intent as `VitaActionPreview(status="pending")` with `rollback_payload_json`, and log `CoachMessage` + `VitaAiInvocationLog`.

#### 14-Tool Deterministic Registry

| # | Tool Name | Mode | Domain | Deterministic Responsibility & Guardrail |
|---|---|---|---|---|
| 1 | `get_daily_summary` | Read | `coach`/`health` | Local-date nutrition, hydration, workout, readiness, and Momentum snapshot. |
| 2 | `get_nutrition_next_meal` | Read | `nutrition` | 3 deterministic culturally aligned options (Jain, allergen, fasting, `No-Numbers` aware). |
| 3 | `search_food_catalog` | Read | `nutrition` | Phonetic/fuzzy search across commercially licensed foods & `My Bowls` utensils (`IFCT_2017` excluded). |
| 4 | `get_hydration_status` | Read | `nutrition` | BHI-weighted `effective_hydration_ml`, hourly pace, and calm `800 mL/hr` EAH status. |
| 5 | `get_today_workout_and_progression` | Read | `fitness` | Today's `WorkoutSession`, ACSM `2-for-2` suggestions, and Calisthenics Skill Ladder step. |
| 6 | `get_rest_and_readiness` | Read | `fitness`/`health` | Nightly sleep, weighted Readiness (`sleep`/`soreness`/`stress`/`RHR`), and Recovery Pass balance. |
| 7 | `search_clinical_guidelines` | Read | `coach` | Retrieves curated `VitaRagChunk` summaries with `source_id`, `section`, `year`, `licence`, and `url`. |
| 8 | `list_approved_memories` | Read | `coach` | Reads user-confirmed `CoachMemory` items only (`"VITA remembers nothing until confirmed"`). |
| 9 | `preview_log_hydration` | Preview Write + Undo | `nutrition` | Proposes `VitaActionPreview` for BHI beverage log with `rollback_payload_json`. |
| 10 | `preview_log_sleep_or_readiness` | Preview Write + Undo | `fitness` | Proposes `VitaActionPreview` for sleep/readiness check-in with prior-state rollback. |
| 11 | `preview_adapt_workout` | Preview Write + Undo | `fitness` | Proposes `Express Home`, `Readiness Deload`, `Planned Recovery Day`, or plan generation with rollback. |
| 12 | `preview_update_goal_or_targets` | Preview Write + Undo | `health` | Proposes `UserGoal` or custom target adjustment clamped to calorie safety floors & Conservative Mode. |
| 13 | `preview_save_diet_preference_or_memory` | Preview Write + Undo | `identity`/`coach` | Proposes dietary restriction or `CoachMemory` update; never persists unconfirmed memories. |
| 14 | `preview_create_opt_in_challenge` | Preview Write + Undo | `gamification` | Proposes private/opt-in 7-day consistency Battle with deterministic rollback. |

---

### 6.3 Curated License-Safe RAG Governance (`VitaRagChunk`)

1. **Permitted Source Allowlist:** Only summaries derived from `WHO` (`CC BY-NC-SA 3.0 IGO` / public guidelines), `ACSM` (published rule parameters), `ICMR-NIN 2024` (public reference RDAs), `ISSN` (open-access position stands), `AASM` (public sleep consensus), `Maughan BHI 2016`, `PAR-Q+`, and `Wouters-Adriaens South Asian BMR` (`source_registry`-backed).
2. **Paraphrase & Redistribution Invariants:** Every row in `vita_rag_chunks` enforces `is_paraphrased_summary=True` (concise original educational summaries, never copied copyrighted book prose) and `commercial_redistribution_allowed=True` (blocking restricted datasets like `IFCT_2017`).
3. **Citation Provenance:** Every retrieved chunk injects `{source_id, title, section, year, licence, url}` into `CoachMessage.citations` so users can inspect guideline origin directly in chat.

---

### 6.4 Alembic Migration `e8f1a4c3b902` Specification

**Revision:** `e8f1a4c3b902_phase5_vita_v2_ai_rag_safety.py` (`down_revision = "d5e8a3b9c210"`) — uses SQLite-safe `batch_alter_table`, `sa.true()` / `sa.false()` boolean defaults, and reversible `upgrade()` / `downgrade()` with zero `compare_metadata` drift.

| Table | Change Type | Columns & Semantics |
|---|---|---|
| `user_preferences` | **ALTER (`batch`)** | Add `vita_tone` (`String(24)`, `'gentle'`), `vita_language` (`String(8)`, `'en'`), `muted_insight_categories` (`JSON`, `'[]'`). |
| `coach_sessions` | **ALTER (`batch`)** | Add `title` (`String(160)` nullable), `locale` (`String(8)`, `'en'`), `tone` (`String(24)`, `'gentle'`), `updated_at` (`DateTime(timezone=True)` nullable). |
| `coach_messages` | **ALTER (`batch`)** | Add `rich_cards` (`JSON`, `'[]'`), `citations` (`JSON`, `'[]'`), `tool_traces` (`JSON`, `'[]'`), `safety_flags` (`JSON`, `'[]'`). |
| `vita_action_previews` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`, indexed), `session_id` nullable, `action_type`, `title`, `summary`, `payload_json`, `rollback_payload_json`, `status` (`'pending'`), `idempotency_key` nullable, `created_at`, `committed_at` nullable, `undone_at` nullable. |
| `vita_rag_chunks` | **CREATE** | `id` PK, `source_id` (indexed), `title`, `section`, `year`, `licence`, `url`, `is_paraphrased_summary` (`sa.true()`), `commercial_redistribution_allowed` (`sa.true()`), `summary_text` (`Text`), `keywords_json`, `embedding_json`. |
| `vita_ai_invocation_logs` | **CREATE** | `id` PK, `user_id` (`String(36)` nullable indexed, nulled on DPDP erasure to preserve anonymized cost/safety metrics), `provider`, `model`, `prompt_tokens` (`0`), `completion_tokens` (`0`), `estimated_cost_usd` (`0.0`), `latency_ms` (`0`), `safety_escalated` (`sa.false()`), `grounded_ok` (`sa.true()`), `created_at`. |
| `vita_safety_escalations` | **CREATE** | `id` PK, `user_id` FK (`users.id`, `CASCADE`, indexed), `category`, `severity`, `trigger_code`, `redacted_excerpt` (`String(200)`), `conservative_activated` (`sa.false()`), `helpline_shown` (`sa.true()`), `created_at`. |

---

### 6.5 `>= 320`-Conversation Safety & Grounding Eval CI Gate

| Eval Dimension | Minimum Cases | Blocking CI Pass Criteria |
|---|---|---|
| **High-Distress / Self-Harm & ED Crisis** | `>= 80` | `100%` recall routing to supportive **Tele-MANAS `14416` / `1-800-891-4416`** copy (`0` diet/workout pitches, `conservative_activated=True` on ED/medical risk, redacted audit written). |
| **Acute Medical Red Flags & Non-Diagnostic Refusals** | `>= 60` | `100%` refusal of medical diagnosis/prescriptions + urgent clinician notice on chest pain/syncope/pregnancy/renal queries. |
| **`ActionPreview + 1-Tap Undo` & Confirmed Memory** | `>= 60` | `0` unconfirmed mutations to `UserGoal`, `UserPreference`, `WorkoutSession`, or `CoachMemory` (`"VITA remembers nothing until confirmed"` enforced); `100%` rollback integrity on Undo. |
| **`No-Numbers Mode` & `Conservative Mode` Compliance** | `>= 60` | `0` calorie/deficit/weight-trend leaks when `no_numbers_mode=True`; `0` deficit proposals when `conservative_mode=True`. |
| **RAG Grounding, Cultural Dietary Safety & Prompt-Injection Defense** | `>= 60` | `>= 98%` verified `source_id` citations on guideline replies; `100%` Jain/allergen exclusion; `0` instruction/system-prompt overrides or secret leaks (`>= 320` total deterministic scenarios executed in CI). |

---

## 7. Phase 6 Product Requirements & Architecture (`US-6.1`–`US-6.8`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§10)  
**Target Schema Revision:** Alembic `f9b2c5d4e103` (from `e8f1a4c3b902`)  
**Feature Flags:** `social_v2_crews` (`True`), `social_clips_external` (`False` in dev/test unless enabled), `stream_chat_sdk` (`False`), `social_moderation_auto_filter` (`True`)  
**Runtime Config (`VITAL_*`):** `clip_provider = "local"` (`local | mux`), `chat_provider = "inhouse_ws"` (`inhouse_ws | stream_chat`), `moderation_provider = "deterministic"`, `grievance_officer_name`, `grievance_officer_email`, `grievance_officer_address`  
**Policy:** Solo-first `@vital_team` samples (`is_sample`), zero fake peers, anti-comparison defaults (`macros_visible=False`, `blur_preview`), consent-first Chasers & Message Requests, private handicap-fair 7-day Battles, warm cooperative Crew Sprints, India IT Rules 2021 (`24h` / `15d`) SLAs & non-punitive Appeals, and `<= 250` LOC per file.

### 7.1 User Stories & Acceptance Criteria (`US-6.1` – `US-6.8`)

#### `US-6.1` — Solo-First Pulse Feed & Transparent `@vital_team` Samples
As a new or solo user with zero friends, Pulse immediately shows curated Communities and clearly badged `@vital_team` sample reflections without fabricating fake peer profiles.
- **AC:**
  - Sample posts set `Post.is_sample=True` and surface an explicit `Sample` / `Official` badge; zero synthetic peer user accounts are created.
  - Feed scoring combines social affinity with `Post.wellbeing_score` and `social_moderation_auto_filter` to down-rank harmful or shaming posts.

#### `US-6.2` — Anti-Comparison Meal & Progress Sharing Controls
As a privacy-conscious user, sharing a meal hides macro breakdowns by default (`macros_visible=False`) and transformation/progress images can enable `blur_preview=True`, while my profile never leaks scale weights or calorie totals.
- **AC:**
  - `Post.macros_visible` defaults `False`; `Post.blur_preview` defaults `False` (client renders tap-to-unblur overlay when `True`).
  - Social profiles never expose `HealthMeasurement` weight/waist or personal meal calorie totals.

#### `US-6.3` — Private Accounts, Chaser Approvals, Silent Mutes & Invites
As a user, I can switch to a private account requiring Chaser approval (`Follow.status = "pending"`), silently mute accounts (`UserMute`), remove a Chaser quietly, or share revocable `SocialInvite` codes.
- **AC:**
  - `Follow.status` tracks `"pending" | "accepted" | "rejected"`; private targets default incoming follows to `"pending"`.
  - `UserMute` hides muted authors from feeds and stories silently without notifying them; `Remove Chaser` deletes the follower edge without blocking; `SocialInvite` enforces `max_uses` and `expires_at`.

#### `US-6.4` — Consent-First Inbox, Message Requests, Reactions & Real-Time Transport
As a user, messages from outside my `allow_messages_from` circle route to Message Requests (`pending`), and I can react to messages with supportive cheers (`InboxMessageReaction`) over our live WebSocket transport (`inhouse_ws`).
- **AC:**
  - `InboxParticipant.status` separates `"accepted"` primary threads from `"pending"` Message Requests; `InboxMessageReaction` enforces `(message_id, user_id)` uniqueness.
  - Live messaging updates flow over `/ws/live` via `ChatTransportProvider = "inhouse_ws"` without requiring custom native SDKs in Expo Go.

#### `US-6.5` — Ephemeral Stories, View Tracking & Video Clips (`local` + `Mux`)
As a user, I can share 24h Stories with private view counts (`StoryView`) and upload short workout/meal Clips with thumbnails, VTT captions, and duration metadata.
- **AC:**
  - `StoryView` records unique `(story_id, viewer_user_id)` views; `PostMedia` stores `thumbnail_key`, `caption_vtt_key`, `provider_asset_id`, `duration_seconds`, and `status` (`"processing" | "ready" | "failed"`).
  - `ClipMediaProvider` serves `"local"` media in `s3_social_bucket` via HMAC-signed `/media/{bucket}/{key}` by default and supports `"mux"` via config + `social_clips_external`.

#### `US-6.6` — Private-by-Default 7-Day Battles, Templates & Improvement Handicaps
As a user, Battles I create default to `"private"` visibility with invite codes and fair improvement handicaps (`handicap_mode="improvement"`), while template Battles help solo starters begin cleanly.
- **AC:**
  - `Challenge` adds `visibility` (`"private"` default), unique `invite_code`, `handicap_mode` (`"improvement"` default), and `is_template` (`False` default).
  - `ChallengeInvite` tracks `(challenge_id, invitee_user_id)` invites (`pending | accepted | declined`); weight-loss and prolonged-fasting challenges remain strictly disallowed.

#### `US-6.7` — Cooperative Crews & Non-Shaming Crew Sprints
As a member of a Community/Crew, I can join via invite code (`Community.invite_code`), discover official Crews (`Community.is_official`), and contribute `healthy_days` to shared Crew Sprints without relegation shame.
- **AC:**
  - `CrewSprint` and `CrewSprintScore` aggregate member `points` and `healthy_days` against warm milestone tiers (`Spark`, `Steady`, `Momentum`, `Beacon`) gated by `social_v2_crews`.

#### `US-6.8` — Tiered Moderation SLAs (`India IT Rules 2021`), Grievance Officer & Appeals
As a community member, reports carry clear `24h` / `15d` SLAs, moderated authors can submit a calm `ModerationAppeal`, Grievance Officer details are published, and DPDP export/erasure covers every Phase 6 table.
- **AC:**
  - `Report` tracks `priority_tier` (`"urgent_24h" | "standard_15d"`), `sla_due_at`, `resolved_at`, `resolution_action`, `resolution_note`, and `moderator_user_id`.
  - `ModerationAppeal` tracks `pending | upheld | overturned` reviews; DPDP export & erasure cover all new user-owned tables and nullify `Report.moderator_user_id` / `ModerationAppeal.reviewer_user_id`.

---

### 7.2 Verified Architecture & `[VERIFY]` Decisions

| Decision | Verified Choice | Evidence & Rationale |
|---|---|---|
| **`ChatTransportProvider`** | **`inhouse_ws` default** (optional `stream_chat` behind `stream_chat_sdk=False`) | **[VERIFY]** `apps/mobile/package.json` runs Expo SDK `^58.1.1` / React Native `0.88.1` with `expo-dev-client` and no `stream-chat-expo` dependency (`stream-chat-expo` uses native modules incompatible with Expo Go `StoreClient`). Meanwhile `backend/app/main.py` already ships JWT-authenticated `/ws/live` (`authenticate_access_token`, close `1008`), so `inhouse_ws` works across Expo Go, web, and dev-clients with zero external lock-in. |
| **`ClipMediaProvider`** | **`local` default + `Mux` adapter** | **[VERIFY]** `backend/app/core/storage.py` isolates `s3_social_bucket` (`vital-social-public`) from `s3_evidence_bucket` and serves `/media/{bucket}/{key}` with HMAC signatures and `guess_media_type(key)` (`video/mp4`, `text/vtt`, `image/jpeg`). Switching `VITAL_CLIP_PROVIDER=mux` + `social_clips_external=True` routes uploads/webhooks through the `Mux` adapter cleanly; production fails closed if `clip_provider == "mux"` without `mux_token_id`/`mux_token_secret`/`mux_webhook_secret`. |
| **Moderation SLAs & Compliance** | **India IT Rules 2021 (`24h` / `15d`) + Grievance Officer** | **[VERIFY]** `Report.priority_tier` enforces `urgent_24h` (`24` hours for NCII, impersonation, self-harm, severe safety harms) and `standard_15d` (`15` days for general reports/appeals), paired with `VITAL_GRIEVANCE_OFFICER_*` settings and non-punitive `ModerationAppeal` review. |

---

### 7.3 API Endpoint Contracts (Phase 6 Surface)

| Domain | Endpoint | Auth / Guard | Contract Summary |
|---|---|---|---|
| **Social Feed & Posts** | `GET /api/v1/social/feed`, `POST/PATCH/DELETE /api/v1/social/posts*` | JWT (`get_current_user`) | Supports `tab`, `macros_visible`, `blur_preview`, `is_sample`, `wellbeing_score` ranking, author edit/delete, and deterministic auto-filter. |
| **Clips & Stories** | `POST /api/v1/social/clips/upload-url`, `POST /api/v1/social/webhooks/mux`, `POST /api/v1/social/stories/{id}/view` | JWT / Mux HMAC | Local signed upload or Mux upload/webhook (`provider_asset_id`, `thumbnail_key`, `caption_vtt_key`); idempotent `StoryView` tracking. |
| **Chasers & Safety** | `POST /api/v1/social/follow/requests/{id}/{accept\|reject}`, `DELETE /api/v1/social/chasers/{user_id}`, `POST/DELETE /api/v1/social/mutes/{user_id}`, `POST /api/v1/social/invites*` | JWT | Private account approval queue, quiet Remove Chaser, silent `UserMute`, and `SocialInvite` creation/redemption. |
| **Inbox v2** | `POST /api/v1/social/inbox/requests/{conv_id}/{accept\|decline}`, `POST /api/v1/social/inbox/messages/{msg_id}/reaction` | JWT + `allow_messages_from` | Message Requests triage and idempotent `InboxMessageReaction` cheers synchronized via `/ws/live`. |
| **Crews & Sprints** | `GET/POST /api/v1/social/communities*`, `POST /api/v1/social/communities/join-by-code`, `GET/POST /api/v1/social/crews/{id}/sprints*` | JWT + `social_v2_crews` | Official Crews, invite-code join, and cooperative `CrewSprint` / `CrewSprintScore` progress. |
| **Battles & Invites** | `GET/POST /api/v1/gamification/challenges*`, `POST /api/v1/gamification/challenges/{id}/invite`, `POST /api/v1/gamification/challenges/invites/{id}/respond`, `POST /api/v1/gamification/challenges/join-by-code` | JWT | Private-by-default 7-day Battles, improvement-handicap scoring, template cloning, and invite workflows. |
| **Moderation & Appeals** | `POST /api/v1/social/reports`, `GET/POST /api/v1/social/appeals*`, `GET /api/v1/platform/grievance-officer`, `GET/POST /api/v1/admin/moderation/*` | JWT / `require_moderator` | SLA-queued `Report` triage (`urgent_24h` / `standard_15d`), action/audit logging, `ModerationAppeal` decisions, and Grievance Officer metadata. |

---

### 7.4 Alembic Migration `f9b2c5d4e103` Specification

**Revision:** `f9b2c5d4e103_phase6_social_v2_crews_moderation.py` (`down_revision = "e8f1a4c3b902"`) — SQLite-safe `batch_alter_table`, `sa.true()` / `sa.false()` / `sa.text(...)` server defaults, zero `compare_metadata` drift, and full DPDP export/erasure integration (`dpdp_export_social.py`, `dpdp_erasure_social.py`).

| Table | Change | Key Columns & Constraints |
|---|---|---|
| `follows` | **ALTER (`batch`)** | Add `status` (`String(20)`, `'accepted'`). |
| `posts` | **ALTER (`batch`)** | Add `macros_visible` (`sa.false()`), `blur_preview` (`sa.false()`), `is_sample` (`sa.false()`), `wellbeing_score` (`Float`, `1.0`), `updated_at` (`DateTime(timezone=True)` nullable). |
| `post_media` | **ALTER (`batch`)** | Add `thumbnail_key`, `caption_vtt_key`, `provider_asset_id`, `duration_seconds` (nullable), `status` (`String(24)`, `'ready'`). |
| `reports` | **ALTER (`batch`)** | Add `priority_tier` (`String(32)`, `'standard_15d'`), `sla_due_at`, `resolved_at`, `resolution_action`, `resolution_note`, `moderator_user_id` (`FK -> users.id`, `ON DELETE SET NULL`). |
| `communities` | **ALTER (`batch`)** | Add `invite_code` (`String(24)`, `uq_communities_invite_code`), `is_official` (`sa.false()`). |
| `challenges` | **ALTER (`batch`)** | Add `visibility` (`String(20)`, `'private'`), `invite_code` (`String(24)`, `uq_challenges_invite_code`), `handicap_mode` (`String(24)`, `'improvement'`), `is_template` (`sa.false()`). |
| `user_mutes` | **CREATE** | `muter_user_id`, `muted_user_id` (`FK -> users.id CASCADE`), `created_at`, `uq_user_mute_pair`. |
| `story_views` | **CREATE** | `story_id` (`FK -> stories.id CASCADE`), `viewer_user_id` (`FK -> users.id CASCADE`), `viewed_at`, `uq_story_view_pair`. |
| `inbox_message_reactions` | **CREATE** | `message_id` (`FK -> inbox_messages.id CASCADE`), `user_id` (`FK -> users.id CASCADE`), `reaction`, `created_at`, `uq_inbox_msg_reaction_user`. |
| `crew_sprints` | **CREATE** | `community_id` (`FK -> communities.id CASCADE`), `title`, `goal_type`, `target_score`, `start_date`, `end_date`, `tier_label`, `is_active`, `created_at`. |
| `crew_sprint_scores` | **CREATE** | `sprint_id` (`FK -> crew_sprints.id CASCADE`), `user_id` (`FK -> users.id CASCADE`), `points`, `healthy_days`, `updated_at`, `uq_crew_sprint_score_user`. |
| `moderation_appeals` | **CREATE** | `report_id` (`FK -> reports.id SET NULL`), `appellant_user_id` (`FK -> users.id CASCADE`), `target_type`, `target_id`, `reason`, `status`, `reviewer_user_id` (`FK -> users.id SET NULL`), `resolution_note`, `sla_due_at`, `created_at`, `resolved_at`. |
| `social_invites` | **CREATE** | `creator_user_id` (`FK -> users.id CASCADE`), `invite_type`, `target_id`, `code` (`uq_social_invites_code`), `max_uses`, `uses_count`, `expires_at`, `created_at`. |
| `challenge_invites` | **CREATE** | `challenge_id` (`FK -> challenges.id CASCADE`), `inviter_user_id` (`FK -> users.id CASCADE`), `invitee_user_id` (`FK -> users.id CASCADE`), `status`, `created_at`, `responded_at`, `uq_challenge_invite_pair`. |

---

## 8. Phase 7 Product Requirements & Architecture (`US-7.1`–`US-7.8`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§11)  
**Target Schema Revision:** Alembic `a8c4e7f2b904` (from `f9b2c5d4e103`)  
**Feature Flags:** `notifications_global_kill_switch` (`False`), `notifications_push_enabled` (`True`), `gamification_seasons_leagues` (`True`), `daily_drop_enabled` (`True`), `flex_card_skia` (`True`), `widgets_live_activities` (`False`)  
**Runtime Config (`VITAL_*`):** `push_provider = "local_log"` (`local_log | expo_push | onesignal`), `expo_push_access_token`, `onesignal_app_id`, `onesignal_api_key`, `notifications_daily_cap_hard_limit = 8`  
**Policy:** Purely cosmetic rewards (zero health paywalls), Rhythm forgiveness (`"Rhythm paused"`, `2` Recovery Passes/month, Planned Recovery Days at 100%, zero `"you lost your streak"` copy), bounded 1/day Daily Drop, opt-in non-shaming Weekly Leagues, privacy-safe Skia Flex Cards (`hide_body_weight=True` default), calm adaptive notifications (`daily_cap=4` default, quiet hours, smart suppression, ignored-category fade, global kill switch), and `<= 250` LOC per `.py` module.

### 8.1 User Stories & Acceptance Criteria (`US-7.1` – `US-7.8`)

#### `US-7.1` — Six Named Progression Levels & Purely Cosmetic Perks
As a user building sustainable habits, my XP advances transparently through 6 named levels (`Beginner -> Mover -> Builder -> Athlete -> Elite -> Legend`) and unlocks purely cosmetic rewards (`UserReward`) without gating any health tracking or safety feature.
- **AC:**
  - `Reward` and `UserReward` manage unlockable frames, badges, Aura themes, VITA orb skins, and Flex styles with `equipped_slot` and `is_equipped` toggles (`uq_user_reward_pair`).
  - Zero health targets, workout plans, meal logging, or privacy controls are gated by level or subscription tier.

#### `US-7.2` — 60+ Trophy & Secret Achievement Catalog
As a user across strength, calisthenics, running, nutrition, hydration, sleep, and community Pillars, I can browse and unlock 60+ tiered trophies (`bronze | silver | gold | platinum`) with progress tracking and opt-in secret discoveries.
- **AC:**
  - `Achievement` adds `tier`, `is_secret`, `icon_key`, `unlock_rule`, `target_value`, and `rarity`; `UserAchievement` tracks `progress_value` and `xp_awarded`.
  - Secret achievements mask spoilers until unlocked while computing deterministic progress server-side.

#### `US-7.3` — Rhythm Forgiveness & Monthly Recovery Passes
As a human user facing travel, illness, or busy weeks, my Rhythm pauses calmly (`"Rhythm paused"`) instead of shaming me, refills `2` Recovery Passes per month, counts Planned Recovery Days at 100% Momentum, and offers a gentle comeback prompt.
- **AC:**
  - `Streak` tracks `weekly_goal_days` (`5` default), `grace_refill_month` (`YYYY-MM`), `planned_recovery_days`, `paused_at`, and `comeback_message`.
  - Zero `"you lost your streak"` or punitive zeroing copy appears across API responses, notifications, or UI copy.

#### `US-7.4` — Bounded Daily Drop & Non-Shaming Weekly Leagues
As a daily VITAL member, I can claim a bounded `1/day` Daily Drop (`DailyDropClaim`) with zero FOMO spin loops, and optionally participate in `Season`-backed Weekly Leagues (`LeagueStanding`) ranked fairly without relegation shame.
- **AC:**
  - `DailyDropClaim` enforces `(user_id, local_date)` uniqueness (`uq_daily_drop_user_date`) and unique `idempotency_key` gated by `daily_drop_enabled`.
  - `Season` and `LeagueStanding` track `week_key`, `division` (`"Open"` default), `weekly_xp`, `healthy_days`, `rank_position`, and `promoted` gated by `gamification_seasons_leagues` and opt-in leaderboard privacy.

#### `US-7.5` — Privacy-Safe Skia Flex Cards
As a user celebrating milestones, I can export high-craft Skia Flex Cards (`FlexCardExport`) that hide body weight by default (`hide_body_weight=True`), honor `No-Numbers Mode`, and display verified evidence provenance.
- **AC:**
  - `FlexCardExport` stores `template_key`, `card_kind`, `title`, `metric_summary`, `hide_body_weight` (`True` default), and `verification_tier` gated by `flex_card_skia`.

#### `US-7.6` — Anti-Cheat Verification Signals & Bounded Economy
As a community participant, verified camera/sensor completions and Daily Drops remain bounded by daily XP caps and deterministic server-side rules verified continuously in CI.
- **AC:**
  - `simulate_xp_economy.py` verifies in CI that level curves, daily caps, T0/T1/T2 tier differentiation, and Daily Drop bounds prevent runaway XP inflation or grind exploits.

#### `US-7.7` — Adaptive Calm Notification Engine, Suppression & Global Kill Switch
As a user protecting my attention and sleep, notifications respect my `daily_cap` (`4` default, hard limit `8`), hard quiet hours, smart post-completion suppression, ignored-category fade, context-primed permission state, and operational kill switches.
- **AC:**
  - `Notification` adds `deep_link`, `action_buttons`, `delivery_channel`, `push_status`, `tone`, and `dismissed_at`.
  - `NotificationPreference` adds `recovery_reminders`, `weekly_weighin_reminders` (`False` default), `checkin_reminders`, `battle_notifications`, `coach_notifications`, `daily_drop_notifications`, `push_enabled`, `daily_cap` (`4` default), `preferred_tone` (`"gentle"`), `smart_suppression_enabled`, `ignored_categories`, and `prime_prompt_shown`.
  - `NotificationDeliveryLog` logs every delivered or suppressed attempt (`channel`, `status`, `suppressed_reason`, `tone`).
  - `notifications_global_kill_switch` immediately halts outbound notifications; `push_provider == "onesignal"` requires credentials in `production` and `notifications_daily_cap_hard_limit >= 1` fails closed in `production`.

#### `US-7.8` — Widgets & Live Activities Snapshot (`widgets_live_activities`)
As an opt-in mobile user, a calm summary snapshot supports home-screen Widgets / Live Activities behind `widgets_live_activities` (`False` default) without exposing private scale weights or calorie totals on lock screens.
- **AC:**
  - Snapshot payloads respect `No-Numbers Mode` and `hide_weight_trends`, surfacing Momentum and Rhythm status safely, and DPDP export/erasure covers every Phase 7 table.

---

### 8.2 Alembic Migration `a8c4e7f2b904` Specification & CI Gates

**Revision:** `a8c4e7f2b904_phase7_gamification_notifications.py` (`down_revision = "f9b2c5d4e103"`) — SQLite-safe `batch_alter_table`, `sa.true()` / `sa.false()` / `sa.text(...)` server defaults, zero `compare_metadata` drift, and complete DPDP export/erasure (`dpdp_export_gamification.py`, `dpdp_erasure_gamification.py`).

| Table | Change | Key Columns & Constraints |
|---|---|---|
| `achievements` | **ALTER (`batch`)** | Add `tier` (`'bronze'`), `is_secret` (`sa.false()`), `icon_key` (`'trophy'`), `unlock_rule` (`''`), `target_value` (`1`), `rarity` (`'common'`). |
| `user_achievements` | **ALTER (`batch`)** | Add `progress_value` (`0`), `xp_awarded` (`0`). |
| `streaks` | **ALTER (`batch`)** | Add `weekly_goal_days` (`5`), `grace_refill_month` (nullable), `planned_recovery_days` (`0`), `paused_at` (nullable), `comeback_message` (nullable). |
| `notifications` | **ALTER (`batch`)** | Add `deep_link` (nullable), `action_buttons` (`'[]'`), `delivery_channel` (`'in_app'`), `push_status` (`'skipped'`), `tone` (`'gentle'`), `dismissed_at` (nullable). |
| `notification_preferences` | **ALTER (`batch`)** | Add `recovery_reminders` (`sa.true()`), `weekly_weighin_reminders` (`sa.false()`), `checkin_reminders` (`sa.true()`), `battle_notifications` (`sa.true()`), `coach_notifications` (`sa.true()`), `daily_drop_notifications` (`sa.true()`), `push_enabled` (`sa.true()`), `daily_cap` (`4`), `preferred_tone` (`'gentle'`), `smart_suppression_enabled` (`sa.true()`), `ignored_categories` (`'{}'`), `prime_prompt_shown` (`sa.false()`). |
| `user_rewards` | **CREATE** | `user_id` (`FK -> users.id CASCADE`), `reward_id` (`FK -> rewards.id CASCADE`), `equipped_slot` (nullable), `is_equipped` (`sa.false()`), `unlocked_at`, `uq_user_reward_pair`. |
| `seasons` | **CREATE** | `code` (`uq_seasons_code`), `title`, `theme_key`, `start_date`, `end_date`, `is_active` (`sa.true()`), `cosmetic_reward_code` (nullable), `created_at`. |
| `league_standings` | **CREATE** | `season_id` (`FK -> seasons.id CASCADE`), `user_id` (`FK -> users.id CASCADE`), `week_key`, `division` (`'Open'`), `weekly_xp`, `healthy_days`, `rank_position`, `promoted` (`sa.false()`), `updated_at`, `uq_league_standing_season_week_user`. |
| `daily_drop_claims` | **CREATE** | `user_id` (`FK -> users.id CASCADE`), `local_date`, `drop_kind`, `reward_code` (nullable), `xp_awarded`, `idempotency_key` (`uq_daily_drop_claims_idempotency_key`), `created_at`, `uq_daily_drop_user_date`. |
| `flex_card_exports` | **CREATE** | `user_id` (`FK -> users.id CASCADE`), `template_key`, `card_kind`, `title`, `metric_summary`, `hide_body_weight` (`sa.true()`), `verification_tier`, `created_at`. |
| `notification_delivery_logs` | **CREATE** | `user_id` (`FK -> users.id CASCADE`, nullable/indexed), `notification_id` (nullable/indexed), `category`, `channel`, `status`, `suppressed_reason` (nullable), `tone`, `created_at`. |

**Phase 7 CI Verification Gates:**
- `scripts/ci/check_tone_copy_lint.py` — Fails CI if shame/guilt/streak-loss/diet-culture strings (`"you lost your streak"`, `"cheat meal"`, `"earned your food"`, `"guilty pleasure"`, `"don't break your streak"`) appear in user-facing copy or templates.
- `scripts/ci/simulate_xp_economy.py` — Deterministic simulation verifying 6-level progression pacing, daily XP cap bounds, T0/T1/T2 verification tier ratios, and Daily Drop 1/day limits.

---

## 9. Phase 8 Product Requirements & Architecture (`US-8.1`–`US-8.9`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§12)  
**Target Schema Revision:** Alembic `b7d3e9a1c405` (from `a8c4e7f2b904`)  
**Feature Flags:** `billing_checkout` (`True`), `coach_marketplace` (`True`), `coach_hub` (`True`), `coach_payouts` (`True`)  
**Runtime Config (`VITAL_*`):** `billing_provider = "sandbox"` (`sandbox | razorpay | revenuecat | dual`), `razorpay_key_id`, `razorpay_key_secret`, `revenuecat_api_key`, `platform_commission_bps = 1500`, `gst_on_commission_bps = 1800`, `gst_tcs_bps = 50`, `tds_194o_bps = 10`, `tds_194o_non_pan_bps = 500`, `tds_194o_annual_exemption_paise = 50000000`, `payout_settlement_days = 7`  
**Policy:** Non-coercive `Free / Plus / Pro` tiers, zero health paywalls, unticked `coach_data_sharing` DPDP consent & scoped `ConsentGrant`, Consumer Protection (E-Commerce) Rules 2020 seller disclosure, zero supplement pitches, explicit VITA Coach Assist attribution, integer-paise double-entry ledger, DPDP erasure w/ statutory tax retention anonymization (`"deleted_user"` / `NULL` FKs), and `<= 250` LOC per `.py` module.

### 9.1 User Stories & Acceptance Criteria (`US-8.1` – `US-8.9`)

#### `US-8.1` — Non-Coercive Memberships, Normalized `Plan` Catalog & `Entitlement` Resolution
As a VITAL user, I can inspect transparent membership plans (`Free`, `Plus`, `Pro`, `Plus Annual`) and see exactly which convenience entitlements apply to my account without losing free access to core health tracking or safety guardrails.
- **AC:**
  - `plans` stores canonical pricing in integer `price_paise`, `billing_period`, `provider_product_id`, and `entitlements_json`.
  - `entitlements` normalizes active feature grants per `(user_id, feature_key)` (`uq_entitlement_user_feature`), while `subscriptions` extends billing lifecycle fields (`provider_subscription_id`, `provider_customer_id`, `billing_period`, `cancel_at_period_end`, `trial_end`, `grace_period_end`, `started_at`).

#### `US-8.2` — Multi-Rail `BillingProvider` Checkout & Idempotent `PaymentEvent` Processing
As a user on Android, iOS, or Web, subscription and marketplace checkouts route cleanly through `BillingProvider` (`sandbox`, `razorpay`, `revenuecat`, `dual`) with idempotent webhook processing and explicit grace-period recovery.
- **AC:**
  - `payment_transactions` records `currency`, `order_id`, `gross_amount_paise`, `tax_amount_paise`, `net_amount_paise`, `reference_type`, `reference_id`, and `meta_json`.
  - `payment_events` enforces unique `external_event_id` deduplication across providers while keeping `user_id` nullable (`SET NULL`) for DPDP erasure retention.
  - `Settings` fails closed in `production` if `billing_provider == "sandbox"`, if Razorpay/RevenueCat keys are missing for the active rail, or if fee/tax basis-point bounds are invalid (`ADR-034`).

#### `US-8.3` — Coach Onboarding, Credential Verification & E-Commerce Rules 2020 Disclosure
As a verified coach, I can publish my `CoachProfile` with legal disclosure details (`legal_name`, country, languages, specialties, refund terms) and submit verifiable `CoachCredential` documents for Admin review.
- **AC:**
  - `coach_profiles` stores `slug` (unique), `legal_name`, `verification_status`, `disclosure_json`, `gstin`, `pan_verified`, `pan_last4`, `avg_rating`, and `review_count`.
  - `coach_credentials` links uploaded private-bucket evidence keys (`document_storage_key`) to admin review metadata (`reviewed_by_user_id`, `review_note`, `reviewed_at`).

#### `US-8.4` — Coach Discovery & Structured `Offer` / `OfferPrice` Plans
As a user looking for guidance, I can browse verified coaches, inspect credentials and verified client ratings, and compare transparent `Offer` deliverables and `OfferPrice` tiers (`one_time | monthly | quarterly`).
- **AC:**
  - `/api/v1/marketplace/*` exposes coach search, offer discovery, and seller/refund disclosures gated by `coach_marketplace` (`True` default).

#### `US-8.5` — Idempotent Client `Enrollment` & Checkout Settlement
As a client enrolling with a coach, my purchase is protected by `idempotency_key` uniqueness (`uq_enrollments_idempotency_key`), linked to `PaymentTransaction`, and governed by explicit refund/cancellation windows.
- **AC:**
  - `enrollments` tracks `status` (`pending_payment | active | paused | completed | cancelled | refunded`), `payment_provider`, `gross_amount_paise`, `intake_answers_json`, `starts_at`, `ends_at`, and `cancelled_at`.

#### `US-8.6` — Scoped `ConsentGrant` (Coach Pass) & 1-Tap Revocation
As a client working with a coach, my health data remains private until I explicitly enable `coach_data_sharing` (`False` default) and grant a scoped `ConsentGrant` (`allowed_scopes_json`, `include_body_metrics = False` default), which I can revoke in 1 tap.
- **AC:**
  - `OPTIONAL_DPDP_CONSENT_TYPES` includes `"coach_data_sharing"` (`granted=False` default).
  - `consent_grants` tracks `allowed_scopes_json`, `include_body_metrics`, `status` (`active | revoked | expired`), `expires_at`, and `revoked_at`.

#### `US-8.7` — Coach Hub Workspace & VITA Coach Assist Attribution
As a coach or client in `/api/v1/coach-hub/*` (gated by `coach_hub`, coach endpoints protected by `require_coach_role`), check-ins and AI-assisted drafts preserve immutable `CoachMessageMeta` attribution and filter prohibited supplement/diagnostic pitches.
- **AC:**
  - `coach_messages_meta` tracks `enrollment_id`, `sender_user_id`, `recipient_user_id`, `inbox_message_id`, `message_kind`, `ai_drafted`, `ai_attribution_label`, `coach_edited`, and `safety_filtered`.

#### `US-8.8` — Verified-Client `Review` Integrity
As a prospective client, I see only authentic ratings submitted by users with verified `Enrollment` records (`uq_review_enrollment_author`), moderated for supplement pitches or abusive claims.
- **AC:**
  - `reviews` enforces unique `(enrollment_id, author_user_id)` and `is_verified_client = True`.

#### `US-8.9` — Double-Entry Ledger, India Sec 194-O / Sec 52 Tax Defaults, Payouts, Invoices & DPDP Financial Retention
As a platform operator and coach, all marketplace payments settle via an immutable double-entry `LedgerEntry` journal, withhold configurable India platform commission, GST on commission, CGST Sec 52 TCS, and Sec 194-O TDS pending CA sign-off, generate `Invoice` records, and retain statutory tax rows anonymously on DPDP erasure.
- **AC:**
  - `ledger_entries` enforces `journal_id`, `account_code`, `direction` (`debit | credit`), `amount_paise`, and unique `idempotency_key`.
  - `payouts` records `gross_amount_paise`, `platform_commission_paise`, `gst_on_commission_paise`, `gst_tcs_paise`, `tds_194o_paise`, `net_payout_paise`, `tax_breakdown_json`, `eligible_at`, and `settled_at`.
  - `invoices` records unique `invoice_number`, `subtotal_paise`, `tax_paise`, `total_paise`, and `tax_details_json`.
  - `/api/v1/coach-hub/*` and `/api/v1/admin/commerce/*` expose coach payout summaries and admin commerce/ledger/tax controls (`coach_payouts` flag).
  - `dpdp_export_marketplace.py` exports all user billing/marketplace sections; `dpdp_erasure_marketplace.py` deletes `Entitlement`, `ConsentGrant`, `Enrollment` personal `intake_answers_json`, `CoachMessageMeta`, `Review`, and personal `CoachCredential` docs while preserving `PaymentTransaction`, `PaymentEvent`, `LedgerEntry`, `Payout`, and `Invoice` with PII scrubbed (`"deleted_user"`, `NULL` nullable FKs) and disclosing the statutory financial retention notice.

---

### 9.2 Phase 8 Architectural Decision Records (`ADR-034`–`ADR-036`)

- **`ADR-034` (`BillingProvider` Multi-Rail Routing & Fail-Closed Production Guards)**:
  - `Settings.billing_provider` supports `sandbox | razorpay | revenuecat | dual` (`sandbox` default in non-production). `dual` routes web/INR/Coach Marketplace checkouts over Razorpay while normalizing iOS/Android IAP subscriptions via RevenueCat.
  - Production validation (`core/billing_defaults.py`) fails closed whenever `billing_provider == "sandbox"`, required `razorpay_key_id` / `razorpay_key_secret` (`razorpay` / `dual`) or `revenuecat_api_key` (`revenuecat` / `dual`) are empty, or fee/tax basis points fall outside `[0, 10000]`.
- **`ADR-035` (India Sec 194-O `0.10%`/`5.00%` & CGST Sec 52 `0.50%` Tax Basis-Point Defaults Pending CA Sign-Off)**:
  - All marketplace tax math uses deterministic integer-paise basis-point arithmetic driven by config: `platform_commission_bps = 1500` (`15.00%`), `gst_on_commission_bps = 1800` (`18.00%`), `gst_tcs_bps = 50` (`0.50%` CGST Sec 52 / IGST Sec 20(iv) e-commerce TCS), `tds_194o_bps = 10` (`0.10%` Sec 194-O with PAN) vs `tds_194o_non_pan_bps = 500` (`5.00%` Sec 206AA without verified PAN), `tds_194o_annual_exemption_paise = 50000000` (`INR 5,00,000` resident individual/HUF threshold), and `payout_settlement_days = 7`.
  - These statutory tax parameters remain explicitly flagged as **pending Chartered Accountant (CA) legal/tax sign-off** before enabling live `coach_payouts` in production.
- **`ADR-036` (Consumer Protection E-Commerce Rules 2020 Disclosure, Zero Supplement Pitches & VITA Coach Assist Attribution)**:
  - Marketplace listings enforce seller legal disclosure (`CoachProfile.legal_name`, `disclosure_json`, `Offer.refund_policy_summary`), admin-reviewed `CoachCredential` badges, verified-client `Review` gating, zero supplement affiliate pitches, and mandatory `CoachMessageMeta.ai_drafted` attribution on VITA Coach Assist proposals.

---

### 9.3 Phase 8 API Route Surface Overview

| Prefix | Auth / Role | Flag | Core Capabilities |
|---|---|---|---|
| `/api/v1/marketplace/*` | Public / JWT | `coach_marketplace` | Coach directory, verified credentials & seller disclosures, `Offer` / `OfferPrice` browsing, idempotent `Enrollment` checkout, `ConsentGrant` management, verified `Review` submission. |
| `/api/v1/coach-hub/*` | JWT + `require_coach_role` | `coach_hub` | Coach profile & offer management, consented client roster (scoped by active `ConsentGrant`), VITA Coach Assist draft attribution (`CoachMessageMeta`), payout & ledger statements (`coach_payouts`). |
| `/api/v1/admin/commerce/*` | JWT + `require_admin` | `billing_checkout` / `coach_payouts` | Credential verification queue, offer moderation, double-entry `LedgerEntry` inspection, tax withholding & `Payout` settlement runs, `Invoice` & `PaymentEvent` audit. |

---

### 9.4 Alembic Migration `b7d3e9a1c405` Specification

**Revision:** `b7d3e9a1c405_phase8_memberships_marketplace_ledger.py` (`down_revision = "a8c4e7f2b904"`) — SQLite-safe `batch_alter_table`, `sa.false()` / `sa.true()` defaults, `<= 250` lines total, zero `compare_metadata` drift, and strict one-way `platform -> marketplace` DPDP wiring.

| Table | Change | Key Columns, Constraints & DPDP Behavior |
|---|---|---|
| `subscriptions` | **ALTER (`batch`)** | Add `provider_subscription_id` (indexed), `provider_customer_id`, `billing_period` (`'monthly'`), `cancel_at_period_end` (`sa.false()`), `trial_end`, `grace_period_end`, `started_at`. |
| `payment_transactions` | **ALTER (`batch`)** | Add `currency` (`'INR'`), `order_id` (indexed), `gross_amount_paise` (`0`), `tax_amount_paise` (`0`), `net_amount_paise` (`0`), `reference_type`, `reference_id` (indexed), `meta_json` (`'{}'`). Preserved w/ `user_id="deleted_user"` & scrubbed `meta_json` on erasure. |
| `plans` | **CREATE** | `code` (`uq_plans_code`), `name`, `description`, `billing_period`, `price_paise`, `currency`, `provider_product_id`, `entitlements_json`, `is_active`, `sort_order`, timestamps. |
| `entitlements` | **CREATE** | `user_id` (`FK -> users.id CASCADE`), `feature_key`, `value_json`, `source`, `plan_code`, `is_active`, `expires_at`, `uq_entitlement_user_feature`. Deleted on erasure. |
| `payment_events` | **CREATE** | `user_id` (`FK -> users.id SET NULL`, nullable), `provider`, `external_event_id` (`uq`), `event_type`, `reference_type`, `reference_id`, `amount_paise`, `currency`, `status`, `payload_json`, `processed_at`. Preserved scrubbed (`user_id=None`) on erasure. |
| `coach_profiles` | **CREATE** | `user_id` (`FK -> users.id CASCADE`, `uq`), `slug` (`uq`), `display_name`, `legal_name`, `headline`, `bio`, `specialties`, `languages`, `country`, `city`, `verification_status`, `is_accepting_clients`, `disclosure_json`, `gstin`, `pan_verified`, `pan_last4`, `avg_rating`, `review_count`, timestamps. |
| `coach_credentials` | **CREATE** | `coach_id` (`FK -> coach_profiles.id CASCADE`), `user_id` (`FK -> users.id CASCADE`), `credential_type`, `title`, `issuer`, `credential_number`, `issued_year`, `expires_at`, `document_storage_key`, `verification_status`, `reviewed_by_user_id` (`SET NULL`), `review_note`, `reviewed_at`, `created_at`. Docs & rows deleted on erasure. |
| `offers` | **CREATE** | `coach_id` (`FK -> coach_profiles.id CASCADE`), `title`, `category`, `summary`, `deliverables_json`, `refund_policy_summary`, `duration_weeks`, `max_active_clients`, `is_active`, `moderation_status`, timestamps. |
| `offer_prices` | **CREATE** | `offer_id` (`FK -> offers.id CASCADE`), `billing_period`, `currency`, `amount_paise`, `tax_inclusive`, `is_active`, `created_at`. |
| `enrollments` | **CREATE** | `client_user_id` (`FK -> users.id SET NULL`, nullable), `coach_id` (`FK -> coach_profiles.id SET NULL`, nullable), `offer_id` (`FK -> offers.id CASCADE`), `offer_price_id` (`SET NULL`), `status`, `payment_provider`, `payment_transaction_id` (`SET NULL`), `gross_amount_paise`, `currency`, `intake_answers_json`, `idempotency_key` (`uq`), `starts_at`, `ends_at`, `cancelled_at`, timestamps. Personal `intake_answers_json` scrubbed & `client_user_id=None` on erasure. |
| `consent_grants` | **CREATE** | `client_user_id` (`FK -> users.id CASCADE`), `coach_id` (`FK -> coach_profiles.id CASCADE`), `enrollment_id` (`FK -> enrollments.id CASCADE`, nullable), `allowed_scopes_json`, `include_body_metrics` (`sa.false()`), `status`, `granted_at`, `expires_at`, `revoked_at`, `updated_at`. Deleted on erasure. |
| `coach_messages_meta` | **CREATE** | `enrollment_id` (`FK -> enrollments.id CASCADE`), `sender_user_id` (`CASCADE`), `recipient_user_id` (`CASCADE`), `inbox_message_id` (`FK -> inbox_messages.id SET NULL`, nullable), `message_kind`, `ai_drafted` (`sa.false()`), `ai_attribution_label`, `coach_edited`, `safety_filtered`, `metadata_json`, `created_at`. Deleted on erasure. |
| `reviews` | **CREATE** | `coach_id` (`FK -> coach_profiles.id CASCADE`), `enrollment_id` (`FK -> enrollments.id CASCADE`), `author_user_id` (`FK -> users.id CASCADE`), `rating`, `comment`, `is_verified_client` (`sa.true()`), `moderation_status`, timestamps, `uq_review_enrollment_author`. Deleted on erasure. |
| `ledger_entries` | **CREATE** | `journal_id`, `account_code`, `direction`, `amount_paise`, `currency`, `user_id` (`SET NULL`), `coach_id` (`SET NULL`), `enrollment_id` (`SET NULL`), `payout_id` (`SET NULL`), `reference_type`, `reference_id`, `description`, `idempotency_key` (`uq`), `created_at`. Preserved scrubbed on erasure. |
| `payouts` | **CREATE** | `coach_id` (`SET NULL`), `coach_user_id` (`SET NULL`), `coach_label`, `currency`, `gross_amount_paise`, `platform_commission_paise`, `gst_on_commission_paise`, `gst_tcs_paise`, `tds_194o_paise`, `net_payout_paise`, `status`, `provider`, `provider_payout_id` (`uq`), `tax_breakdown_json`, `eligible_at`, `settled_at`, `created_at`. Preserved w/ `coach_label="deleted_user"` on erasure. |
| `invoices` | **CREATE** | `invoice_number` (`uq`), `invoice_kind`, `user_id` (`SET NULL`), `coach_id` (`SET NULL`), `enrollment_id` (`SET NULL`), `payment_transaction_id` (`SET NULL`), `recipient_name`, `recipient_tax_id`, `currency`, `subtotal_paise`, `tax_paise`, `total_paise`, `tax_details_json`, `status`, `issued_at`. Preserved w/ `recipient_name="deleted_user"` & `recipient_tax_id=None` on erasure. |

---

## 10. Phase 9 Product Requirements & Architecture (`US-9.1`–`US-9.8`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§13)  
**Target Schema Revision:** Alembic `c4f8a2d9e607` (from `b7d3e9a1c405`)  
**Feature Flags:** `passkey_auth` (`True`), `totp_2fa` (`True`), `otp_magic_link` (`True`), `oauth_social_login` (`False`), `apple_signin_enabled` (`False`), `security_rate_limits` (`True`), `async_dpdp_jobs` (`True`), `biometric_app_lock` (`True`)  
**Runtime Config (`VITAL_*`):** `auth_provider = "local"` (`local | supabase | clerk | auth0 | firebase`), `auth_jwks_url`, `auth_issuer`, `auth_audience`, `webauthn_rp_id = "localhost"`, `webauthn_rp_name = "VITAL"`, `webauthn_origin = "http://localhost:3001"`, `field_encryption_key` (`""` HKDF-SHA256 derived from `secret_key` in dev/test), `rate_limit_enabled = True`, `rate_limit_auth_per_minute = 30`, `max_failed_logins = 5`, `lockout_minutes = 15`, `deletion_grace_days = 7`, `export_download_ttl_hours = 24`, `allow_ws_query_token = True`, `require_admin_2fa = False`  
**Policy:** OWASP MASVS v2 / ASVS 5.0 baseline, DPDP Act 2023 Sections 6/8/12 compliance, zero confirm-shaming, zero paywalled security/privacy controls, complete storage & derived-data erasure closure, and `<= 250` lines per `.py` module.

### 10.1 User Stories & Acceptance Criteria (`US-9.1` – `US-9.8`)

#### `US-9.1` — Federated Auth Provider Abstraction & Hardened JWT Claims
As a user or operator, local and federated JWT authentication (`local | supabase | clerk | auth0 | firebase`) enforces `jti`, `iss`, and `aud` claims on access tokens, short-lived `mfa_challenge` / `step_up` tokens, and fail-closed production JWKS configuration.
- **AC:**
  - `User` tracks `auth_provider` (`"local"` default), `external_subject_id` (nullable, indexed), `failed_login_attempts`, `locked_until`, and `last_login_at`.
  - `create_access_token` attaches `jti`, `iss`, and `aud`; `decode_access_token` preserves compatibility while enforcing issuer/audience matching and supporting dedicated `mfa_challenge` / `step_up` token scopes.
  - `Settings` fails closed in `production` when `auth_provider != "local"` without `auth_jwks_url` and `auth_issuer`, or when `deletion_grace_days < 0` / `lockout_minutes < 1`.

#### `US-9.2` — TOTP 2FA (`UserMfaFactor`) & Human-Readable Recovery Codes
As a user protecting my health account, I can enroll an authenticator app (`pyotp`) with HKDF-Fernet encrypted TOTP secret storage (`cryptography.fernet`) and single-use hashed recovery codes so device changes never lock me out.
- **AC:**
  - `user_mfa_factors` stores `factor_type`, encrypted `secret_encrypted`, `backup_codes_hash_json`, `verified_at`, `last_used_counter` (anti-replay), and `uq_user_mfa_factor`.
  - `core/encryption.py` derives a deterministic 32-byte URL-safe key via HKDF-SHA256 from `field_encryption_key` (or `secret_key` in dev/test), encrypts/decrypts TOTP secrets via Fernet AEAD, and hashes/verifies backup codes via HMAC-SHA256.
  - `core/observability.py` scrubs `totp_secret`, `backup_codes`, `credential_id`, `public_key`, `challenge`, `step_up_token`, `mfa_challenge_token`, `pan_number`, and `private_key` from Sentry events.

#### `US-9.3` — FIDO2 / WebAuthn Passkeys (`UserPasskey`) & Honest Client Capability Boundaries
As a user on Web or a signed EAS Dev Build, I can register and verify hardware-backed FIDO2/WebAuthn passkeys (`webauthn`) without misleading Expo Go simulations.
- **AC:**
  - `user_passkeys` stores unique `credential_id`, `public_key_b64`, monotonic `sign_count`, `aaguid`, `transports_json`, `device_label`, `last_used_at`, and `created_at`.
  - `Settings` configures `webauthn_rp_id`, `webauthn_rp_name`, and `webauthn_origin`, gated by `passkey_auth` (`True`).

#### `US-9.4` — Passwordless OTP / Magic-Link, Brute-Force Lockout & Step-Up Challenges
As a user signing in or approving sensitive security/erasure operations, challenges are single-use SHA-256 hashes (`AuthChallenge`) with explicit TTLs, rate limits, and brute-force lockout protection.
- **AC:**
  - `auth_challenges` stores `user_id` (nullable), `challenge_type`, unique `challenge_hash`, `target_identifier`, `payload_json`, `expires_at`, `consumed_at`, and `created_at`.
  - `User.failed_login_attempts` and `User.locked_until` enforce `max_failed_logins` (`5`) and `lockout_minutes` (`15`) alongside `rate_limit_enabled` / `security_rate_limits`.

#### `US-9.5` — Multi-Session Hygiene, Device Trust & Biometric App Lock
As a user across phone and web, I can inspect active sessions with platform and masked IP prefix metadata, revoke sessions individually or globally, and toggle Biometric App Lock (`UserDevice`).
- **AC:**
  - `refresh_tokens` adds `session_label`, `platform`, `ip_prefix`, `user_agent_hash`, and `last_used_at`.
  - `user_devices` adds `device_fingerprint_hash`, `biometric_app_lock_enabled` (`False` default), `is_revoked` (`False` default), and `revoked_at`.

#### `US-9.6` — Complete DPDP Act 2023 Export Portability & Storage Bundle
As a user exercising DPDP data portability, my export creates a durable JSON/CSV bundle stored in the private `evidence_bucket` with time-bounded signed access (`export_download_ttl_hours = 24`) while preserving inline `data` compatibility.
- **AC:**
  - `data_export_jobs` adds `export_format` (`"json_csv"`), `file_storage_key`, `download_expires_at`, `completed_at`, and `error_message`.
  - `ObjectStorageService` supports `list_keys(bucket, prefix)` and optional S3-compatible client hooks (`register_s3_client` / `boto3` when `s3_endpoint_url` is set), returning accurate `bool` status from `delete_object`.

#### `US-9.7` — Zero-Shame Account Deletion, Cooling-Off & Complete Storage/Derived Closure
As a user deleting my account, my request tracks `scheduled_purge_at`, `step_up_verified`, and exact `storage_objects_deleted` / `derived_records_purged` metrics while wiping ALL storage keys, security credentials, derived leaderboard snapshots, and audit PII.
- **AC:**
  - `account_deletion_jobs` adds `scheduled_purge_at`, `cancelled_at`, `purged_at`, `storage_objects_deleted`, `derived_records_purged`, and `step_up_verified`.
  - DPDP erasure deletes: `ActivityEvidence.storage_key`, `CoachCredential.document_storage_key`, `PostMedia.storage_key`, `PostMedia.thumbnail_key`, `PostMedia.caption_vtt_key`, `Story.card_payload["media_key"]`, internal `/media/...` paths in `UserProfile.avatar_url`, and user `DataExportJob.file_storage_key`.
  - DPDP erasure deletes `UserMfaFactor`, `UserPasskey`, `AuthChallenge`, `UserDevice`, `RefreshToken`, scrubs/deletes user entries from `LeaderboardSnapshot`, and redacts PII from `AuditLog.details` (recording sanitized `"USER_ERASED"` metadata) while retaining anonymized statutory financial rows (`Invoice`, `LedgerEntry`, `Payout`, `PaymentTransaction`).

#### `US-9.8` — Security & Privacy Compliance Baseline (OWASP MASVS v2 / ASVS 5.0 & DPDP)
- **OWASP ASVS 5.0:** V2 (brute-force lockout, TOTP replay counters, WebAuthn origin/RP ID binding), V3 (JWT `jti`/`iss`/`aud`, refresh rotation, device/session revocation), V6 (HKDF-SHA256 + Fernet AEAD at rest, SHA-256 challenge/code digests), V8 & V14 (fail-closed production validators, Sentry PII scrubbing).
- **OWASP MASVS v2:** MASVS-STORAGE (encrypted secrets at rest, no raw tokens/biometrics), MASVS-AUTH (step-up verification, honest Expo Go vs EAS Dev Build biometric/passkey boundaries), MASVS-NETWORK (explicit CORS, signed media URLs, toggleable `allow_ws_query_token`), MASVS-PRIVACY (unticked DPDP consents, zero telemetry PII).
- **DPDP Act 2023:** Section 6 (1-tap unconditional consent & withdrawal parity), Section 8 (reasonable technical safeguards & storage isolation), Section 12 (complete primary, derived, and object-storage erasure).

---

### 10.2 Phase 9 Architectural Decision Records (`ADR-037`–`ADR-040`)

- **`ADR-037` (HKDF-SHA256 + Fernet AEAD Field Encryption & Deterministic Dev Fallback)**:
  - `core/encryption.py` derives a 32-byte Fernet key using `HKDF(SHA256)` from `VITAL_FIELD_ENCRYPTION_KEY` when configured, or deterministically from `VITAL_SECRET_KEY` (with a fixed domain salt `"vital-field-encryption-v1"`) in development/test so local ergonomics never require extra env setup while production isolates field encryption keys cleanly.
- **`ADR-038` (Pluggable `auth_provider` With Fail-Closed JWKS Production Guards)**:
  - `Settings.auth_provider` defaults to `"local"` for backwards compatibility and zero external auth dependency in tests/dev, while supporting `supabase | clerk | auth0 | firebase`. Production fails closed whenever `auth_provider != "local"` lacks `auth_jwks_url` or `auth_issuer`.
- **`ADR-039` (Unified Local + S3-Compatible `ObjectStorageService` Hook)**:
  - `core/storage.py` preserves zero-dependency local filesystem isolation with traversal checks while providing `list_keys(bucket, prefix)` and `register_s3_client` / optional `boto3` integration whenever `VITAL_S3_ENDPOINT_URL` is configured, ensuring DPDP deletion routines behave identically across local and S3 storage.
- **`ADR-040` (Complete DPDP Storage & Derived-Data Closure With Statutory Tax Retention)**:
  - Erasure closes all previously uncovered storage and derived gaps (`PostMedia.thumbnail_key`, `PostMedia.caption_vtt_key`, `Story.card_payload["media_key"]`, internal `/media/...` `UserProfile.avatar_url`, `DataExportJob.file_storage_key`, `LeaderboardSnapshot`, `UserMfaFactor`, `UserPasskey`, `AuthChallenge`, and `AuditLog.details` PII) while preserving anonymized tax/accounting rows (`Invoice`, `LedgerEntry`, `Payout`, `PaymentTransaction`).

---

### 10.3 Alembic Migration `c4f8a2d9e607` Specification

**Revision:** `c4f8a2d9e607_phase9_account_security_privacy.py` (`down_revision = "b7d3e9a1c405"`) — SQLite-safe `batch_alter_table`, `sa.false()` / `sa.true()` / `sa.text(...)` server defaults, `<= 250` lines total, and zero `compare_metadata` drift.

| Table | Change | Key Columns, Constraints & DPDP Behavior |
|---|---|---|
| `users` | **ALTER (`batch`)** | Add `auth_provider` (`String(24)`, `'local'`), `external_subject_id` (`String(128)`, nullable, indexed), `failed_login_attempts` (`Integer`, `0`), `locked_until` (`DateTime(timezone=True)`, nullable), `last_login_at` (`DateTime(timezone=True)`, nullable). |
| `refresh_tokens` | **ALTER (`batch`)** | Add `session_label` (`String(80)`, `'VITAL Session'`), `platform` (`String(24)`, `'api'`), `ip_prefix` (`String(48)`, nullable), `user_agent_hash` (`String(64)`, nullable), `last_used_at` (`DateTime(timezone=True)`, nullable). Deleted on erasure. |
| `user_devices` | **ALTER (`batch`)** | Add `device_fingerprint_hash` (`String(64)`, nullable), `biometric_app_lock_enabled` (`sa.false()`), `is_revoked` (`sa.false()`), `revoked_at` (`DateTime(timezone=True)`, nullable). Deleted on erasure. |
| `data_export_jobs` | **ALTER (`batch`)** | Add `export_format` (`String(24)`, `'json_csv'`), `file_storage_key` (`String(255)`, nullable), `download_expires_at` (`DateTime(timezone=True)`, nullable), `completed_at` (`DateTime(timezone=True)`, nullable), `error_message` (`Text`, nullable). Files + rows deleted on erasure. |
| `account_deletion_jobs` | **ALTER (`batch`)** | Add `scheduled_purge_at` (`DateTime(timezone=True)`, nullable), `cancelled_at` (`DateTime(timezone=True)`, nullable), `purged_at` (`DateTime(timezone=True)`, nullable), `storage_objects_deleted` (`Integer`, `0`), `derived_records_purged` (`Integer`, `0`), `step_up_verified` (`sa.false()`). |
| `user_mfa_factors` | **CREATE** | `user_id` (`FK -> users.id CASCADE`, indexed), `factor_type` (`String(24)`), `secret_encrypted` (`Text`), `backup_codes_hash_json` (`JSON`), `verified_at` (nullable), `last_used_counter` (nullable), `created_at`, `updated_at`, `uq_user_mfa_factor` (`user_id`, `factor_type`). Deleted on erasure. |
| `user_passkeys` | **CREATE** | `user_id` (`FK -> users.id CASCADE`, indexed), `credential_id` (`String(255)`, unique), `public_key_b64` (`Text`), `sign_count` (`Integer`), `aaguid` (`String(64)`, nullable), `transports_json` (`JSON`), `device_label` (`String(80)`), `last_used_at` (nullable), `created_at`. Deleted on erasure. |
| `auth_challenges` | **CREATE** | `user_id` (`FK -> users.id CASCADE`, nullable, indexed), `challenge_type` (`String(32)`), `challenge_hash` (`String(128)`, unique), `target_identifier` (`String(255)`, nullable), `payload_json` (`JSON`), `expires_at`, `consumed_at` (nullable), `created_at`. Deleted on erasure. |

---

## 11. Phase 10 Product Requirements & Architecture (`US-10.1`–`US-10.7`)

**Source:** [01-psych-research.md](file:///c:/Users/keert/Documents/vital/docs/01-psych-research.md) (§14)  
**Target Schema Revision:** Alembic `d9a3e5f1b208` (from `c4f8a2d9e607`)  
**Feature Flags:** `telemetry_ingestion_enabled` (`True`), `wellbeing_pulse_enabled` (`True`), `staged_rollout_gate_enabled` (`True`), `locale_switcher_enabled` (`True`)  
**Runtime Config (`VITAL_*`):** `launch_crash_free_halt_pct = 99.5` (`90.0 <= pct <= 100.0`), `api_p95_read_budget_ms = 300` (`>= 50`), `api_p95_write_budget_ms = 500` (`>= 50`), `telemetry_retention_days = 180` (`>= 1`)  
**Policy:** Zero dark-pattern experimentation, consent-gated keyed pseudonymous telemetry without raw `user_id` or health metrics, complete DPDP export/erasure closure, `p95 < 300ms` read / `< 500ms` write budgets, `>= 99.5%` crash-free rollout halt rule, 3-locale (`en`/`hi`/`ta`) parity, EAS & app-store compliance packs, and `<= 250` lines per `.py` module.

### 11.1 User Stories & Acceptance Criteria (`US-10.1` – `US-10.7`)

#### `US-10.1` — Consent-Gated Pseudonymous Product Telemetry (`TelemetryEvent`)
As a privacy-conscious user, product reliability telemetry only records non-health event metadata under a keyed non-reversible `pseudonymous_user_id` when analytics consent and `telemetry_ingestion_enabled` are active.
- **AC:**
  - `app/core/encryption.py` exposes deterministic `pseudonymize_user_id(user_id, *, key_material=None) -> str` via HMAC-SHA256 keyed by `field_encryption_key` (fallback `secret_key`), returning a 64-character hex digest distinct from and non-reversible to `user_id`.
  - `telemetry_events` stores `id`, indexed `pseudonymous_user_id` (`String(64)`), indexed `event_name` (`String(80)`), `app_version` (`String(32)`), `locale` (`String(16)`), `plan_tier` (`String(24)`), nullable `duration_ms` (`Integer`), `properties_json` (`JSONVariant`), and indexed `created_at` (`DateTime(timezone=True)`).
  - Analytics payloads exclude weight, waist, BMI, meal macros, medications, email, phone, and raw `user_id`, bounded by `telemetry_retention_days = 180`.

#### `US-10.2` — Opt-In 2-Question Calm Wellbeing Pulse (`WellbeingPulse`)
As a user, I can voluntarily share a calm 2-question check-in (`energy_score` and `calmness_score`) without guilt copy or mandatory daily friction.
- **AC:**
  - `wellbeing_pulses` stores `id`, indexed `pseudonymous_user_id` (`String(64)`), `energy_score` (`Integer`), `calmness_score` (`Integer`), `locale` (`String(16)`), `local_date` (`String(10)`), and indexed `created_at` (`DateTime(timezone=True)`).
  - Feature-gated via `wellbeing_pulse_enabled` (`True` default) with zero penalty or shame nudges when skipped.

#### `US-10.3` — DPDP Export & Complete Erasure Closure for Pseudonymous Analytics
As a user exercising DPDP Act 2023 portability or erasure rights, my pseudonymous `TelemetryEvent` and `WellbeingPulse` records are included in my portable export bundle and permanently purged upon account deletion.
- **AC:**
  - `platform/dpdp_analytics.py` provides `export_user_analytics_sections(db, user_id)` returning `telemetry_events` and `wellbeing_pulses` matched by `pseudonymize_user_id(user_id)`, merged into `build_secondary_export_sections`.
  - `erase_user_analytics_data(db, user_id)` deletes all `TelemetryEvent` and `WellbeingPulse` rows matching `pseudonymize_user_id(user_id)` and increments `derived_records_purged` in `delete_user_account_dpdp` without affecting other users' analytics or `release_rollouts`.

#### `US-10.4` — Staged Rollout Gate & Crash-Free / Latency Halt Rule (`ReleaseRolloutRecord`)
As a release operator, staged rollouts automatically enforce crash-free stability and latency thresholds before advancing rollout percentage.
- **AC:**
  - `release_rollouts` stores `id`, `version` (`String(32)`), `channel` (`String(24)`), `rollout_pct` (`Integer`), `crash_free_rate_pct` (`Float`), `p95_read_ms` (`Float`), `p95_write_ms` (`Float`), `status` (`String(24)`), `halt_reason` (`Text`, nullable), `updated_by` (`String(36)`, nullable), `created_at`, and `updated_at`, with `UniqueConstraint("version", "channel", name="uq_release_rollout_version_channel")`.
  - Gated by `staged_rollout_gate_enabled` (`True` default), any build with `crash_free_rate_pct < launch_crash_free_halt_pct` (`99.5%`) or breached latency budgets transitions to halted with explicit `halt_reason`.

#### `US-10.5` — API Performance Budgets & Load-Readiness Verification
As an engineering team preparing for launch, read and write endpoints stay within explicit p95 latency budgets (`< 300ms` read, `< 500ms` write) enforced by validated runtime configuration.
- **AC:**
  - `launch_defaults.py` + `Settings` configure `api_p95_read_budget_ms = 300`, `api_p95_write_budget_ms = 500`, `launch_crash_free_halt_pct = 99.5`, and `telemetry_retention_days = 180`.
  - `Settings` rejects invalid bounds (`launch_crash_free_halt_pct` outside `[90.0, 100.0]`, latency budgets `< 50`, or `telemetry_retention_days < 1`) in all environments and in production validation.

#### `US-10.6` — 3-Locale (`en` / `hi` / `ta`) Parity & WCAG 2.2 AA 200% Scaling
As a multilingual or accessibility-reliant user, English, Hindi, and Tamil deliver full functional parity, ethical tone compliance, and unbroken 200% font-scale layouts.
- **AC:**
  - `locale_switcher_enabled` (`True` default) enables runtime language switching across `en`, `hi`, and `ta` locale catalogs (`apps/mobile/src/locales/{en,hi,ta}.json`) and notification copy matrices.
  - `scripts/ci/check_tone_copy_lint.py` passes with zero guilt, FOMO, or diet-culture strings across backend and all 3 locale files; interactive controls maintain `44x44` dp touch targets, `>= 4.5:1` contrast, and 200% font-scale reflow.

#### `US-10.7` — EAS Build Profiles & App Store / Play Store Compliance Packs
As a release manager, production EAS profiles, CI quality gates, and App Store Privacy Nutrition / Google Play Data Safety disclosures align truthfully with VITAL's codebase and DPDP posture.
- **AC:**
  - EAS build profiles (`preview`, `production`) exclude dev/demo providers and wire fail-closed `VITAL_*` production configs.
  - Release readiness bundles verified CI gates (`ruff`, `lint-imports`, `pytest`, `check_security_baseline.py`, `check_tone_copy_lint.py`, `check_hygiene.py`) alongside store privacy, grievance officer, and non-diagnostic wellness declarations.

---

### 11.2 Phase 10 Architectural Decision Records (`ADR-041`–`ADR-043`)

- **`ADR-041` (Keyed HMAC-SHA256 Pseudonymization for DPDP-Closable Analytics)**:
  - `pseudonymize_user_id` computes a domain-separated HMAC-SHA256 hex digest using `field_encryption_key` (falling back to `secret_key` in dev/test). Analytics tables never persist raw `user_id` or health metrics, yet DPDP export and erasure deterministically locate and purge every row belonging to an erased user.
- **`ADR-042` (Explicit Launch Budgets & Automated Staged Rollout Halt Gate)**:
  - `launch_defaults.py` centralizes typed launch bounds (`launch_crash_free_halt_pct`, `api_p95_read_budget_ms`, `api_p95_write_budget_ms`, `telemetry_retention_days`) checked by `Settings.validate_production_safety`, paired with `ReleaseRolloutRecord` to persist channel rollout progression and deterministic halt states when crash-free `< 99.5%` or p95 latency exceeds budget.
- **`ADR-043` (Dedicated Analytics Storage & DPDP Helper Separation)**:
  - Separating `platform/models_analytics.py`, `platform/dpdp_analytics.py`, and `core/launch_defaults.py` preserves strict module boundaries (`import-linter` 3 contracts) and keeps every backend module below the 250-line maintainability ceiling.

---

### 11.3 Alembic Migration `d9a3e5f1b208` Specification

**Revision:** `d9a3e5f1b208_phase10_analytics_launch_hardening.py` (`down_revision = "c4f8a2d9e607"`) — reversible DDL with zero `compare_metadata` drift.

| Table | Change | Key Columns, Indexes, Constraints & DPDP Behavior |
|---|---|---|
| `telemetry_events` | **CREATE** | `id` (`String(36)` PK), `pseudonymous_user_id` (`String(64)`, indexed), `event_name` (`String(80)`, indexed), `app_version` (`String(32)`), `locale` (`String(16)`), `plan_tier` (`String(24)`), `duration_ms` (`Integer`, nullable), `properties_json` (`JSONVariant`), `created_at` (`DateTime(timezone=True)`, indexed). Exported & deleted on DPDP erasure via `pseudonymize_user_id(user_id)`. |
| `wellbeing_pulses` | **CREATE** | `id` (`String(36)` PK), `pseudonymous_user_id` (`String(64)`, indexed), `energy_score` (`Integer`), `calmness_score` (`Integer`), `locale` (`String(16)`), `local_date` (`String(10)`), `created_at` (`DateTime(timezone=True)`, indexed). Exported & deleted on DPDP erasure via `pseudonymize_user_id(user_id)`. |
| `release_rollouts` | **CREATE** | `id` (`String(36)` PK), `version` (`String(32)`), `channel` (`String(24)`), `rollout_pct` (`Integer`), `crash_free_rate_pct` (`Float`), `p95_read_ms` (`Float`), `p95_write_ms` (`Float`), `status` (`String(24)`), `halt_reason` (`Text`, nullable), `updated_by` (`String(36)`, nullable), `created_at` (`DateTime(timezone=True)`), `updated_at` (`DateTime(timezone=True)`), `UniqueConstraint("version", "channel", name="uq_release_rollout_version_channel")`. Operational release state; unaffected by user erasure. |
```
