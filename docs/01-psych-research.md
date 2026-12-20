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
