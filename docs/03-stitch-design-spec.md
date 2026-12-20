# 03 — VITAL Google Stitch Design Specification & Screen Prompt Pack

> **Scope:** Production-grade Google Stitch design specification and copy-paste screen prompt pack for **VITAL**, strictly grounded in existing repository tokens, components, and route implementations (`apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/components/ui/VitalNavBar.tsx`, `apps/mobile/src/components/ui/ProgressRing.tsx`, `apps/mobile/src/components/ui/NutrientBar.tsx`, `apps/mobile/src/context/ThemeContext.tsx`, `apps/mobile/app/`, and `apps/admin/src/app/`).

---

## 1. Shared Design System Lock (for Stitch Project Setup)

Use this section verbatim when initializing the Google Stitch project Design System / Theme Lock before generating individual screens.

### 1.1 Brand Positioning & Tone Guardrails
- **Brand Positioning:** `"VITAL — Own Your Progress"`
- **Modality Inclusivity:** Designed equally for gym lifting, home workouts, calisthenics, running, cycling, yoga, daily nutrition, hydration, and planned recovery.
- **Anti-Manipulation Rules (Mandatory):**
  - Zero sales funnels, zero paywall popups, zero upsell banners, and zero urgency countdowns on core tracking or coaching flows.
  - Zero manipulative streak punishment: missed workouts offer dignified adaptation (`Switch to 20-Min Express Home Session`, `Take a Planned Recovery Day`, `Reschedule to Tomorrow`), and planned recovery days count at 100% momentum.
  - Non-diagnostic clinical clarity: wellness guidance is explicitly framed for adults (18+) with source attribution (`WHO`, `ACSM`, `ICMR-NIN 2024`, `ISSN`) and no medical diagnosis claims.

### 1.2 Color Tokens (`apps/mobile/src/theme/tokens.ts`)

#### Mobile Dark Mode (`DARK_PALETTE` — Default)
| Token | Hex / Value | Usage |
|---|---|---|
| `background` | `#0A1017` | Primary screen canvas |
| `surface` | `#111923` | Standard cards, bottom nav bar, sheets |
| `surfaceElevated` | `#18232E` | Hero cards, icon buttons, pills, bar tracks |
| `surfaceMuted` | `#131D28` | Completed mission rows, recessed blocks |
| `textPrimary` | `#F5F7FA` | Headlines, primary labels, active figures |
| `textSecondary` | `#9AA8B5` | Supporting copy, inactive tabs, subtitles |
| `textMuted` | `#8E9DAB` | Footnotes, non-diagnostic notices, timestamps |
| `accentLime` | `#B8F36B` | Primary CTA, Momentum/Fuel rings, active tab |
| `accentLimeInk` | `#0A1017` | Ink on `accentLime` buttons/pills |
| `accentLimeText` | `#B8F36B` | High-contrast lime text links/metrics |
| `accentLimeSoft` | `rgba(184, 243, 107, 0.14)` | Active nav pill, lime badge tint |
| `accentCyan` | `#7DCBFF` | Flow hydration, Carbs bar, leaderboards |
| `accentCyanSoft` | `rgba(125, 203, 255, 0.14)` | Water selection pills, cyan badge tint |
| `accentAI` | `#A99AFF` | VITA AI Coach orb, central nav CTA, Fat/Vitamins |
| `accentAISoft` | `rgba(169, 154, 255, 0.16)` | VITA identity orb, AI chip tint |
| `success` | `#4ADE80` | Completed state, Dietary Fibre bar |
| `warning` | `#FBBF24` | Offline sync banner, `review_required`, disclaimers |
| `error` | `#F87171` | Destructive actions, validation errors |
| `borderSubtle` | `rgba(245, 247, 250, 0.08)` | Card/bar hairline borders |
| `divider` | `rgba(245, 247, 250, 0.06)` | List separators |

