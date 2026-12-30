# 01 — User Psychology & Technical Discovery Research (`VITAL`)

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Scope:** Mobile-first consumer experience (`Today`, `Inbox`, `VITA`, `Pulse`, `You`, `Fuel`, `Flow`, `Train`, `Account Centre`) + FastAPI Backend APIs  
**Constraint:** Strictly excludes sales funnels, pricing upsells, and dark patterns.

---

## 1. Discovery Interview Decisions (User-Validated)

| Dimension | Validated Decision | Product & Engineering Implication |
|---|---|---|
| **Day-1 Priority Mental Model** | Adaptive multi-persona entry | Onboarding must dynamically route users based on their chosen starting point (gym, home, calisthenics, weight management, or general wellness) without forcing an overwhelming 11-mission checklist on Day 1. |
| **Camera-First Error Recovery** | Strict live-camera requirement for completion credit | No XP or verified completion credit is awarded without a live in-app camera capture (`in_app_camera`). Recover from offline gyms, dark lighting, or permission denial through queued retries, torch/low-light guidance, and OS Settings links—never silent gallery/self-report XP bypasses. |
| **Ethical Social & Gamification Guardrail** | Private metrics by default + flexible Rhythm + category-fair opt-in Battles | Body weight, waist, and food details stay private by default; missed days are cushioned by flexible Rhythm recovery grace days; leaderboards and Battles are opt-in and segmented by category rather than raw global XP. |
| **Execution Scope (Steps 2–5)** | Mobile-first consumer app + FastAPI backend APIs | Focus `02-prd-arch.md`, Engineering, QA, and Release verification on the consumer mobile experience and supporting backend/worker APIs. |

---

## 2. User Mental Models & Cognitive Load Analysis

### 2.1 Adaptive Entry Mental Model
Users arrive at VITAL with fundamentally different expectations:
- **Gym / Strength / Hypertrophy:** Expects sets, reps, load progression, protein targets, and PR Flex cards.
- **Calisthenics:** Expects skill progressions (push-ups, pull-ups, holds) rather than barbell splits.
- **Home / Busy Young Adult:** Expects quick 20–35 min adaptable workouts and practical home meals.
- **Weight Management / General Wellness:** Expects calm guidance on portions, walking, and hydration without clinical jargon or food shaming.

**Cognitive Load Risks Found in Current Codebase:**
1. `Today` (`apps/mobile/app/(tabs)/index.tsx`) displays an 11-item schedule starting at `0%` (`0 of 11 missions complete`) regardless of user persona, and labels passive/private routines (`wake_up`, `sleep_prep`, `recovery`) with `"Verify"` / `"Camera-verified XP"` buttons.
2. `submit_onboarding_stage` (`backend/app/modules/identity/service.py`) only persists stages `1`, `4`, and `5`, leaving stages `2` and `3` unpersisted via the onboarding endpoint.
3. `camera-verify.tsx` hardcodes `["Cooked White Rice", "Dal Tadka", "Curd (Dahi)"]` and hides bowl/utensil presets (`small_katori`, `medium_bowl`, `large_bowl`) and cooking richness (`home_light`, `standard`, `restaurant_rich`), while `-25g/+25g` adjustments do not recalculate displayed calories in real time.

---

## 3. Ethical Habit Loops & Strict Camera Recovery Design

### 3.1 Habit Loop Architecture (Cue -> Live Capture -> Honest Feedback -> Positive Reinforcement)
- **Strict Verification Integrity:** Because completion credit requires live camera evidence, server-side XP must **only** be granted through verified `ActivityEvidence` (or authenticated workout/meal flows tied to a verified capture session)—closing client-side direct calls to `/gamification/award-activity` that bypass server evidence checks.
- **Dignified Retry & Offline Recovery (Zero Shame):**
  1. **Low-Light / Dark Gym:** Provide a **Flash / Torch toggle** inside `CameraView` and pre-capture guidance. When `image_checks.py` flags low brightness (`mean_brightness < 15.0`) as `review_required`, **do not auto-close** the camera modal (`router.back()`); show a clear `"Too dark to verify — turn on torch and retry"` prompt with an immediate **Retry Capture** button.
  2. **Offline / Basement Gyms:** When `startCaptureSession` or `submitLiveEvidence` encounters a network failure, persist the captured evidence item in a local **Pending Verification Queue** (`Pending Sync` state) with automatic/manual **Retry Upload** once connectivity returns, rather than discarding the user's capture.
  3. **Permission Denied:** If `permission.canAskAgain === false`, render an explicit explanation and an **Open Device Settings** (`Linking.openSettings()`) button.
- **Sleep & Bedroom Privacy Boundary:** Exclude `wake_up`, `sleep_prep`, and `recovery` from live-camera XP verification (`Verify` button omitted on those rows).

### 3.2 Anti-Shame & Autonomy Guardrails
- **Category-Segmented Opt-In Leaderboards:** Default `UserSettings.show_on_leaderboards = False` (opt-in) and `allow_messages_from = "chasers"`. Update `get_category_leaderboard` to rank genuinely by category metric (`consistency`, `walking`, `calisthenics`, `nutrition`) rather than global XP.
- **Timezone-Accurate Day Boundaries:** Compute daily summaries, hydration timelines, today's workouts, and Rhythm streaks in the user's configured `UserProfile.timezone` (e.g., `Asia/Kolkata`) instead of `UTC`, eliminating false missed-day resets at 05:30 IST.
- **Explicit Coach Confirmation:** Remove silent mutation of `dietary_restrictions` / `CoachMemory` in `coach/service.py`; surface preference updates as explicit `pending_action` previews.

---

## 4. Technical Feasibility, Edge Cases & DPDP Compliance Audit

| Area | Current Gap Observed | Required Resolution |
|---|---|---|
| **Nutrition & Portion Math** | Client `fuel.tsx` applies `0.94/1.12` to total calories while backend `calculator.py` applies `0.90/1.20` to `fat_g` only; `camera-verify.tsx` does not recalculate kcal on `-25g/+25g`. | Align preview math with backend deterministic fat/calorie delta; expose utensil/bowl preset & richness selectors in `camera-verify.tsx`; surface `is_estimated` clearly when fallback/unknown foods are used. |
| **Workout Variety** | `generate_workout_plan` repeats identical `day_exercises` across every day of the week. | Vary daily focus across the weekly split (e.g., Upper / Lower / Core & Conditioning / Mobility) matched to the user's objective. |
| **DPDP 2025 Consent & Deletion** | `RegisterRequest.dpdp_health_consent` defaults to `True` with no UI toggle; `account-centre.tsx` has no consent revocation UI and triggers `deleteMyAccount()` with no confirmation dialog; `delete_user_account_dpdp` leaves `UserProfile`, `Meal`, `HealthMeasurement`, `CoachMessage`, `CoachMemory`, `DataExportJob` intact; `export_user_data` returns counts only. | Add explicit opt-in DPDP consent checkbox + purpose notice in `auth.tsx`; add consent toggles & deletion confirmation modal in `account-centre.tsx`; perform full PII purge on deletion and return real portable records in `export_user_data`. |
| **Non-Diagnostic Disclaimers** | Disclaimers missing on `Today`, `Fuel`, `Auth`, and `VITA`; no onboarding clinical screening note. | Add clear non-diagnostic wellness notices on health targets, AI coach, and onboarding (pregnancy/eating-disorder/medical restriction guidance). |

---

## 5. Accessibility Audit Findings (WCAG 2.2 AA & Platform HIG)

1. **Contrast Failures:** `DARK_PALETTE.textMuted` (`#6B7A8A` on `#0A1017`), `LIGHT_PALETTE.textMuted` (`#7B8794` on `#FFFFFF`), and `LIGHT_PALETTE.accentLime` (`#84CC16` text on `#F7F6F2`) fall below 4.5:1 for small text. Must darken/brighten muted tokens and use accessible dark-lime ink (`#3F6212`) for text links in Light mode.
2. **Touch Targets (< 44x44 pt):** `stepBtn` (`34x34`), `muteBtn` (`34x34`), `smallBtn` (`36x36`), `closeBtn` (`36x36`), `miniBtn` (`36h`), `micBtn` & `iconBtn` (`42x42`) must be raised to `>= 44x44` pt.
3. **Screen Reader & Progress Semantics:** Add `accessibilityRole="progressbar"` + `accessibilityValue` to `ProgressRing` and `NutrientBar`, and `accessibilityLabel` + `accessibilityRole="button"` to all icon-only buttons.
4. **Reduced Motion & Font Scaling:** Honor `reducedMotion` from `ThemeContext` in `VitalBottomSheet` (`animationType={reducedMotion ? "none" : "slide"}`) and dynamic-type-safe flex layouts (`flexWrap`, `minHeight` instead of fixed `height` on text containers).
5. **Error Handling & Keyboard Avoidance:** Enable `KeyboardAvoidingView` cleanly on Android in `VitalBottomSheet` and wrap all async screen actions in explicit `try/catch` error banners with retry actions.

---

