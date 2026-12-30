# VITAL — Accessibility, Localization & Visual QA Audit Runbook (WCAG 2.2 AA)

**Scope:** Mobile (`apps/mobile`, Aura Design System) + Admin Console (`apps/admin`) across `en`, `hi` (Devanagari), and `ta` (Tamil)  
**Physical Screen-Reader Status:** **`PENDING HARDWARE/EXTERNAL EXECUTION`** (Automated WCAG contrast, tone-copy, 3-locale parity, touch-target/progressbar, and 200% `fontScale` Jest tests pass in CI; physical iPhone VoiceOver and physical Android TalkBack walkthroughs require live hardware execution).

---

## 1. Automated CI Accessibility & Localization Gates (Executed in Repo)

| Check / Gate | Command | What It Verifies | Status |
|---|---|---|---|
| **WCAG 2.2 AA Contrast** | `python scripts/ci/check_contrast.py` | Text contrast `>= 4.5:1` and UI/component contrast `>= 3.0:1` across `DARK_PALETTE` (`#0A1017`), `LIGHT_PALETTE` (`#F7F6F2`), buttons, `Switch`, soft pills, and Admin CSS variables. | Automated CI Gate |
| **3-Locale Parity & Script Completeness** | `python scripts/ci/check_i18n_parity.py` | Strict JSON duplicate-key check, 100% recursive key parity (`553` leaves across `en`/`hi`/`ta`), `{{placeholder}}` parity, non-empty strings, Devanagari (`\u0900-\u097F`) & Tamil (`\u0B80-\u0BFF`) script coverage, and zero English sentence leaks. | Automated CI Gate |
| **Zero-Guilt / Zero-FOMO Tone Lint** | `python scripts/ci/check_tone_copy_lint.py` | Blocks streak-shame, guilt, FOMO, and diet-culture strings across backend modules, mobile copy helpers, `en`/`hi`/`ta` locales, and all localized notification templates. | Automated CI Gate |
| **Raw Enum Copy Lint** | `python scripts/ci/check_enum_copy_lint.py` | Prevents raw `snake_case` internal enum values from leaking into user-facing mobile copy. | Automated CI Gate |
| **200% `fontScale` & Touch Target Jest Suite** | `cd apps/mobile && npm test` | Verifies `minWidth >= 44`, `minHeight >= 44`, `VitalNavBar` label `maxFontSizeMultiplier=1.35`, `56x56` `VitaOrb`, `WellbeingPulseCard`, `AccountLanguageSelector` runtime `ta`/`hi` switching, `reducedMotion` in `ThemeContext` / `VitalBottomSheet`, and `accessibilityRole="progressbar"`. | Automated Jest Gate |

---

## 2. Physical Device Walkthrough Protocol (`PENDING HARDWARE/EXTERNAL EXECUTION`)

Execute this checklist on **physical iOS (VoiceOver)** and **physical Android (TalkBack)** EAS Development Builds before promoting `preview` -> `production`:

### A. Screen-Reader Focus & Semantics Order
1. **Welcome & Auth (`/welcome`, `/auth`):**
   - Enable VoiceOver (iOS) / TalkBack (Android).
   - Swipe sequentially through `WelcomeStory` slides, pagination dots (`44x44` hit target), **Try a sample day**, **Get started (18+)**, and the unticked **DPDP Health-Data Consent** toggle.
   - Verify announced role (`checkbox` / `switch` + state `checked/unchecked`) and that the `Non-Diagnostic & Specialized-Condition Notice` reads cleanly before submission.
2. **Onboarding Steps 3–13 (`/onboarding`):**
   - Confirm `Step X of Y` counter, progress bar (`accessibilityRole="progressbar"`), **Prefer not to say / Skip**, **Why this number?** sheet, and **Claim Your First Win** announce clear labels without focus traps.
3. **Core Pillars (`Today`, `FUEL`, `FLOW`, `TRAIN`, `REST`, `VITA`):**
   - Verify `ProgressRing` and `NutrientBar` announce numeric progress values (`accessibilityValue`).
   - On `/rest`, verify `WellbeingPulseCard` announces `"Energy today (1 = Low, 5 = High)"` and `"Calmness today (1 = Tense, 5 = Calm)"` radio groups (`1..5`), and feedback banner uses polite announcements without guilt copy.
   - Verify `VitalNavBar` announces `Today`, `Inbox`, `Open VITA AI Coach` (with double-tap & long-press hint), `Pulse`, and `You` in the selected locale (`en`, `hi`, `ta`).
4. **Privacy Ledger & Security Centre (`/privacy-ledger`, `/security-centre`):**
   - Verify all 7 DPDP consent toggles announce current state (`Active` / `Withdrawn` / `Unticked`), and cooling-off deletion step-up fields announce clear error states on invalid input.

### B. 200% Font Scaling, Reduced Motion & Dark/Light Modes
1. Set OS **Display Size / Larger Accessibility Sizes** to `200%` (iOS Larger Text / Android Font Size Max).
2. Switch theme (`dark` `#0A1017` and `light` `#F7F6F2`) and switch language (`English` -> `हिन्दी` -> `தமிழ்`) via `/account-centre` (`AccountLanguageSelector`).
3. Inspect `TodayHeader`, `YouProfileHeader`, `VitalNavBar`, `FuelHeroCard`, `WellbeingPulseCard`, `ConsentLedgerCards`, and `/coaches` cards for:
   - Zero clipped buttons or overlapping badges (`flexWrap: "wrap"` / `minHeight`).
   - Minimum `44x44` dp touch targets on all chips, switches, and icon buttons.
4. Enable OS **Reduce Motion** (`AccessibilityInfo.isReduceMotionEnabled`) and VITAL **Reduced Motion** toggle; confirm `VitalBottomSheet`, `VitaOrb`, and `VitalNavBar` skip spring bounce animations cleanly.

---

## 3. Sign-Off Record

| Check | Executor | Device / OS | Date | Verdict |
|---|---|---|---|---|
| Automated Contrast / i18n / Tone / Jest 200% Scale | CI Runner (`check_contrast.py`, `check_i18n_parity.py`, `check_tone_copy_lint.py`, Jest) | Headless CI | Verified in repo | Automated Checks Configured |
| Physical iOS VoiceOver + 200% Dynamic Type Walkthrough | *Pending QA Engineer* | *Physical iPhone (EAS Dev Build)* | *Pending* | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
| Physical Android TalkBack + 200% Font Scale Walkthrough | *Pending QA Engineer* | *Physical Android (EAS Dev Build)* | *Pending* | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