#### Mobile Light Mode (`LIGHT_PALETTE`)
| Token | Hex / Value | Usage |
|---|---|---|
| `background` | `#F7F6F2` | Warm off-white primary canvas |
| `surface` | `#FFFFFF` | Card surfaces, nav bar, sheets |
| `surfaceElevated` | `#EEF1EC` | Hero cards, icon buttons, pills, bar tracks |
| `surfaceMuted` | `#F1F3EF` | Completed mission rows |
| `textPrimary` | `#131921` | Headlines, primary labels |
| `textSecondary` | `#52606D` | Supporting copy, inactive tabs |
| `textMuted` | `#52606D` | Footnotes, timestamps |
| `accentLime` | `#84CC16` | Primary CTA, progress ring |
| `accentLimeInk` | `#0A1017` | Ink on `accentLime` buttons |
| `accentLimeText` | `#3F6212` | AA-accessible lime text on light surfaces |
| `accentLimeSoft` | `rgba(132, 204, 22, 0.14)` | Active nav pill, lime badge tint |
| `accentCyan` | `#0284C7` | Flow hydration, Carbs bar |
| `accentCyanSoft` | `rgba(2, 132, 199, 0.12)` | Cyan chip/badge tint |
| `accentAI` | `#6D5AE6` | VITA AI Coach accents |
| `accentAISoft` | `rgba(109, 90, 230, 0.12)` | VITA badge/orb tint |
| `success` | `#16A34A` | Completed state |
| `warning` | `#D97706` | Warnings, offline queue |
| `error` | `#DC2626` | Errors, account deletion |
| `borderSubtle` | `rgba(19, 25, 33, 0.08)` | Hairline borders |
| `divider` | `rgba(19, 25, 33, 0.06)` | List separators |

#### Admin Operations Web Tokens (`apps/admin/src/app/globals.css`)
- `--bg`: `#0b1118` | `--surface`: `#121b26` | `--border`: `#223042`
- `--text`: `#e6edf5` | `--muted`: `#8fa3b8`
- `--accent`: `#22c55e` (btn-primary ink `#052e16`) | `--warning`: `#f59e0b` | `--danger`: `#ef4444`

### 1.3 Typography, Spacing & Radii (`apps/mobile/src/theme/tokens.ts`)
- **Type Scale (`TYPE`):**
  - `hero`: `32px / 38px`, weight `700`, letterSpacing `-0.6`
  - `h1`: `28px / 34px`, weight `700`, letterSpacing `-0.4`
  - `h2`: `22px / 28px`, weight `700`, letterSpacing `-0.2`
  - `h3`: `18px / 24px`, weight `600`
  - `body`: `16px / 22px`, weight `400`
  - `bodyStrong`: `16px / 22px`, weight `600`
  - `secondary`: `14px / 20px`, weight `400`
  - `caption`: `12px / 16px`, weight `500`