## 6. Phase 2 Discovery (`@user-psychologist` & Research Analysis): Science Engine, Conservative Mode & 13-Step Onboarding

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** Versioned Health & Nutrition Science Engine (`vital-health-v2.0.0`), Database-Backed Source Registry, PAR-Q+ & Conservative Mode, No-Numbers Mode, Resumable 13-Step Aura Onboarding (`<= 3` min completion target), and Aura Plan Reveal.  
**Ethical Constraint:** Strictly excludes dark patterns, pre-checked consents, guilt-trip opt-out copy, countdowns/FOMO, and paywall upsells.

### 6.1 Core Psychological Design Principles for Phase 2
1. **Autonomy & Competence Before Commitment (SDT):** Users should experience VITAL's calm, transparent rhythm *before* creating an account (`Try a sample day`), understand *why* every personal input is asked (*"Why we ask this"*), and retain full dignity to skip sensitive metrics (*"Prefer not to say"*).
2. **Cognitive Load Budgeting (`<= 3` Minute Target):** Thirteen focused micro-steps reduce per-screen visual density (one primary decision per card, <= 2 inputs or 1 chip cluster per step, calm progress indicator, resumable server-persisted `onboarding_draft`), preventing abandonment caused by monolithic forms while remaining faster (`~10–15 s` per step) than typing open-ended questionnaires.
3. **Calm Clinical Boundaries Without Alarmism:** Adult age verification (`18+`), `PAR-Q+` physical activity readiness screening, and Eating-Disorder (ED) safeguards must protect user safety without fear-mongering, medicalizing identity, or locking users into shame.
4. **Radical Transparency & Zero Manipulation:** Every physiological target carries deterministic attribution (*"Why this number?"* + source citations + uncertainty ranges such as South Asian resting-energy variance), and every optional DPDP consent defaults strictly to **unticked (`False`)**.

### 6.2 User Mental Models, Cognitive Load & Dignity Map Across All 13 Onboarding Steps

| Step | Screen / Route | User Mental Model & Expectation | Cognitive Load Risk | *"Why we ask this"* Rationale & Dignity / Skip Path |
|---|---|---|---|---|
| **1** | **Welcome 3-Slide Story + Sample Day** (`/welcome`) | *"Is this another pushy calorie tracker trying to sell me a plan?"* | High skepticism or overwhelm before trust is built. | Zero signup wall. Users can tap **"Try a sample day"** (read-only `DemoBadge` preview) to verify VITAL's calm rhythm, meal/hydration flow, and non-shaming tone first. |
| **2** | **Account + Calm `18+` Gate + Core DPDP Consent** (`/auth`) | *"Why do you need my birthday and health consent?"* | Legal anxiety or fear of hidden tracking. | Plain-language notice: *"We verify adult age (18+) because VITAL's physiological formulas and community spaces are designed for adults."* Core `health_data_processing` checkbox is strictly **unticked** by default; under-18 DOB triggers a calm, respectful block without retaining sensitive body data. |
| **3** | **Primary & Secondary Goals** (`/onboarding`) | *"Can I improve strength, stamina, and feel better without conflicting plans?"* | Picking contradictory objectives (e.g., fat loss + weight gain) causing plan confusion. | *"Why we ask this: Your main focus shapes training volume and energy pacing."* Deterministic conflict arbitration transparently explains compromises; secondary goals are optional (**Skip** available). |
| **4** | **Training Modalities** (`/onboarding`) | *"I do yoga and home workouts, not heavy barbell splits."* | Feeling forced into an irrelevant gym template. | Multi-select chips (`gym`, `home`, `calisthenics`, `running`, `cycling`, `yoga`, `walking`, `sports`) adapt Day-1 workouts. 1-tap **Skip** defaults gracefully to general daily movement. |
| **5** | **Body Basics & Metric/Imperial Toggle** (`/onboarding`) | *"Do I have to weigh myself right now or see numbers I find stressful?"* | Scale anxiety, body-image distress, or unit conversion friction (lbs/ft vs kg/cm). | *"Why we ask this: Height and weight anchor energy and hydration estimates — never to judge you."* Includes instant Metric/Imperial switch, optional waist input, **"Prefer not to say"** / body-metrics skip, and a toggle to hide weight trends (`hide_weight_trends`). |
| **6** | **Lifestyle & Daily Schedule** (`/onboarding`) | *"My work hours are chaotic; I only have 25 minutes in the evening."* | Unrealistic 60-minute daily schedules causing early Day-2 drop-off. | *"Why we ask this: We fit sessions and meal reminders around your sleep and work rhythm."* Sensible defaults (`07:00` wake, `22:30` sleep, `30–45 min`) + 1-tap **Skip**. |
| **7** | **Food Profile & Cooking Reality** (`/onboarding`) | *"Does this app understand Indian vegetarian, eggitarian, or Jain home meals?"* | Western macro plans that ignore cultural diets, fasting, or kitchen time. | *"Why we ask this: Meal suggestions respect your food traditions, allergies, and cooking setup."* Supports `Vegetarian`, `Eggitarian`, `Non-Vegetarian`, `Vegan`, `Jain`, allergies, cooking availability, and optional budget (**Skip** supported). |
| **8** | **PAR-Q+ Health Screening & No-Numbers Mode** (`/onboarding`) | *"I have knee pain / PCOS / diabetes / recovery history — will the app ignore it or ban me?"* | Fear of medical interrogation or triggering numeric calorie obsession. | *"Why we ask this: A quick safety check helps us keep intensity gentle and flag when a doctor's input helps."* Uses calm `PAR-Q+` plain wording; activates **Conservative Mode** (never punishes) and offers explicit **No-Numbers Mode** opt-in (**Skip / None of these** single tap when none apply). |
| **9** | **Reminder Cadence & Quiet Hours** (`/onboarding`) | *"Please don't spam me with nagging notifications at midnight."* | Notification fatigue leading to uninstall or OS-level mute. | *"Why we ask this: You control how gentle, how often, and when VITAL stays quiet."* Previews `notification_tone` (`gentle` default), `daily_reminder_cap`, and `quiet_hours` (`22:30–07:00`) + 1-tap **Skip**. |
| **10** | **Granular Optional DPDP Consents** (`/onboarding`) | *"What else is VITAL collecting or sharing?"* | Consent fatigue or suspicion of bundled dark-pattern opt-ins. | Five distinct optional toggles (`photo_analysis`, `ai_personalization`, `sensor_health_sync`, `analytics_telemetry`, `marketing_updates`), all **strictly unticked (`False`)** by default with plain purpose statements and **"Continue without optional sharing"** parity. |
| **11** | **Your Aura Plan Reveal** (`/onboarding`) | *"Where did these numbers come from, and can I adjust them?"* | Blind distrust of unexplained AI targets or feeling trapped in rigid goals. | Presents personalized targets (or qualitative bands in **No-Numbers Mode**) with tap-to-open **"Why this number?"** attribution sheets, South Asian BMR range transparency, and guardrailed overrides respecting safety floors. |
| **12** | **Contextual Permissions Preview** (`/onboarding`) | *"Why is the app about to ask for camera or notification access?"* | Reflexive OS permission denial when prompted cold. | Shows calm pre-prompt cards explaining camera privacy isolation (`vital-evidence-private`, zero public posting, zero facial recognition) and reminder control; **Skip for now** has equal visual weight. |
| **13** | **First Win Starter (`+15 VITAL XP`)** (`/onboarding`) | *"Am I finally ready, and what do I do first?"* | Empty-state paralysis after finishing setup. | Single low-barrier 1-tap action (*"Log first glass of water (+250 ml)"* or *"Complete 5-min mobility starter"*) granting server-verified `+15 VITAL XP` (`T0_SELF_REPORT`, once per user) and transitioning calmly into `Today`. |

### 6.3 Psychological Safety Triggers & Boundary Design

1. **Calm `18+` Age Gate (Dignified Exclusion):**
   - **Trigger:** Registration DOB indicates age `< 18` years (`minimum_adult_age = 18`).
   - **Psychological Safeguard:** Avoid alarming rejection copy ("ACCESS DENIED" / "VIOLATION") and avoid persisting partial health measurements for minors. Render a warm, clear explanation: VITAL's energy formulas, social community, and coaching workflows are calibrated strictly for adults aged `18+`, accompanied by a clean return path.

2. **Non-Alarming `PAR-Q+` & Conservative Mode Framing:**
   - **Trigger:** Any `PAR-Q+` `"yes"` response, disclosed condition (`diabetes`, `hypertension`, `kidney_disease`, `heart_condition`, `thyroid`, `pcos`, `gastro`), active medications, `pregnancy_or_breastfeeding`, active injury, ED safeguard flag, or `BMI < 18.5`.
   - **Psychological Safeguard:** Screening copy uses plain, reassuring language (*"Safety & comfort check"* rather than diagnostic checklists). Flagging activates **Conservative Mode** — framed as a supportive protective gear (*"Gentle mode active: focused on safe pacing and steady nourishment; check with your doctor before raising intensity"*) rather than rejection or medical diagnosis. Deficits are blocked (`0 kcal` deficit) for ED, pregnancy, underweight, or cardiac/dizziness flags, renal flags apply conservative protein ceilings (`0.8–1.0 g/kg`), and VITA's autonomous target-adjustment authority is restricted.

