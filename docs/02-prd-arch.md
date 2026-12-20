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