- **Spacing Scale (`SPACING`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `xxl: 24`, `xxxl: 32`
- **Border Radii (`RADII`):** `sm: 10`, `md: 14`, `lg: 20`, `xl: 26`, `pill: 999`

### 1.4 Accessibility Guardrails (WCAG 2.2 AA)
- **Touch Targets:** Every interactive button, chip, icon button, and row action MUST be at least `44x44` dp (`minWidth: 44`, `minHeight: 44`).
- **Progress Semantics:** All ring and bar indicators (`ProgressRing`, `NutrientBar`) expose `accessibilityRole="progressbar"` with explicit `min: 0`, `max: 100`, `now` values and numeric text labels (never color-only state).
- **Reduced Motion:** Respect `reducedMotion` from `ThemeContext` (synced to OS `AccessibilityInfo` + manual Account Centre override) — suppress spring/pulse transitions when enabled.
- **Contrast:** Keep lime text on light surfaces at `#3F6212` (`accentLimeText`) and dark primary buttons with `#0A1017` (`accentLimeInk`) on `#B8F36B`.

### 1.5 Mobile Navigation Shell (`apps/mobile/src/components/ui/VitalNavBar.tsx`)
5-slot bottom bar on `surface` (`#111923` dark / `#FFFFFF` light) with `borderSubtle` hairline top border:
1. **`Today`** (`index` — `Home` icon, `minWidth: 56`, `minHeight: 48`; active pill `accentLimeSoft` + `accentLime` label/icon)
2. **`Inbox`** (`inbox` — `MessageCircle` icon)
3. **`VITA`** (center elevated `56x56` circular floating button, `marginTop: -22`, `borderRadius: 28`, fill `#A99AFF` (`accentAI`), `Sparkles` icon in `#0A1017`, opens `/vita`)
4. **`Pulse`** (`pulse` — `Flame` icon)
5. **`You`** (`you` — `User` icon)

---

## 2. Copy-Paste Stitch Screen Prompts (Ready to Generate via Stitch MCP)

### Screen 1: Today Dashboard (`apps/mobile/app/(tabs)/index.tsx`)
```text
Design a mobile health & fitness home screen for "VITAL — Own Your Progress" (390x844 iPhone viewport, dark mode default #0A1017 background, #111923 cards, #18232E elevated surfaces, #F5F7FA primary text, #9AA8B5 secondary text, #8E9DAB muted text; also provide a light mode variant #F7F6F2 / #FFFFFF / #EEF1EC / #131921). Keep typography clean and editorial: Hero 32/38, H1 28/34, H2 22/28, H3 18/24, Body 16/22, Secondary 14/20, Caption 12/16, spacing multiples of 4/8/12/16/20/24, radii 10/14/20/26/999. Zero sales funnels, zero upsell banners, zero streak-loss threats.

Top to bottom layout:
1. Header: 46x46 circular initial avatar (#B8F36B border on soft lime tint), greeting "Good morning, Aarav." with subtitle "Ready to make today count?", and two 44x44 circular action buttons on the right (Bell with #B8F36B unread dot, Settings gear for Account Centre).
2. Compact Rank & XP Strip: two pill badges (#18232E) showing "Rank 3 · Consistent" (Trophy #B8F36B) and "420 VITAL XP · 6d Rhythm" (Flame #7DCBFF).
3. Conditional Offline Sync Retry Banner (elevated #18232E card with 1px #FBBF24 border): CloudOff icon, title "Pending Offline Verification (1)", copy "Live camera evidence captured offline is stored securely on-device and ready to upload.", and compact #B8F36B "Retry Sync" button.
4. TODAY'S MOMENTUM Hero Card (#18232E, radius 20): left 108px circular ProgressRing (#B8F36B stroke, "67%" / "Momentum", accessibilityRole="progressbar"), right uppercase micro-label "TODAY'S MOMENTUM", 44x44 info button (opens "How Today's Momentum Works" explanation sheet), headline "4 of 6 missions complete" (or "Planned Recovery Day" at 100%), and subtext "2 activities remaining today."
5. FUEL · Your Daily Nutrition Card (#111923): header with Utensils icon (#B8F36B) and chevron, large calorie readout "1,480 / 2,200 kcal" + "720 kcal estimated remaining" beside compact "Scan Food" CTA (#B8F36B fill, #0A1017 ink, Camera icon), followed by 3 progress bars (Protein #B8F36B, Carbohydrates #7DCBFF, Fat #A99AFF) showing consumed/target and remaining grams.
6. FLOW · Stay Hydrated Card (#111923): Droplets icon (#7DCBFF), "1.50 L / 2.50 L" + "1000 ml remaining today", and secondary "Log Water" button with #7DCBFF Camera icon.
7. TRAIN · Personal Engine Quick Launch Card (#111923): Dumbbell icon (#A99AFF), "Upper Body & Core · 6 exercises (planned)", right chevron.
8. Today's Missions List ("Daily rhythm & verified XP"): rows (#111923 or #131D28 when completed) with left time column (07:00, 08:30, 13:00, 18:00, 22:00), clearly distinguishing self-paced non-camera tasks (`wake_up`, `sleep_prep`, `recovery` labeled "PENDING · Self-paced rhythm" with only a 44x44 "Adapt" button) from camera-verified XP missions (`workout`, `meal`, `hydration` labeled "PENDING · +50 XP · Live Camera" with both 44x44 "Adapt" and #B8F36B "Verify" buttons; completed items show #4ADE80 check icon). Also show the "Adapt Scheduled Activity" bottom sheet state with 3 options: "Switch to 20-Min Express Home Session", "Take a Planned Recovery Day", and "Reschedule to Tomorrow".
9. Horizontal "Health Challenges" ("See all") & "Your Chasers Are Making Moves" cards with 44x44 "Cheer" buttons.
10. Non-diagnostic wellness footer card (#111923, #8E9DAB caption): "Non-diagnostic wellness guidance for adults (18+). VITAL does not provide medical advice, diagnosis, or treatment; consult a healthcare professional for clinical conditions or dietary restrictions."
11. Persistent 5-slot bottom VitalNavBar: Today (active #B8F36B pill), Inbox, elevated central 56x56 circular VITA button in #A99AFF with Sparkles icon, Pulse, You.
```

### Screen 2: Camera Verify & Food Estimation (`apps/mobile/app/camera-verify.tsx`)
```text
Design a full-screen mobile live camera verification & meal portion estimation flow for VITAL (390x844, dark mode #0A1017, #111923 footer/cards, #18232E elevated chips, #B8F36B primary CTA, #7DCBFF water/utensil highlight, #A99AFF cooking richness highlight, #FBBF24 warning state, all interactive controls >= 44x44 dp).

Include four cohesive states/views of this screen:
1. Active Live Camera Viewfinder State: full-bleed live camera preview (meal on plate or gym setup), top-right floating 44x44 circular controls for Torch toggle (Zap/ZapOff, #B8F36B when active, rgba(10,16,23,0.72) when off) and Flip Camera (RefreshCw). Bottom-center pill overlay: "Low light? Toggle Torch for sharper detection." Docked #111923 bottom sheet footer containing:
   - "BOWL / UTENSIL PRESET" pill selector (44px min height): "Small Katori", "Medium Bowl" (selected #7DCBFF tint/border), "Large Bowl".
   - "COOKING RICHNESS" pill selector (44px min height): "Home Light", "Standard" (selected #A99AFF tint/border), "Restaurant Rich".
   - ShieldCheck status line: "Live in-app camera capture only. Evidence stays private by default."
   - Full-width primary #B8F36B CTA: "Capture Live Photo" with Camera icon.
2. Dignified Permission Recovery State: centered layout on #0A1017 with Camera icon (#B8F36B), headline "Camera Access Required", calm explanation "VITAL activates the camera only when you verify an activity—never in the background." (plus permanent-denial variant copy), and primary button "Allow Camera Access" or "Open Device Settings".
3. Review Required Retry State (must NOT auto-close): centered layout with AlertTriangle icon (#FBBF24), title "Clearer Capture Needed (42%)", reason copy "Low lighting or unclear framing detected. Try enabling Torch in low light or framing the activity clearly.", primary "Retry Capture" button, and ghost "Cancel" button.
4. Food Portion Estimation & Live Macro Editor State (post-capture): header "Confirm & Edit Detected Foods", bold summary line in #B8F36B "Total: 640 kcal · 26.5 g protein (standard)", and vertical cards (#111923) for detected items (e.g., "Cooked White Rice", "Dal Tadka", "Curd (Dahi)") showing "Est. 180 g (range 150–210 g) · ~234 kcal · 4.8 g P" alongside 44x44 `-` (-25g) and `+` (+25g) stepper buttons that update kcal and protein totals live, anchored by a bottom "Confirm & Save Meal" primary button. (Also note hydration capture variant with 200/300/500/750 ml quick-select pills and container-presence disclaimer.)
```

### Screen 3: Fuel & Flow (`apps/mobile/app/fuel.tsx` & `apps/mobile/app/flow.tsx`)
```text
Design two complementary VITAL mobile screens — FUEL (Adaptive Nutrition) and FLOW (Hydration) — using the VITAL token lock (#0A1017 canvas, #111923 cards, #18232E elevated surfaces, #B8F36B Fuel accent, #7DCBFF Flow accent, #A99AFF Vitamins/AI accent, #4ADE80 Fibre/Success, >= 44x44 touch targets, accessibilityRole="progressbar" on all rings and bars).

Part A — FUEL Screen (`apps/mobile/app/fuel.tsx`):
1. Hero Surface (#18232E): 104px ProgressRing (#B8F36B) showing "1480" / "/ 2200 kcal", eyebrow "FUEL · ADAPTIVE NUTRITION", "48 g protein remaining today", compact #B8F36B "Scan Your Food" button, and a 44x44 SlidersHorizontal button that opens "Customise Daily Fuel Targets" bottom sheet ("Deterministic safety floors prevent unsafe deficits").
2. 4-pill Sub-Navigation Bar (44px min height): "Overview", "Vitamins & Minerals", "Editor & Search", "History".
3. Overview Tab: "Macronutrients" card with 4 NutrientBars (Protein #B8F36B with "Deterministic target · ISSN / goal-adjusted", Carbohydrates #7DCBFF, Fat #A99AFF, Dietary Fibre #4ADE80), "Meal Breakdown" card (Breakfast, Lunch, Snack, Dinner kcal totals), and "Suggested Meals for Remaining Targets" card.
4. Editor & Search Tab (Bowl / Meal Builder): search input ("Search (e.g. dahi, rice, chicken, paneer)...") + compact "Find" button, search result rows with "+ Add" buttons, and "Live Meal Editor" showing dynamic totals "(610 kcal · 34 g P · 18.2 g F)", meal slot chips (`breakfast`, `lunch`, `snack`, `dinner` in #7DCBFF), cooking richness chips (`home light`, `standard`, `restaurant rich` in #A99AFF affecting oil/fat at 0.90x / 1.00x / 1.20x), ingredient rows with 44x44 `-` (-25g), `+` (+25g), and Trash2 remove buttons, plus "Confirm & Save Meal".
5. Vitamins & Minerals Tab: single-day disclaimer ("Single-day food logs show estimated intake vs reference guidelines and do not diagnose deficiencies.") + NutrientBars with source and confidence tags (e.g., `ICMR-NIN 2024 · high confidence`).

Part B — FLOW Screen (`apps/mobile/app/flow.tsx`):
1. Hero Surface (#18232E): 112px ProgressRing (#7DCBFF) showing "1.50 L" / "/ 2.50 L", eyebrow "FLOW · HYDRATION", "1000 ml remaining", personalization basis subtitle, and "Log Water (Live Camera)" CTA.
2. Climate Adjustment Card: "Warm / Humid Climate" toggle switch (#7DCBFF active track) with subtitle "Adjusts fluid estimate (+350 ml) for heat & sweat."
3. Hydration Timeline Card: chronological rows with Droplets icon (#7DCBFF), volume ("300 ml"), timestamp, and verification pill ("Photo Captured" in `rgba(125,203,255,0.14)`).
4. Measurement Disclaimer Card: ShieldAlert icon (#FBBF24) + "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing."
```

### Screen 4: VITA AI Companion (`apps/mobile/app/vita.tsx` + Reference Drawer)
```text
Design the VITAL AI Coach modal screen ("VITA · PERSONAL HEALTH INTELLIGENCE") for mobile (390x844, #0A1017 canvas, #111923 assistant bubbles/cards, #18232E elevated action previews & prompt pills, #A99AFF primary AI accent with #0A1017 ink on AI bubbles/buttons).

Top to bottom layout:
1. AI Identity & Listening Banner (#18232E card): 44x44 circular orb (`rgba(169,154,255,0.16)` fill, #A99AFF border, Sparkles icon), label "VITA · PERSONAL HEALTH INTELLIGENCE", subtitle "Grounded in your real targets. Sensitive actions always ask confirmation." (or "Listening mode active — speak or type your request below."), and a 44x44 Voice Listening toggle button (Mic / MicOff, turns #A99AFF when active).
2. Horizontal Quick Prompt Chips (#18232E, pill radius): "What should I eat next?", "Generate a calisthenics workout", "I have no gym today", "How much protein remains?", "Create a 7-day challenge", "Review my progress", "I don't want eggs".
3. Conversational Thread:
   - User bubbles right-aligned in #A99AFF with #0A1017 text.
   - Assistant bubbles left-aligned in #111923 with #F5F7FA text.
   - Inside assistant response when state mutation or preference change is proposed: elevated #18232E "ACTION PREVIEW" box / confirmation bottom sheet showing title (e.g., "Update Dietary Preference: Exclude Eggs"), summary of exact target/plan changes, and explicit "Confirm & Apply" button (#A99AFF fill, #0A1017 ink, Check icon) + cancel/dismiss option so preferences or schedules never mutate silently.
   - Include a secondary "Scientific Reference Registry" drawer/sheet trigger citing "WHO, ACSM, ICMR-NIN 2024, ISSN" with source cards (`source (publication_year)` + `mapped_rule`).
4. "APPROVED VITA MEMORY" Card (#111923): bullet list of user-approved preferences (e.g., "• Exclude eggs from meal suggestions") with individual Trash2 delete buttons for instant user revocation.
5. Sticky Bottom Composer (#111923, top hairline border): text input ("Ask VITA anything..." or "Listening... or type here") and 44x44 circular Send button (#A99AFF).
```

### Screen 5: Pulse, Battles, You & Account Centre (`pulse.tsx`, `battles.tsx`, `you.tsx`, `account-centre.tsx`)
```text
Design a cohesive 3-screen mobile cluster for VITAL's ethical social community, athlete identity, and DPDP privacy/data controls (#0A1017 dark / #F7F6F2 light, #B8F36B primary, #7DCBFF cyan, #A99AFF AI/trophies, #F87171 destructive controls, zero dark patterns, all buttons >= 44x44).

1. PULSE & BATTLES (`pulse.tsx` & `battles.tsx`):
   - Top bar with bold "PULSE" H1 and three 44x44 icon buttons: Search (Discover athletes), Trophy (#B8F36B, opens Battles & Leaderboards), Plus (#B8F36B fill, Create post).
   - 3 underline tabs: "For You", "Following", "Clips".
   - Horizontal Stories strip with "Add Story" dashed/accent ring and circular athlete avatars.
   - Feed stream featuring "VITAL FLEX" AchievementCards, 15s training Clips with mute/unmute toggle, Cheer reaction, Comments sheet, and Report flag.
   - Battles & Category-Fair Leaderboards view: "7-Day Friend Battles" private-by-default creation card ("New battle title..." + "Create" + "Join"), "Category Leaderboards" (opt-in only, filterable by `consistency`, `walking`, `calisthenics`, `nutrition` pills in #7DCBFF), "VITAL Trophies", and "Communities".

2. YOU PROFILE (`you.tsx`):
   - Top bar with `@username` and Settings icon button opening Account Centre.
   - Clean athlete header: circular initial avatar, Posts / Chasers / Chasing counts, bio, optional city, "Edit Profile" and "Share Profile" buttons.
   - Elevated Fitness Identity Card: "LEVEL 3 — CONSISTENT" + "420 VITAL XP" and explicit privacy reassurance: "Body measurements & nutrition logs remain private by default."
   - 4 tabs: "Posts", "Achievements", "Workouts" (Personal Records), "Progress" (keeps detailed BMI/BMR/TDEE private).

3. ACCOUNT CENTRE (`account-centre.tsx`):
   - Sectioned SettingsRows inside #111923 cards:
     - APPEARANCE & ACCESSIBILITY: Theme segmented chips (`SYSTEM`, `DARK`, `LIGHT`, 44x44 min) + `Reduced Motion` switch.
     - PRIVACY: `Private Account` switch, `Show on Leaderboards` ("Opt in/out of category rankings", default off/opt-in).
     - SECURITY: `Two-Factor Authentication`, `Change Password`, `Logout All Other Devices`.
     - HEALTH DATA & EVIDENCE: `Health Connect / Apple Health` ("On-Demand"), `Notifications & Quiet Hours` ("22:30 – 07:00"), `Scientific Reference Registry` ("WHO, ACSM, ICMR-NIN 2024, ISSN").
     - MEMBERSHIP: `Current Plan` (informational only — no pushy upgrade banner).
     - DATA & PRIVACY (DPDP): `Health Data Processing (DPDP)` consent switch, `Export My Data` ("Portable JSON export of profile, meals, workouts, XP") revealing an inline elevated "DPDP DATA EXPORT SUMMARY · JOB <id>" card showing athlete name, country, and counts for Measurements, Meals, Workouts, and XP Transactions; `Sign Out`; and red `Delete Account & Evidence` row opening an explicit confirmation bottom sheet ("Delete Account & Evidence? — DPDP Act permanent erasure request") with "Permanently Delete Account" (#F87171 danger button) and "Cancel" secondary button.
```

### Screen 6: Admin Operations Console (`apps/admin/src/app/page.tsx`)
```text
Design a desktop web operations dashboard (1440x900) for "VITAL Admin Operations" matching `apps/admin/src/app/globals.css`: dark slate canvas `--bg` #0b1118, card surfaces `--surface` #121b26, 1px borders `--border` #223042, primary text `--text` #e6edf5, muted text `--muted` #8fa3b8, primary action `--accent` #22c55e (dark ink #052e16), warning `--warning` #f59e0b, danger `--danger` #ef4444, Inter sans-serif, max-width 1200px centered container, 12px card radius, 8px button radius.

Layout:
1. Header bar: left title "VITAL Admin Operations" with subtitle "Verification Review · Content Moderation · AI Monitoring · Subscriptions"; right side inline Admin Bearer JWT password input (260px width) and primary green "Load Dashboard" button.
2. 4-column KPI Telemetry Grid (`repeat(auto-fit, minmax(220px, 1fr))`, gap 16px):
   - "Users (Active / Total)" — large bold metric e.g. `1,240 / 1,580`
   - "Meals & Workouts" — `4,890 / 2,130`
   - "Review Queue / Reports" — `7 / 2`
   - "Paid Subs & Est. MRR" — `184 · ₹24,600`
3. 3-column Operations Workspace Grid:
   - Card 1: "Camera Evidence Review Queue" — list of flagged captures (`activity_type` e.g. `eating_lunch`, `Confidence: 0.44`, `ID: ev_9482a...`) with side-by-side "Accept" (#22c55e) and "Reject" (#ef4444) buttons.
   - Card 2: "Content Moderation Reports" — list of open reports (`post (open)`, reason text) with a "Hide Reported Post" (#ef4444) action button.
   - Card 3: "AI Verification Telemetry" — structured metrics list: Total Submissions, Accepted, Review Required, and Average AI Confidence.
```

---

## 3. Antigravity + Stitch Execution Checklist

Follow these steps once `STITCH_API_KEY` is configured in the Antigravity Stitch plugin setup UI (`customization://stitch`):

1. **Verify Stitch MCP Connection**
   - Open `customization://stitch`, confirm `STITCH_API_KEY` is saved, and verify the Stitch MCP server tools respond in Antigravity.
2. **Create & Lock the VITAL Stitch Project**
   - Create a Stitch project named `VITAL — Own Your Progress`.
   - Paste **Section 1 (Shared Design System Lock)** into the Stitch project's custom instructions / theme system so `#0A1017`, `#111923`, `#18232E`, `#B8F36B`, `#7DCBFF`, `#A99AFF`, light mode tokens, spacing (`4/8/12/16/20/24/32`), radii (`10/14/20/26/999`), and `>= 44x44` touch targets are locked globally.
3. **Generate All 6 Screens via Stitch MCP**
   - Generate **Screen 1 (Today Dashboard)** first in both Dark (`#0A1017`) and Light (`#F7F6F2`) variants to validate `VitalNavBar` proportions (56x56 `#A99AFF` center `VITA` button) and `ProgressRing` / `NutrientBar` legibility.
   - Generate **Screen 2 (Camera Verify & Food Estimation)** across all 4 states (viewfinder + chips, permission recovery, `review_required` retry without auto-close, `-25g / +25g` live portion editor).
   - Generate **Screen 3 (Fuel & Flow)** (nutrition search/bowl builder, micronutrients, hydration timeline).
   - Generate **Screen 4 (VITA AI Companion)** (chat, `ACTION PREVIEW` confirmation sheet, `APPROVED VITA MEMORY`, scientific references drawer).
   - Generate **Screen 5 (Pulse, Battles, You & Account Centre)** (opt-in leaderboards, private-by-default friend battles, DPDP health consent, JSON export summary card, explicit deletion sheet).
   - Generate **Screen 6 (Admin Operations Console)** in desktop 1440px dark mode (`#0b1118` / `#121b26` / `#22c55e` / `#ef4444`).
4. **Audit Generated Mockups Against Repository Parity & WCAG 2.2 AA**
   - Confirm zero upsell banners, zero manipulative streak penalties, explicit non-diagnostic notice, and `>= 44x44` interactive hit areas on all mobile screens.
   - Confirm all color contrasts (`#3F6212` on `#FFFFFF` / `#F7F6F2` in light mode; `#0A1017` ink on `#B8F36B` and `#A99AFF`) meet WCAG 2.2 AA (`>= 4.5:1` normal text, `>= 3:1` large text/UI).
5. **Export & Sync Back to Code**
   - Export approved Stitch frames/specs to `docs/stitch-exports/` (if archiving PNG/HTML artifacts) and diff any layout refinements against `apps/mobile/app/` and `apps/admin/src/app/page.tsx` before running mobile/admin verification builds.