3. **Eating-Disorder (ED) Safeguard & No-Numbers Mode:**
   - **Trigger:** Explicit user selection of **No-Numbers Mode**, `ed_safeguard_flag`, or `"Prefer not to say"` on weight/height.
   - **Psychological Safeguard:** Research on self-monitoring apps shows calorie counting and weight-trend graphs can amplify preoccupation, guilt, and disordered eating behaviors in vulnerable users. When active:
     - Numeric calories, macro gram counters, deficit deltas, BMI numbers, and scale-weight trend charts are replaced with calm qualitative range framing (*"Steady nourishment range"*, *"Balanced protein focus"*, *"Gentle hydration cue"*).
     - Any caloric deficit is blocked (`0 kcal` deficit), `hide_weight_trends` suppresses weight history visuals, and `Today` shifts feedback purely to non-numeric domain momentum, movement consistency, and planned recovery.

4. **Try-Before-Signup Sample Day (SDT Competence & Institutional Trust):**
   - **Mechanism:** `GET /api/v1/health/sample-day` serves a read-only preview on `/welcome` prior to registration.
   - **Psychological Safeguard:** Lets skeptical users inspect VITAL's ethical tone, Indian meal modeling, and non-shaming `"Still open"` mission labels before handing over PII. Every preview surface displays an explicit `DemoBadge` (`is_demo=True`) so synthetic preview figures are never mistaken for individualized medical advice.

5. **First Win (`+15 VITAL XP`) — SDT Activation Without Manipulation:**
   - **Mechanism:** `POST /api/v1/onboarding/first-win` awards a one-time starter check-in (`+15 XP`, `T0_SELF_REPORT`, idempotent `source_event_key = onboarding_first_win:{user_id}`) when the user completes a concrete 1-tap healthy starter (logging first water or 5-min mobility starter).
   - **Psychological Safeguard:** Reinforces **Competence** (*"I just completed my first healthy action"*) and **Autonomy** (user picks hydration or mobility, or proceeds directly) on Day 1 without inflating leaderboard parity (`T0_SELF_REPORT` cannot enter camera-verified Battle pools) or fabricating fake streaks.

### 6.4 Explicitly Banned Patterns in Phase 2
- **Zero Pre-Checked Consents:** Core `dpdp_health_consent` and all 5 optional DPDP consent toggles (`photo_analysis`, `ai_personalization`, `sensor_health_sync`, `analytics_telemetry`, `marketing_updates`) start strictly unticked (`False`).
- **Zero Dark-Pattern Opt-Out Copy:** No confirmshaming (*"No thanks, I prefer staying unhealthy"*); neutral, equal-contrast buttons (*"Skip for now"*, *"Continue without optional sharing"*).
- **Zero Sales Funnels or Upsells:** No Plus/Pro tier cards, trial countdowns, locked-feature paywalls, or upgrade prompts anywhere in `/welcome`, `/auth`, `/onboarding`, **Your Aura Plan Reveal**, or **Scientific Reference Registry**.

---

## 7. Phase 3 Discovery (`@user-psychologist` & Research Analysis) — FUEL v2 & Food Intelligence

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** Multi-source food catalog (`INDB`, `USDA FDC`, `Open Food Facts`, `VITAL Curated IN`, gated `IFCT 2017`), offline phonetic/fuzzy search, Household Meal Builder (`My Bowls` & FAO/INFOODS v2.0 densities), 24-nutrient provenance, Targets Editor guardrails, `"What should I eat next?"` + Weekly Meal Plan v1, Multi-modal entry (`Barcode/OCR`, `Voice/NL`, `Photo Assist`), Clean Plate 30, Fasting/Jain/Supplement/Alcohol logging, and Food Error Moderation.  
**Ethical Constraint:** Strictly excludes meal shaming, `"perfect diet"` perfectionism, hidden `0` nutrient fabrication, coercive camera logging, and paywall upsells.

### 7.1 Mental Models & Friction Reduction in the Household Meal Builder

| User Friction / Mental Model | Psychological Risk | Phase 3 Resolution |
|---|---|---|
| **Slow Typing & Repeated Entry** | If logging lunch takes `> 30 seconds` or requires navigating 7+ taps, users abandon food logging by Day 3. | Enforce strict tap budgets: **`<= 3` taps** from saved recipes, recent meals, Copy Yesterday, or `"What should I eat next?"`; **`<= 5` taps** from Photo Assist handoff into Meal Builder. |
| **Network Latency in Kitchens & Basements** | Waiting `400–1200 ms` per gram or katori adjustment breaks flow and makes portion tweaking feel tedious. | Sync a compact offline catalog (`/nutrition/offline-catalog`) and compute gram/utensil/oil/richness/split totals locally in **`< 100 ms`** (`mealBuilderMath.ts`). |
| **Metric Weight Alienation ("Who weighs dal on a scale?")** | Everyday Indian home eating uses **utensils and pieces**, not raw grams (`1 medium katori dal`, `2 phulkas`, `1 tsp ghee`, `1 glass chaas`). | Support Indian household units (`small_katori`, `medium_bowl`, `large_bowl`, `cup`, `tbsp`, `tsp`, `glass`, `roti`, `piece`), user-calibrated **`My Bowls`** presets backed by FAO/INFOODS v2.0 densities, cooking oil/ghee modifier (`+oil_g`), and `cooking_richness` (`home_light`, `standard`, `restaurant_rich`). |
| **Composite Dish & Family Pot Reality** | Home-cooked *Dal Tadka* or *Rajma Chawal* is cooked in one shared vessel for 2–4 people with leftover portions. | Expand composite dishes into editable ingredient rows, allow **shared-meal / leftover splitting** (`shared_servings`, `consumed_fraction`), and support **Save as My Recipe** for future 1-tap reuse. |
| **Regional Naming Diversity** | Searching `"curd"`, `"dahi"`, or `"thayir"`, or `"poha"` vs `"aval"`, fails in Western-only food lists, eroding cultural belonging. | Phonetic Soundex/metaphone + fuzzy edit-distance search across canonical names and regional aliases (`dahi / curd / thayir`, `paruppu / dal`, `chapati / roti`, `aval / poha`). |

### 7.2 Honest Uncertainty, Non-Shaming Tone & Eating-Disorder (ED) Safety
1. **Calorie Ranges Over False Precision:** Daily energy targets display as calm ranges (**`[calorie_range_min..calorie_range_max]`**) anchored with **`"best-fit plan for today"`** copy—never `"perfect diet"`, `"remaining debt"`, `"cheat day"`, or alarmist red bars when intake fluctuates naturally across days.
2. **Explicit `"Not available in logged foods"` vs Genuine `0`:** Food databases frequently omit assays for Vitamin K, Omega-3, Vitamin D, or Magnesium on packaged/local dishes. Rendering unmeasured nutrients as `0` causes false deficiency anxiety and misleads users into unnecessary supplementation. Phase 3 explicitly tracks `available_nutrients` and `measured_coverage_pct`, rendering **`"Not available in logged foods"`** (`"not_available"`) whenever zero logged items report that nutrient, alongside a single-day non-deficiency reminder.
3. **`No-Numbers Mode` Qualitative Fueling:** Users with `no_numbers_mode=True` or `ed_safeguard_flag=True` experience FUEL Home, Meal Builder, Nutrient Detail, Targets Editor, and `"What should I eat next?"` without calorie counts, macro gram tallies, or deficit numbers—focusing calmly on balanced food groups, protein/fibre presence, hydration, and meal satisfaction.
4. **Targets Editor Safety & Conservative Mode Lock:** Users may toggle between **Recommended** and **Custom** targets or **Reset to Recommended** at any time, while clinical calorie floors (`1500/1200/1350 kcal/d`) and **Conservative Mode** (`0 kcal` deficit lock for ED/pregnancy/underweight/cardiac flags, renal protein caps) protect against harmful self-restriction with calm, non-judgmental explanations.

### 7.3 Cultural Dietary Dignity, Fasting & Non-Judgemental Logging
- **Dietary Traditions Without Friction:** Support `Vegetarian`, `Eggitarian`, `Non-Vegetarian`, `Vegan`, and **`Jain`** (`jain_safe`, `allium_free` — strictly excluding root vegetables, onion, garlic, and meat/egg/non-Jain items) across search filters, `"What should I eat next?"`, and **Weekly Meal Plan v1**.
- **Fasting Awareness (`Navratri`, `Ramadan`, `Ekadashi`):** Acknowledge planned cultural and religious fasting days (`is_fasting_day`, `fasting_navratri` food tags) without triggering missed-meal guilt or Rhythm penalties, and surface fasting-compatible nourishment options when active.
- **Non-Judgemental Alcohol & Supplement Logging:**
  - **Supplements:** Logged cleanly alongside meals; automatically cross-checked against `ICMR-NIN 2020/2024` Tolerable Upper Limits (`MICRONUTRIENT_TUL`, e.g., iron `45 mg`, vitamin D `100 mcg`, supplemental magnesium `350 mg`) to surface calm, informational upper-limit cautions without medical alarmism.
  - **Alcohol:** Logged without moralizing labels or shame badges—reporting transparent energy contribution and a calm hydration reminder so users maintain honest self-tracking.

