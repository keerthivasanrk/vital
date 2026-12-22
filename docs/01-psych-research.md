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