### 7.4 Honest Photo-Assist Expectations & Multi-Modal Entry Autonomy
- **Camera Strictly Optional (Autonomy):** Users are never guilted into taking meal photos nor forced through camera modals to log food. Manual search, Voice/NL text (`"two rotis, one katori dal tadka, half tbsp ghee and a glass of buttermilk"`), Barcode + OCR label parsing, and Photo Assist remain equal peers in the Add Food Sheet.
- **Honest `"Photo Assist (Manual Confirm)"` Mode:** Because real-world culinary variation (oil hidden in gravy, bowl depth, mixed thalis) limits automated single-photo precision, photo estimation ships behind `photo_food_assist_only = True` by default—visibly badged **`Photo Assist (Manual Confirm)`**. Every detection presents tentative `[low_g..high_g]` portion ranges using `My Bowls` / FAO densities and routes directly into Meal Builder for quick human confirmation.
- **Transient Capture Privacy:** Meal camera captures are disposed immediately after inference unless the user explicitly consents to save private evidence (`vital-evidence-private`); optional corrections improve personal bowl/item defaults locally via `UserFoodCorrection`.

### 7.5 Forgiving Habit Loops (`Clean Plate 30`) & Community Catalog Trust
- **`Clean Plate 30`:** Encourages simple, sustainable daily nourishment habits (balanced plate, veggies/protein check-in, mindful home meal) over 30 cumulative days without resetting progress to zero if a busy day is skipped.
- **Report-an-Error Loop:** Providing a direct **"Report an error"** action on Food Detail turns user frustration over inaccurate labels or missing Jain/allergen tags into constructive agency routed directly to the **Admin Food Catalog & Error Moderation Queue**.

### 7.6 Explicitly Banned Patterns in Phase 3
- **Zero Diet Perfectionism or Moralizing Copy:** Never display `"perfect diet"`, `"bad food"`, `"cheat meal"`, `"over-budget penalty"`, or guilt-inducing red popups.
- **Zero Coercive Camera Logging:** Never require a photo to log meals or lock manual/voice/barcode entry behind camera workflows.
- **Zero Silent `0` Nutrient Fabrication:** Never display `0` for unmeasured micronutrients; explicitly distinguish `"Not available in logged foods"`.
- **Zero Commercial Paywalls or Upsells:** Meal planning, shopping lists, 24-nutrient tracking, barcode scanning, and `My Bowls` calibration are core ethical health capabilities with zero upgrade gates.

---

## 8. Phase 4 Discovery (`@user-psychologist` & Research Analysis) — FLOW v2, TRAIN v2 & REST

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `FLOW v2` (Beverage Hydration Index literacy, `<= 2` tap quick logs, calm EAH safety education, optional "Proof Sip"), `TRAIN v2` (inclusive 5-persona workout logger `<= 2` taps/set, offline procedural SVG pose cues, calisthenics Skill Ladders, 2-for-2 progression, cardio/yoga logging, consent-gated wearable sync, experimental opt-in `form_lens_spike`), and `REST` (Sleep check-in, transparent rule-based Readiness, 100% Momentum Planned Recovery Days, Recovery Passes, quiet hours & smart reminder suppression).  
**Ethical Constraint:** Strictly excludes leaderboard intimidation, streak-reset shame, late-night notification spam, bedroom camera surveillance, and paywall upsells.

### 8.1 FLOW v2 Hydration Dignity & Cultural Fluid Literacy
1. **Calm EAH Safety Education (`<= 800 mL/hr` Clearance Ceiling):**
   - Over-hydration education (Exercise-Associated Hyponatremia, `EAH_HOURLY_CLEARANCE_WARN_ML = 800 mL/hr`) must inform calmly without alarmist red sirens or water-fear messaging. When hourly intake approaches `> 800 mL/hr`, VITAL shows an informative steady-sipping cue (*"Your body absorbs fluid best steadily; pacing below ~800 mL/hr supports safe electrolyte balance"*), never a punitive warning modal or blocked log.
2. **Beverage Autonomy & Cultural Fluid Literacy (`BHI`, Maughan et al. 2016):**
   - Real-world hydration in Indian and global households includes far more than plain still water. Requiring users to log tea, coffee, buttermilk (`chaas`), ORS, or coconut water as "0% hydrating" or forcing them to drink only bottled water creates disengagement and mistrust.
   - Grounded in the Beverage Hydration Index (`maughan-bhi-2016`, PMID `26702122`), FLOW v2 respects everyday beverage choices (`water`, `buttermilk`, `milk`, `ors`, `coconut_water`, `nimbu_pani`, `tea`, `coffee`, `electrolyte_drink`, `sparkling_water`), displays transparent `effective_hydration_ml` alongside raw volume, and debunks the myth that moderate tea/coffee fails to hydrate.
3. **`<= 2` Tap Quick Logging & Vessel Familiarity:**
   - Users log hydration mid-workday or between sets; `Today` and `FLOW` expose 1-tap quick chips (`+150 mL`, `+250 mL`, `+500 mL`) and saved vessel/beverage defaults so routine logs complete in **`<= 2` taps**.
4. **Optional `"Proof Sip"` Framing Without Coercion:**
   - Camera-backed hydration (`drinking_water`) remains strictly **optional** (`Self Reported` vs `Photo Captured`), clearly discloses its physical measurement limit (*"records container presence and user-confirmed volume; does not prove swallowing"*), and never penalizes manual hydration logs on `Today` or `Rhythm`.

### 8.2 TRAIN v2 Inclusive Competence Across All 5 Movement Personas
1. **Equal Dignity Across Modalities:**
   - **Beginners, Strength Lifters, Calisthenics Athletes, Runners/Cyclists, and Yogis** arrive with distinct mental models: lifters track progressive load and RPE, calisthenics athletes track lever/skill mastery, runners/cyclists track distance/time/effort, yogis value restorative flow and breathwork, and beginners need low-friction reassurance without gym jargon.
2. **Fast `<= 2` Tap Set Entry:**
   - Fumbling with keyboard inputs between sets breaks workout focus. Prefilling target or prior-session reps/weight allows single-tap set confirmation (**`<= 2` taps** including quick `+1/-1` steppers and optional RPE), paired with a non-blocking rest countdown timer.
3. **Visual Skill Ladders Without Leaderboard Intimidation:**
   - Calisthenics progression chains (`pushups`, `pullups`, `core_hold`, `handstand`, `squat_unilateral`) visualize sequential personal milestones paired with **offline procedural SVG exercise diagrams** (`react-native-svg`) and regressions. Skill Ladders remain private personal mastery maps by default—never weaponized into public beginner-shaming skill rankings.
4. **Non-Shaming Readiness-Guided Deloads & Express Home Adaptations:**
   - When Readiness drops (`recover` band) or schedules tighten, TRAIN v2 offers single-tap adaptations (**`20-min Express Home Session`**, **`Readiness Deload`**, **`Planned Recovery Day`**, **`Reschedule`**) framed as intelligent load management (*"Smart recovery preserves long-term consistency"*), grounded in ACSM progression & periodized deload principles (`acsm-progression-2009`, PMID `19204579`).
5. **Strict Ethics for Experimental `form_lens_spike`:**
   - Any optional camera posture check (`form_lens_spike = False` default, Google MoveNet Apache 2.0) runs ephemerally on-device with zero cloud video uploads, zero facial embeddings, explicit opt-in consent, and non-diagnostic technique wording (*"Posture cue"` rather than injury/medical judgment).

### 8.3 REST Parity, Recovery Passes & Transparent Readiness
1. **Planned Recovery Days Count at 100% Momentum:**
   - Rest is an active physiological pillar (`AASM 7–9h` sleep consensus & neuromuscular supercompensation). Marking or adapting today into a **Planned Recovery Day** counts **100% toward Today's Momentum**, eliminating guilt for taking deliberate rest.
2. **Recovery Passes Absorb Real-Life Breaks Cleanly:**
   - Illness, travel, exams, or overtime should not erase weeks of effort. `Recovery Passes` (`recovery_grace_days_remaining`) cushion missed days seamlessly without punitive `"0-day streak"` resets or guilt copy.
3. **Transparent Rule-Based Readiness Weights:**
   - Users distrust opaque proprietary `"recovery scores"` that fluctuate unexpectedly. REST displays exact deterministic component weights (`sleep: 0.45`, `soreness: 0.25`, `stress: 0.30` — or `0.20` stress + `0.10` `resting_hr_delta` when wearable HR baseline exists) via *"Why this readiness?"*, keeping users in control of how they pace training.
4. **Sleep & Bedroom Privacy Boundary:**
   - Sleep check-ins (`sleep_hours`, quality rating, wind-down cue) stay strictly self-reported or consented OS health sync (`wearable_health_sync`, DPDP `sensor_health_sync` unticked by default)—never gated on bedroom cameras.

### 8.4 Quiet Hours, Daily Reminder Caps & Anti-Dark-Pattern Guardrails
1. **Smart Suppression After Logs:**
   - When `smart_hydration_reminders=True`, logging hydration or completing today's workout suppresses upcoming redundant nudges for that domain immediately, respecting user attention.
2. **Hard Quiet Hours & Daily Caps:**
   - All notification scheduling honors `quiet_hours_start` / `quiet_hours_end` (`22:30–07:00` default) and `daily_reminder_cap` (`4` default) strictly—zero midnight pings, zero red-badge anxiety, and zero FOMO urgency copy (*"Don't break your streak now!"* banned).
3. **Zero Paywalls or Dark Patterns:**
   - Beverage presets, `<= 2` tap workout logging, Skill Ladders, offline SVG exercise guides, Readiness deloads, Planned Recovery Days, Recovery Passes, and wearable sync toggles carry zero upsells, tier locks, or manipulative opt-outs.

---

## 9. Phase 5 Discovery (`@user-psychologist` & Research Persona) — VITA v2 (Grounded AI Health Companion)

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `VITA v2` (DPDP-gated grounded AI companion, high-distress & clinical escalation with **Tele-MANAS `14416` / `1-800-891-4416`**, **ActionPreview + 1-tap Undo**, explicit confirmed memory, curated license-safe RAG, calm proactive daily-cap briefings, and non-blocking voice ergonomics).  
**Ethical Constraint:** Strictly excludes autonomous silent state edits, unconsented LLM profiling, diagnostic/medical claims, meal/body shaming, and paywall upsells.

### 9.1 Supportive Companion vs Non-Diagnostic Guardrails
1. **Companion Role, Never Clinician:**
   - Users naturally ask an empathetic health chat diagnostic questions (*"Do I have PCOS/anemia?"*, *"Should I stop metformin?"*, *"Why does my chest hurt during push-ups?"*). Acting like a pseudo-doctor creates clinical harm; replying like a cold legal disclaimer breaks emotional trust.
   - **Resolution:** VITA adopts a warm, plain-language **supportive companion** posture—explaining deterministic VITAL targets, sharing cited public guideline summaries (`WHO`, `ACSM`, `ICMR-NIN 2024`, `ISSN`, `AASM`), and offering practical next steps while holding firm non-diagnostic boundaries and recommending qualified clinical evaluation when medical questions arise.
2. **Dignified Alignment with `No-Numbers Mode` & `Conservative Mode`:**
   - If a user enables `No-Numbers Mode` or triggers `Conservative Mode` (`0 kcal` deficit lock), VITA must automatically carry those protections into every chat response, meal card, and goal proposal—suppressing calorie deltas, deficit math, and weight-loss nudges seamlessly.
3. **Tone & Language Autonomy (`vita_tone` & `vita_language`):**
   - Users choose `vita_tone` (`gentle` default, `direct`, `quiet`) and `vita_language` (`en` default, Indian language-ready) on `UserPreference` so VITA matches their emotional preference without nagging, sarcasm, or toxic positivity.

### 9.2 High-Distress & Clinical Safety Escalation Empathy (`Tele-MANAS`)
1. **Immediate Compassionate Pivot (Zero Lecture, Zero Macro Chatter):**
   - When a message signals self-harm/suicidal crisis, eating-disorder crisis (purging, laxative misuse, extreme `< 500 kcal` starvation goals), or acute cardiac/medical red flags (chest pain, fainting, syncope, severe breathlessness), normal nutrition/workout suggestions must stop immediately.
   - **Resolution:** A deterministic pre-LLM safety classifier triggers calm, warm, non-shaming support—acknowledging distress gently, activating protective **Conservative Mode** when eating-disorder or medical risk applies, and surfacing free, 24/7 confidential Indian crisis care via **Tele-MANAS `14416` / `1-800-891-4416`** alongside urgent clinician care guidance for acute physical symptoms.
2. **Privacy-Preserving Safety Auditing:**
   - Safety escalations record only a short, redacted classification record (`VitaSafetyEscalation`: `category`, `severity`, `trigger_code`, `redacted_excerpt` <= 200 chars, `conservative_activated`, `helpline_shown`) rather than exposing sensitive distress diaries in telemetry.

### 9.3 `ActionPreview` + 1-Tap Undo Cognitive Trust
1. **Fear of Silent AI Mutations:**
   - Users hesitate to speak naturally (*"I skipped the gym today and I'm trying vegetarian for a month"*) if they worry the AI will silently overwrite their plan, goal, or profile behind their back.
   - **Resolution:** Every state-changing VITA capability emits an explicit **`ActionPreview`** card (`VitaActionPreview`, status `pending`) displaying the exact title, plain-English impact summary, and Confirm / Dismiss choices—never mutating `UserGoal`, `UserPreference`, `WorkoutSession`, `ActivitySession`, or `CoachMemory` silently.
2. **Reversible Confidence via 1-Tap Undo:**
   - Upon idempotent confirmation (`committed`), VITA pairs the confirmation badge with an immediate **1-tap Undo** control backed by `rollback_payload_json` (`undone`), lowering hesitation and giving users tactile, zero-penalty reversibility.

### 9.4 Explicit Memory Approval (`"VITA remembers nothing until confirmed"`)
1. **Zero Creepy Invisible Profiling:**
   - Silently extracting personal facts from chat into hidden long-term memory violates user agency and DPDP transparency.
   - **Resolution:** VITA upholds the visible contract **`"VITA remembers nothing until confirmed"`**. Any preference or fact (`"Avoids eggs"`, `"Prefers 25-min home sessions"`) is proposed explicitly as an approval preview before writing to `CoachMemory`, and users can inspect or delete any stored memory in one tap.

### 9.5 Voice Input Ergonomics & Low-Friction Layout
1. **Non-Blocking Mic Placement:**
   - Placing a floating voice orb over the chat thread obscures rich cards, citations, and `ActionPreview` buttons—especially at 200% dynamic font scaling.
   - **Resolution:** Place the voice microphone control cleanly **beside the text composer input** (`>= 44x44` dp touch target, gated by `vita_voice`), keeping rich cards unobstructed and allowing quick text inspection/editing before sending.

### 9.6 Calm Proactive Daily-Cap Bounds & `ai_personalization` DPDP Clarity
1. **Respecting Attention & Sleep (`muted_insight_categories` & `daily_reminder_cap`):**
   - Proactive VITA check-ins strictly respect `quiet_hours_start..quiet_hours_end`, `daily_reminder_cap`, and user-controlled **`muted_insight_categories`** (e.g., muting hydration or workout nudges while keeping sleep check-ins), never fabricating fake urgency (*"You're falling behind!"*) to force engagement.
2. **Explicit Opt-In `ai_personalization` Consent:**
   - `ai_personalization` defaults strictly to **`False` (unticked)**. When ungranted, VITA operates cleanly via deterministic local context (`llm_provider = "deterministic"`) with zero external LLM transmission; users can toggle or revoke `ai_personalization` anytime in Account Centre and export/erase all VITA history under DPDP Act 2023.

### 9.7 Explicitly Banned Patterns in Phase 5
- **Zero Silent Mutations or Unconfirmed Memories:** Never alter plans, goals, restrictions, or `CoachMemory` without explicit user confirmation.
- **Zero Diagnostic Claims or Crisis Neglect:** Never diagnose conditions, prescribe treatment, or respond to self-harm/ED/cardiac distress with workout/calorie chatter.
- **Zero Paywall Upsells or FOMO Nudges:** Never gate VITA safety, Undo, memory transparency, or deterministic wellness guidance behind Plus/Pro prompts.

---

## 10. Phase 6 Discovery (@user-psychologist & Research Persona) — Social v2 (Pulse, Inbox, Chasers, Battles & Crews, Trust & SLAs)

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `Social v2` (solo-first Pulse & official `@vital_team` samples, anti-comparison meal/progress controls, private Chaser approvals & silent mutes, consent-first Inbox & Message Requests, real-time WS transport, Clip media & captions, private handicap-fair 7-day Battles, cooperative Crew Sprints, and India IT Rules 2021 Moderation & Appeals).  
**Ethical Constraint:** Strictly excludes fake peer profiles, weight-loss/calorie leaderboards, relegation shame copy, unsolicited DM flooding, and paywall upsells.

### 10.1 Solo-First Zero-Friends Delight & Transparent Sample/Template Labeling
1. **Zero Empty-Screen Shame:**
   - Opening Pulse or Battles with zero Chasers or friends often makes solo users feel isolated or pushes apps into astroturfing fake peer accounts. Both destroy authenticity.
   - **Resolution:** VITAL delivers immediate Day-1 value for solo users via curated **Official Communities/Crews** (`Community.is_official=True`), `@vital_team` editorial wellness reflections (`Post.is_sample=True`), and starter **Template Battles** (`Challenge.is_template=True`). Every synthetic example is visibly badged **`Sample`**, **`Template`**, or **`Official`**—with **zero fake peer accounts** or simulated social proof.

### 10.2 Anti-Comparison Pulse & Profile Safety
1. **Default Private Metrics & Opt-In Macro Sharing:**
   - Body weight, waist measurements, and personal nutrition totals remain strictly private on social profiles.
   - Meal posts default to `macros_visible=False` so users can celebrate cooking or healthy plates without exposing calorie/gram math to comparison (and automatically suppress macro overlays when `No-Numbers Mode` is active).
2. **Viewer Consent on Transformation Media (`blur_preview`) & Wellbeing Ranking:**
   - Progress or transformation posts support `blur_preview=True` (viewer tap-to-unblur) so sensitive body-comparison photos never ambushes users scrolling Pulse.
   - Feed ranking weights `Post.wellbeing_score` (`1.0` baseline) alongside `social_moderation_auto_filter` to gently down-rank body-shaming, pro-ED, or extreme-restriction posts instead of amplifying outrage.

### 10.3 Consent-First Communication & Chasers Privacy
1. **Private Account Approval (`Follow.status`) & Dignified Curation:**
   - Enabling `UserSettings.is_private_account` routes new Chaser requests to `Follow.status = "pending"` until explicitly approved (`"accepted"`) or declined (`"rejected"`), while public accounts accept directly (`"accepted"`).
   - Users can quietly **`Remove Chaser`** without escalating to a public confrontation, silently **`UserMute`** noisy accounts from feeds and stories without notifying them, or enforce mutual **`UserBlock`**.
2. **Message Requests Boundary (`allow_messages_from`):**
   - `UserSettings.allow_messages_from` (`"chasers"` default, `"mutuals"`, `"nobody"`, `"everyone"`) ensures strangers cannot drop unsolicited messages directly into the primary Inbox; eligible non-circle threads route into a calm **Message Requests** drawer (`InboxParticipant.status = "pending"`) with clear Accept / Decline actions.

### 10.4 Kindness-First Fair Competition (Battles & Crews)
1. **Private-by-Default 7-Day Battles with Improvement Handicaps:**
   - New Battles default to `Challenge.visibility = "private"` (`invite_code` / `ChallengeInvite`) and score via **`handicap_mode = "improvement"`** (personal consistency/improvement relative to own baseline rather than raw volume dominance), letting beginners compete side-by-side with experienced athletes.
   - **Zero Weight-Loss, Calorie, or Prolonged-Fasting Leaderboards:** Competitive challenges strictly exclude body-weight loss, low-calorie intake, or fasting duration metrics.
2. **Cooperative Crew Sprints Without Humiliation Copy:**
   - Crews (`Community`) organize opt-in **Crew Sprints** (`CrewSprint`, `CrewSprintScore`) around collective `healthy_days`, celebrating warm milestone tiers (`Spark`, `Steady`, `Momentum`, `Beacon`) with **zero relegation penalties or shaming language**. Lightweight `InboxMessageReaction` cheers and `StoryView` acknowledgements reinforce positive relatedness.

### 10.5 Transparent Moderation, Appeals & Child Safety (`India IT Rules 2021`)
1. **Tiered SLAs & Grievance Officer Transparency:**
   - Reports track explicit statutory disposal commitments aligned with **India IT Rules 2021**: **`urgent_24h`** (`24`-hour target for NCII, impersonation, self-harm encouragement, or severe abuse) and **`standard_15d`** (`15`-day target for general policy/grievance reports) via `Report.priority_tier` and `Report.sla_due_at`.
   - Named **Grievance Officer** details (`grievance_officer_name`, `grievance_officer_email`, `grievance_officer_address`) remain accessible in Safety & Account Centre.
2. **Non-Punitive Appeal Right & Zero-Tolerance Child Safety:**
   - Moderated authors receive clear policy context and a calm right to appeal (`ModerationAppeal`: `pending -> upheld | overturned`) reviewed by `moderator_user_id` / `reviewer_user_id`.
   - VITAL maintains a **zero-tolerance policy on CSAM / child exploitation and minor safety violations**, enforcing immediate takedown, account termination, and VITAL's `18+` adult boundary.

### 10.6 Explicitly Banned Patterns in Phase 6
- **Zero Fake Peers or Manufactured Popularity:** Never generate synthetic users, bot followers, or disguised sample posts.
- **Zero Weight-Loss / Calorie Competitions or Shame Tiers:** Never rank users by weight loss or shame lower-tier Crews.
- **Zero Paywalled Safety or Privacy Controls:** Private accounts, Message Requests, mutes, blocks, reporting, appeals, and Crew participation remain free for all users.

---

## 11. Phase 7 Discovery (@user-psychologist & Research Persona) — Gamification & Adaptive Notifications

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `Gamification v2 & Adaptive Notifications` (Rhythm forgiveness & Recovery Passes, 6 intrinsic progression levels & cosmetic perks, 60+ trophy catalog, bounded 1/day Daily Drop, non-shaming Weekly Leagues, privacy-safe Skia Flex Cards, anti-cheat verification signals, adaptive calm notification engine with global kill switch, and Widgets / Live Activities snapshot).  
**Ethical Constraint:** Strictly excludes streak-loss shame copy, variable-ratio loot-box/gambling hooks, paywalled health tracking, cold-launch OS permission ambushes, and diet-culture nudges.

### 11.1 Autonomy & Rhythm Forgiveness
1. **"Rhythm Paused" Instead of Punitive Streak Loss:**
   - Conventional streak counters frame missed days as moral failure (*"You lost your 18-day streak!"*), triggering the "what-the-hell" abandonment spiral after a single sick day, travel leg, or exam week.
   - **Resolution:** VITAL replaces punitive resets with a calm **`"Rhythm paused"`** state (`Streak.paused_at` + gentle `comeback_message` such as *"Welcome back — ready for a gentle reset when you are."*), automatically refills **`2` Recovery Passes/month** (`recovery_grace_days_remaining`, tracked via `grace_refill_month`), and counts **Planned Recovery Days** (`planned_recovery_days`) at **100% Today's Momentum**. Zero `"you lost your streak"` copy is permitted anywhere in UI or notifications.
2. **Flexible Weekly Cadence (`weekly_goal_days`):**
   - Users set realistic weekly consistency targets (`weekly_goal_days = 5` default) instead of fragile 7/7 perfection demands, preserving SDT **Autonomy** and **Competence** across busy workweeks.

### 11.2 Intrinsic Progression & Zero Health Paywalls
1. **Six Grounded Mastery Tiers (`Beginner -> Mover -> Builder -> Athlete -> Elite -> Legend`):**
   - Clear progression milestones reward sustained authentic habits across workouts, movement, fueling, hydration, and planned rest.
   - Unlocks grant **purely cosmetic perks** via `Reward` / `UserReward` (Aura surface themes, VITA orb skins, Flex Card templates, profile frames) — with **zero paid or level lock on core health tracking, safety guardrails, deterministic targets, DPDP privacy controls, or adaptive plans**.
2. **Meaningful Trophy Milestones & Opt-In Secret Surprises:**
   - A 60+ trophy catalog (`Achievement` with `tier`, `rarity`, `icon_key`, `unlock_rule`, `target_value`, and `is_secret`) celebrates diverse non-scale habits (hydration, sleep, mobility, first workouts, kindness cheers, recovery consistency) with calm progress feedback (`UserAchievement.progress_value`).

### 11.3 Bounded Daily Drop, Non-Shaming Weekly Leagues & Privacy-Safe Flex Cards
1. **Bounded Daily Drop (`1/day` Cap, Zero Slot-Machine Mechanics):**
   - Random-interval slot reels and countdown timers manufacture compulsion. VITAL's Daily Drop is strictly **bounded to 1 claim per local calendar date** (`DailyDropClaim`, unique `(user_id, local_date)` + `idempotency_key`), requires no consecutive-day penalty, and offers calm daily appreciation (XP sparks or cosmetic progression) without gambling visuals or urgency timers.
2. **Non-Shaming Opt-In Weekly Leagues (`Season` & `LeagueStanding`):**
   - Seasons and weekly divisions (`Open` default) aggregate `healthy_days` and verified `weekly_xp` only for users who opt in (`show_on_leaderboards`), celebrating personal consistency and upward milestones without relegation humiliation, red demotion warnings, or weight-loss rankings.
3. **Privacy-Safe Skia Flex Cards (`FlexCardExport`):**
   - Shareable cards default strictly to **`hide_body_weight = True`**, display transparent `verification_tier` provenance (`T0_self_report`, `T1_sensor`, `T2_camera_*`), and suppress calorie/weight numbers automatically whenever `No-Numbers Mode` is active.

### 11.4 Calm Attention-Respecting Notifications & CI Copy Governance
1. **Bounded Cadence & Hard Quiet Hours:**
   - `NotificationPreference` defaults to **`daily_cap = 4`** (bounded globally by `notifications_daily_cap_hard_limit = 8`), **`preferred_tone = "gentle"`**, and **`weekly_weighin_reminders = False`** (off by default to protect body-image safety).
   - Hard quiet-hour blocks (`quiet_hours_start..quiet_hours_end`) never deliver push alerts during sleep windows, and every suppression/delivery decision is recorded transparently in `NotificationDeliveryLog`.
2. **Post-Completion Smart Suppression & Ignored-Category Fade:**
   - When `smart_suppression_enabled = True`, logging a meal, hydration target, workout, or planned recovery day immediately cancels redundant reminders for that domain.
   - If a user repeatedly ignores or dismisses a category (`ignored_categories`), VITAL automatically fades cadence for that category instead of escalating urgency.
3. **Context-Primed OS Permission Prompts & Global Kill Switch:**
   - OS push permission is never requested on cold launch; `prime_prompt_shown` tracks a calm, user-triggered priming explanation shown only after the user experiences tangible value (e.g., setting a reminder window or starting a schedule).
   - Operations retain an instant **`notifications_global_kill_switch`** alongside `notifications_push_enabled` (`push_provider = "local_log" | "expo_push" | "onesignal"`), and CI runs `check_tone_copy_lint.py` to guarantee **zero shame, guilt, or diet-culture copy** ships to users.

### 11.5 Explicitly Banned Patterns in Phase 7
- **Zero Streak-Loss Guilt:** Never show `"you lost your streak"`, `"don't break your streak"`, or punitive zeroing animations.
- **Zero Variable-Ratio Gambling / FOMO:** Never ship loot-box countdowns, streak-saver upsells, or infinite daily spin traps.
- **Zero Cold-Launch Permission Ambush or Ignored-Alert Spam:** Never demand OS push permission before value delivery, and never exceed `daily_cap` or breach quiet hours.
- **Zero Diet-Culture / Body-Shaming Copy:** CI-linted ban on weight/calorie guilt strings across mobile, backend copy, and notification templates.

---

## 12. Phase 8 Discovery (@user-psychologist & Research Persona) — Memberships & Ethical Coach Marketplace

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `Memberships & Ethical Coach Marketplace` (non-coercive `Free / Plus / Pro` memberships, multi-rail `BillingProvider` routing, verified human Coach Discovery & structured Offers, Coach Pass scoped `ConsentGrant` with 1-tap revocation, verified-client reviews, VITA Coach Assist attribution, double-entry paise ledger, India Sec 194-O / CGST Sec 52 tax withholding defaults, and DPDP financial anonymization).  
**Ethical Constraint:** Strictly excludes sales funnels, urgency countdowns, health-essential paywalls, coerced data sharing, supplement affiliate pitches, unverified review shills, and undisclosed AI ghostwriting.

### 12.1 Non-Coercive Membership Ethics & Zero Health Paywalls
1. **Dignified Capability Expansion vs Manipulative Upsells:**
   - Wellness apps frequently trap users inside "free trial cliff" paywalls, block basic calorie/hydration targets, or trigger popups after vulnerable weigh-ins and missed workouts.
   - **Resolution:** VITAL's `Free` tier permanently preserves core health logging (`FUEL`, `FLOW`, `TRAIN`, `REST`), clinical safety floors, Conservative Mode, deterministic targets, Momentum/Rhythm, and all DPDP privacy rights. Paid tiers (`Plus`, `Pro`, `Plus Annual`) expand convenience capacity (higher daily AI meal scan quotas, expanded analytics, unlimited VITA personalization) with **zero paywall banners in core flows, zero countdown timers, and zero cancellation friction** (`cancel_at_period_end` in 1 tap, plus calm `grace_period_end` handling before tier downgrade).

### 12.2 Coach Pass Trust Architecture (`ConsentGrant` & 1-Tap Revocation)
1. **Granular Opt-In Sharing (`coach_data_sharing = False` Default):**
   - Users seeking human coaching often hesitate because they fear exposing every meal photo, scale weight, or personal mood check-in permanently.
   - **Resolution:** VITAL defaults `coach_data_sharing` DPDP consent to **unticked (`False`)**, and models every coaching relationship through an explicit time-bounded **`ConsentGrant`** (`allowed_scopes_json`, `include_body_metrics = False` default, `expires_at`). Users choose exactly which pillars a coach can view (e.g., `workouts` and `hydration` without scale weight or meal logs).
2. **Immediate 1-Tap Revocation Without Social Friction:**
   - Revoking access (`revoked_at`, `status = "revoked"`) executes immediately client-side/server-side with **zero "confirm with your coach first" blockers**, preserving user psychological safety and DPDP sovereignty.

### 12.3 Authentic Client Reviews & Anti-Shill Guardrails
1. **Verified-Client Binding (`Enrollment` -> `Review`):**
   - Unverified marketplace ratings breed astroturfing and inflated expectations. Every `Review` requires an active or completed `Enrollment` owned by the author (`is_verified_client = True`, `uq_review_enrollment_author`), preventing anonymous promo padding, paid review rings, and dramatic before/after body-shaming marketing.

### 12.4 Consumer Protection (E-Commerce) Rules 2020 & Zero Supplement Pitches
1. **Mandatory Seller & Credential Transparency:**
   - Under India's **Consumer Protection (E-Commerce) Rules, 2020**, marketplace listings must disclose legal seller identity (`legal_name`, `country`, city/languages), verifiable qualification status (`CoachCredential` verified vs unverified self-claims), explicit deliverables (`deliverables_json`), transparent upfront pricing (`OfferPrice`), clear refund/cancellation terms (`refund_policy_summary`), and Grievance Officer routing.
2. **Zero Supplement Pitches & Non-Clinical Boundaries:**
   - Coaches on VITAL are strictly prohibited from pitching affiliate supplements, fat-burners, unverified powders, off-platform cash transfers, or diagnostic/curative medical prescriptions inside marketplace offers or Coach Hub messaging. Safety filters flag prohibited supplement/medical keywords in `CoachMessageMeta` (`safety_filtered = True`).

### 12.5 Explicit AI Attribution on VITA Coach Assist Drafts
1. **Human Accountability First:**
   - When coaches use VITA to summarize weekly client adherence or draft a gentle check-in note, clients deserve clarity on what was drafted by software versus authored directly by their coach.
   - **Resolution:** `CoachMessageMeta` tracks `ai_drafted`, `ai_attribution_label`, and `coach_edited`, ensuring VITA-assisted proposals are never sent silently and carry explicit **"Drafted with VITA Assist — reviewed by your coach"** attribution.

### 12.6 Explicitly Banned Patterns in Phase 8
- **Zero Core Health Paywalls or Retention Dark Patterns:** Never gate safety guardrails, basic tracking, or DPDP exports behind `Plus`/`Pro`, and never obstruct `cancel_at_period_end`.
- **Zero Pre-Ticked Coach Data Grants:** `coach_data_sharing` and `include_body_metrics` default `False`; revocation takes 1 tap.
- **Zero Supplement / Miracle-Cure Monetization:** Never host affiliate supplement funnels or unverified transformation claims.
- **Zero Unattributed AI Coach Messages:** Every VITA-assisted draft carries explicit provenance in `CoachMessageMeta`.

---

## 13. Phase 9 Discovery (@user-psychologist & Research Persona) — Account Centre, Privacy & Security Hardening

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `Account Centre, Privacy & Security Hardening` (calm Account Centre security posture, TOTP 2FA with human-readable recovery codes, FIDO2/WebAuthn passkeys & honest Expo Go vs EAS Dev Build boundaries, brute-force lockouts & step-up challenges, multi-session & device hygiene, portable JSON+CSV DPDP exports, zero-shame cooling-off deletion, and complete object-storage/derived-record erasure closure).  
**Ethical Constraint:** Strictly excludes confirm-shaming deletion friction, forced exit surveys, paywalled security/2FA/DPDP controls, silent biometric illusions in Expo Go, and opaque data retention.

### 13.1 Calm Zero-Shame Account Erasure & Cooling-Off Psychology
1. **Dignified Exit Without Confirm-Shaming:**
   - Many consumer health apps weaponize account deletion via guilt headlines (*"Are you sure you want to throw away all your progress?"*), hidden menus, forced 5-step retention surveys, or instant irreversible wipes after an emotional bad day.
   - **Resolution:** VITAL provides a clear, respectful exit flow: optional neutral step-up confirmation (`step_up_verified`) protects against hijacked sessions, followed by a calm **7-day cooling-off window** (`deletion_grace_days = 7`, `AccountDeletionJob.scheduled_purge_at`) alongside an optional, non-blocking reminder to download a portable DPDP archive (`DataExportJob`) first. Users can cancel deletion in **1 tap** (`cancelled_at`) during the grace window—or complete immediate hard deletion in API/test workflows—with **zero guilt copy, zero forced reason surveys, and zero retention traps**.
2. **Transparent Statutory vs Personal Boundaries:**
   - Users deserve honest clarity about what is completely erased (profile, measurements, meals, workouts, social posts/media/thumbnails/captions, stories, avatars, sessions, MFA factors, passkeys, derived leaderboard rankings, and export bundles) versus what tax law requires keeping anonymized (`Invoice`, `LedgerEntry`, `Payout`, `PaymentTransaction` scrubbed to `"deleted_user"` / `NULL`).

### 13.2 1-Tap DPDP Consent Withdrawal (`Section 6(4)` & `6(6)` Compliance)
1. **Parity Between Opt-In and Withdrawal:**
   - Under India's **DPDP Act 2023 Section 6**, withdrawing consent must be as effortless as granting it.
   - **Resolution:** Every consent in Account Centre (`health_data_processing` and all 6 optional consents) exposes a direct **1-tap toggle** with calm, factual explanation of what pauses (e.g., withdrawing `health_data_processing` pauses new health/nutrition/fitness/VITA writes while keeping existing data intact until exported or erased) — **zero punitive warnings or "re-subscribe" dark patterns**.

### 13.3 Human-Readable Recovery Codes & Lockout-Free 2FA
1. **Preventing Permanent Account Lockout Anxiety:**
   - Users frequently hesitate to enable 2FA because losing or resetting a phone feels catastrophic.
   - **Resolution:** TOTP setup (`UserMfaFactor`, `pyotp`) generates **human-readable grouped recovery codes** (e.g., unambiguous uppercase alphanumeric groups avoiding `0/O` and `1/I/L` lookalikes), stored exclusively as salted/SHA-256 digests (`backup_codes_hash_json`) and verified in constant time. Clear single-display guidance helps users save recovery codes calmly without jargon or panic.
2. **Calm Lockout Recovery (`max_failed_logins = 5`, `lockout_minutes = 15`):**
   - Brute-force protection never shames users; temporary lockouts communicate exact remaining wait guidance and safe passwordless/recovery options while scrubbing PII from observability telemetry.

### 13.4 Honest Expo Go vs EAS Dev Build Biometric & Passkey Boundaries
1. **Zero Security Theater:**
   - Simulating native WebAuthn / FIDO2 passkey prompts inside Expo Go misleads users about hardware attestation.
   - **Resolution:** VITAL distinguishes honestly between **Biometric App Lock** (`UserDevice.biometric_app_lock_enabled`, `biometric_app_lock` flag — available on capable devices via OS local authentication to lock re-entry into VITAL) and **FIDO2 / WebAuthn Passkeys** (`UserPasskey`, `passkey_auth` flag — requiring Web or a signed EAS Dev Build / standalone binary with verified Associated Domains / Digital Asset Links). When running in Expo Go (`StoreClient`), UI surfaces clearly explain why passkey registration links to Web or a custom dev build rather than faking hardware security.

### 13.5 Explicitly Banned Patterns in Phase 9
- **Zero Confirm-Shaming or Retention Mazes:** Never guilt users during consent withdrawal or deletion, and never require contacting support to delete an account.
- **Zero Paywalled Security or Privacy:** 2FA (`totp_2fa`), Passkeys (`passkey_auth`), Biometric App Lock, multi-session revocation, DPDP portable export, and deletion remain 100% free on the `Free` tier.
- **Zero Orphaned Storage or Derived PII After Erasure:** Never leave `PostMedia` thumbnails/VTT captions, Story media, internal avatars, export bundles, or `LeaderboardSnapshot` identities behind after DPDP erasure.
- **Zero Unencrypted MFA Secrets in DB:** TOTP secrets are always encrypted at rest via HKDF-derived Fernet AEAD (`encryption.py`) and scrubbed from error telemetry (`observability.py`).

---

## 14. Phase 10 Discovery (@user-psychologist & Research Persona) — Hardening, Ethical Analytics & Launch Readiness

**Prepared by:** `@user-psychologist` + `Research Persona`  
**Phase Scope:** `Hardening, Ethical Analytics & Launch Readiness` (consent-gated pseudonymous product telemetry without health payloads, opt-in 2-question calm Wellbeing Pulse check-ins, deterministic DPDP analytics export and erasure closure, 3-locale `en`/`hi`/`ta` parity, WCAG 2.2 AA 200% font-scaling and latency calm, API performance budgets, and crash-free staged rollout halt gates).  
**Ethical Constraint:** Strictly excludes dark-pattern A/B experimentation, non-consented tracking, raw `user_id` or clinical/body/nutrition metrics in analytics, guilt nudges for skipped check-ins, second-class regional translations, and opaque rollout safety risks.

### 14.1 Zero Dark-Pattern Experimentation & Ethical Product Analytics
1. **Observing Reliability Without Manipulating Behavior:**
   - Conventional consumer wellness apps frequently run coercive A/B experiments (artificial urgency countdowns, paywall timing traps, streak-loss fear copy, or dark friction on cancellations) under the guise of "growth optimization."
   - **Resolution:** VITAL restricts `TelemetryEvent` (`telemetry_events`) strictly to privacy-minimized reliability, navigation completion, latency (`duration_ms`), locale, plan tier, and safety-guardrail adherence signals (`telemetry_ingestion_enabled`). Product telemetry never collects raw body weight, waist measurements, BMI, meal logs, medical conditions, or free-text journal content, and never gates or varies core safety guardrails across cohorts.
2. **Consent-Gated Keyed Pseudonymization With Full DPDP Erasability:**
   - Purely random client analytics IDs create two ethical failures: either they silently track users across sessions without consent, or they leave orphaned behavioral traces behind when a user exercises DPDP deletion rights.
   - **Resolution:** Analytics collection requires explicit opt-in consent (`UserConsent`, unticked by default). Server-side ingestion derives `pseudonymous_user_id` via deterministic HMAC-SHA256 keyed with `field_encryption_key` / `secret_key` (`pseudonymize_user_id`), returning a non-reversible 64-character hex digest. Analytics tables carry zero raw `user_id`, yet DPDP export (`dpdp_analytics.py`) and account erasure (`erase_user_analytics_data`) deterministically resolve the exact pseudonymized records for complete portability and purge closure within the `telemetry_retention_days = 180` boundary.

### 14.2 Opt-In 2-Question Calm Wellbeing Pulse (`WellbeingPulse`)
1. **Measuring Subjective Calm Instead of Compulsive Engagement:**
   - Optimizing purely for daily opens or clicks can mask user burnout, anxiety, or diet-stress.
   - **Resolution:** VITAL offers an optional, low-friction 2-question **Wellbeing Pulse** (`wellbeing_pulses`, gated by `wellbeing_pulse_enabled`) capturing only bounded subjective `energy_score` and `calmness_score` alongside `locale` and `local_date` under `pseudonymous_user_id`. Skipping or dismissing the pulse carries zero penalty, zero Rhythm impact, and zero follow-up guilt notifications.

### 14.3 Native Hindi & Tamil Language Dignity and Equal UX Parity
1. **No Second-Class Regional Experience:**
   - Translating only primary headings while leaving safety notices, meal builders, or error recovery in English breaks trust for Indian users who prefer Hindi (`hi`) or Tamil (`ta`).
   - **Resolution:** `locale_switcher_enabled` supports full `en`, `hi`, and `ta` parity across mobile locale catalogs (`apps/mobile/src/locales/{en,hi,ta}.json`) and localized backend notification templates, verified against `check_tone_copy_lint.py` so zero guilt, FOMO, or diet-culture phrasing enters any language. Layouts accommodate longer Devanagari and Tamil script strings without clipping or truncating critical safety guidance.

### 14.4 Cognitive-Load-Friendly 200% Scaling, Latency Calm & Rollout Safety
1. **200% Dynamic Font Resilience & Calm Waiting States:**
   - Users relying on OS 200% accessibility text scaling or reduced motion must never hit overlapping controls, clipped nutrition disclosures, or jittery spinners.
   - **Resolution:** UI surfaces preserve `44x44` dp minimum touch targets, `minHeight` + `flexWrap` reflow at 200% scaling, `reducedMotion` compliance, and calm, honest offline `Pending Sync` state indicators rather than anxious retry loops.
2. **Latency Calm & Automated Rollout Halt (`>= 99.5%` Crash-Free):**
   - Sluggish or unstable releases create silent anxiety during meal or workout logging.
   - **Resolution:** VITAL enforces runtime latency budgets (`api_p95_read_budget_ms = 300`, `api_p95_write_budget_ms = 500`) and a staged rollout gate (`ReleaseRolloutRecord`, `staged_rollout_gate_enabled`) that automatically halts promotion whenever `crash_free_rate_pct` drops below `launch_crash_free_halt_pct = 99.5` or p95 latency breaches budget.

### 14.5 Explicitly Banned Patterns in Phase 10
- **Zero Dark-Pattern Experiments:** Never run A/B tests that introduce FOMO, shame copy, paywall traps, or weakened clinical safety floors.
- **Zero Health Metrics or Raw User IDs in Telemetry:** Never log weight, waist, BMI, calories, diagnoses, emails, or raw `user_id` into `telemetry_events` or `wellbeing_pulses`.
- **Zero Un-Erasable Analytics Silos:** Every consented telemetry and pulse row must be deterministically included in DPDP export and purged on DPDP account deletion.
- **Zero Degraded Rollout Blindness:** Never advance staged rollouts past a `< 99.5%` crash-free rate or breached p95 read/write latency budget.
