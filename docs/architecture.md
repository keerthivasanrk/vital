# VITAL — Refined Product & Technical Architecture

## 1. Bounded Domain Architecture (9 Domains)
Instead of 25 fragmented peer modules, the FastAPI modular monolith is organized into **9 bounded domains** inside `backend/app/modules/`, communicating through explicit service contracts and an asynchronous **transactional outbox** (`outbox_events`):

1. **`identity`** — Authentication (email/phone OTP, JWT + refresh token rotation), 18+ age gate, user profiles, 5-stage conversational onboarding, preferences, DPDP consents, device integrations.
2. **`health`** — Deterministic versioned Health Calculation Engine (`BMI` with regional South Asian & WHO cutoffs + `WHtR`, `Mifflin-St Jeor` & `Katch-McArdle` BMR, `TDEE`, clinical calorie safety floors, macro/micro targets, multi-objective conflict arbitration, progress trends).
3. **`nutrition`** — Food master database with provenance & license gating (`USDA CC0`, curated Indian recipes, `IFCT` gated on commercial permission), regional `food_aliases`, raw-to-cooked `cooking_yield_factors`, editable recipes, bowl capacity modes (Basic/Intermediate/Advanced) + cooking-oil modifiers, AI food recognition pipeline, meal recommendations.
4. **`fitness`** — Exercise library, calisthenics skill progressions, gym/home/running/mobility programmes, dynamic workout generator, customizable workout sessions, personal records, intelligent daily scheduler & dynamic rescheduling.
5. **`verification`** — Nonce-based live capture sessions, offline-resilient capture tokens, private-by-default `activity_evidence` (separate from social media), perceptual hashing (`pHash`) duplicate detection, screen-glare/tamper `fraud_signals`, verification status state machine.
6. **`social`** — Flex posts & 24-hour stories, achievement cards, reactions, comments, friendships/follows, communities, moderation reports, objective-aligned feed ranking.
7. **`gamification`** — Server-derived immutable `xp_ledger` + materialized `user_xp_balances`, levels (1–50+), non-harmful achievements, flexible recovery-aware streaks, category-based leaderboards, 7-day friend battles, cosmetic/partner rewards.
8. **`coach`** — Personal AI Health Coach combining deterministic health/nutrition/fitness context, rule-based safety guardrails, conversational LLM adapter, and the `recommendation_outcomes` feedback loop.
9. **`platform`** — Notifications + quiet hours, Razorpay & RevenueCat subscriptions/entitlements/webhooks, DPDP data export & account deletion jobs, admin & AI observability endpoints, product analytics.

## 2. Key Architectural Decision Records (ADRs)
- **ADR-001 (Modular Monolith + Async Workers)**: FastAPI API server + `outbox_events` dispatcher + worker pool (`food_worker`, `verification_worker`, `notification_worker`, `recommendation_worker`, `privacy_worker`).
- **ADR-002 (Deterministic Health & Nutrition Math)**: All physiological equations, calorie floors, and recipe nutrition arithmetic execute deterministically with `formula_version` and source timestamps. LLMs only explain, suggest variations, and converse.
- **ADR-003 (Privacy & DPDP 2025 Readiness)**: Private verification media (`vital-evidence-private`) is strictly isolated from public social media (`vital-social-public`), no mandatory facial recognition, explicit versioned consent tracking, and cascading deletion/export workflows.
- **ADR-004 (Idempotency & Ledger Integrity)**: Mutating endpoints accept `Idempotency-Key` headers backed by `idempotency_keys`; `xp_ledger` is strictly append-only.
- **ADR-005 (P0 Sequencing)**:
  - **P0-Alpha**: Identity & Onboarding, Health Engine, Daily Schedule, Nutrition & Editable Recipes, Fitness & Workouts, Basic XP/Streaks.
  - **P0-Beta**: Live Camera Verification, Flex Social Feed, Friends, Challenges & 7-Day Friend Battles.

## 3. Phase 1 — Aura Design System & Mobile App Shell

The Expo Router mobile client (`apps/mobile/`, Expo SDK 58 / React Native `0.88.1`) implements VITAL's **Aura** design system with dark-first polarity (`DARK_PALETTE` default, warm `LIGHT_PALETTE` toggle), WCAG 2.2 AA contrast enforcement, and offline-resilient health UX.

### 3.1 Token System (`tokens.ts` & `aura.ts`)
- **`apps/mobile/src/theme/tokens.ts`**: Defines `VitalPalette` (`DARK_PALETTE`, `LIGHT_PALETTE`) including four surface tiers (`background`, `surface`, `surfaceElevated`, `surfaceHighest`, plus `surfaceMuted`), semantic status tokens (`info`, `success`, `warning`, `error` paired with AA-verified `*Text` and `*Soft` variants), `accentLime` / `accentLimeInk` / `accentLimeText`, `accentAI` / `accentAIText` / `accentAISoft`, `SPACING`, `RADII`, and `TYPE` scale (`display` through `caption`).
- **`apps/mobile/src/theme/aura.ts`**: Defines `AURA_FONTS` (`PlusJakartaSans_600SemiBold` / `700Bold`, `Inter_400Regular` / `500Medium` / `600SemiBold` / `700Bold`), `TABULAR_NUMS`, `AURA_GRADIENTS`, `AURA_DOMAINS` (`fuel`, `flow`, `train`, `rest`, `vita` domain accents, dual-stop gradients, and soft tints via `getAuraDomainTokens`), and `AURA_ELEVATION` (`card`, `elevated`, `floating` via `getAuraElevation`).
- **`apps/mobile/src/context/ThemeContext.tsx` & `src/lib/motion.ts`**: Persists user theme (`system | dark | light`), `reducedMotion` override (merged with OS `AccessibilityInfo`), and `hapticsEnabled` in `expo-secure-store`, gating both Reanimated transitions (`MOTION_DURATION`, `MOTION_SPRINGS`) and `expo-haptics` (`triggerHaptic`).

### 3.2 Aura UI Component Library (`apps/mobile/src/components/ui/`)
`apps/mobile/src/components/ui/index.ts` exports 30+ modular, state-aware primitives (all enforcing `>= 44x44` dp touch targets, `accessibilityRole` / `accessibilityValue`, dynamic font scaling, and `loading` / `disabled` / `error` / `focused` states):
- **Actions & Inputs**: `AuraButtonBase`, `PrimaryButton`, `SecondaryButton`, `GhostButton`, `IconButton`, `VitalButton`, `Chip`, `SegmentedControl`, `Toggle`, `SettingsRow`, `Slider` (Reanimated + `react-native-gesture-handler` pan + accessible increment/decrement steppers), `Stepper`, `SearchBar`, `VitalInput`.
- **Surfaces, Overlays & Navigation**: `Card` (`hero` / `standard` / `compact` with optional domain rail), `VitalSurface`, `ActionCard`, `PriceCard`, `BottomSheet` (`@gorhom/bottom-sheet` v5 with Modal fallback), `VitalBottomSheet`, `VitalModal` (aliased as `Modal`), `ToastProvider` / `ToastBanner` / `useToast`, `Banner`, `ErrorBanner`, `EmptyState`, `Skeleton` / `SkeletonGroup` / `SkeletonBox`, `CollapsingHeader`, `VitalNavBar` (aliased as `FloatingTabBar`), `VitaQuickActionsSheet`.
- **Data, Progress & Social**: `ProgressRing` + `SvgRingFallback`, `NumberTicker`, `NutrientBar`, `MacroTriple`, `StatTile`, `TimelineItem`, `ListRow`, `Avatar`, `Badge`, `DemoBadge`, `AchievementCard`, `MediaTile`, `ChatBubble`, `AuraIllustration`.

### 3.3 Navigation Shell, Collapsing Headers & `__DEV__` Gallery
- **Floating Glass `VitalNavBar` (`src/components/ui/VitalNavBar.tsx` & `src/lib/layout.ts`)**: Custom `expo-blur` (`BlurView`) tab bar over an SVG top gradient fade with 5 slots (`Today`, `Inbox`, elevated `56x56` `#A99AFF` **VITA Orb** with `vita-orb.json` Lottie halo, `Pulse`, `You`). Reserves scroll clearance via `TAB_BAR_BASE_HEIGHT` (64) + `VITA_ORB_CLEARANCE` (24) in `useTabContentPadding()`. Long-pressing the VITA Orb (`delayLongPress={320}`) opens `VitaQuickActionsSheet` (`Log Water (+250 ml)`, `Scan Food`, `Start Workout`, `Weigh-in`).
- **`CollapsingHeader` (`src/components/ui/CollapsingHeader.tsx`)**: Shared-value Reanimated scroll header (`useCollapsingHeaderScroll`) interpolating smoothly between expanded (`+52` / `+70` dp) and compact (`56` dp + safe area top) titles, snapping cleanly when `reducedMotion` is active.
- **`__DEV__` Component Gallery (`app/dev-gallery.tsx` & `src/components/dev-gallery/`)**: Mounted in `_layout.tsx` and linked from `Account Centre` only when `__DEV__` is true (rendering an access-guard screen otherwise). Allows live Dark/Light switching, 200% font-scale simulation, state filtering (`all | loading | disabled | error | focused`), and interactive overlay previews.

### 3.4 Redesigned Today Screen Architecture (`app/(tabs)/index.tsx` & `src/components/today/`)
- **`TodayHeader`**: Wraps `CollapsingHeader` with time-of-day greeting, non-punitive rhythm subtitle, `Avatar` with Rhythm ring, unread notifications badge, and Account Centre shortcut.
- **`TodayHeroCard`**: Displays Level/Rank, VITAL XP pill (`accentAIText` on `accentAISoft`), Rhythm + grace-days badge, and a 4-segment `ProgressRing` (`Fuel`, `Flow`, `Train`, `Rest` computed by `computeDomainMomentum`) with `NumberTicker` and a one-shot `momentum-celebrate.json` Lottie burst + success haptic at 100% Momentum; tapping opens the 4-domain breakdown sheet (`TodaySheets`).
- **`TodayNextUpCard`**: Surfaces the single highest-priority active item (`selectNextUpMission`: `due` -> `overdue` -> `upcoming`) via `ActionCard` with domain-specific 1-tap action (`Log +250 ml`, `Scan Food`, `Open Train`, `Mark done`, or `Verify`) plus `Adapt`.
- **`TodayVitaStrip`**: Dismissible deterministic contextual insight (`buildDeterministicVitaTip`) bridging Today to VITA without unconfirmed mutations.
- **`TodaySummaryCards`**: Domain shells (`TodaySummaryCardShell`) for **FUEL** (calories, `MacroTriple`, `Scan Food`), **FLOW** (water total + `+150` / `+250` / `+500 ml` quick chips + optional container photo), and **TRAIN** (active session summary & launch).
- **`TodayMissionsCard`**: Time-bucketed `Now / Next / Later` timeline capped at 5 visible active items (`DEFAULT_VISIBLE_MISSIONS = 5`) with `"Show all"` expansion and a collapsible `Done` drawer.
- **`TodayDayWrapCard`**: Evening reflection & summary card auto-expanding at `>= 18:00` local time (and previewable anytime earlier) showing Momentum %, today's VITAL XP delta, tomorrow preview, and reflection chips (`Calm`, `Energized`, `Tired`, `Recovering`).

## 4. Phase 1 Architectural Decision Records (`ADR-006`–`ADR-009`)

- **ADR-006 (Aura Typography & Dual-Theme Contrast Governance)**:
  - Display headings (`display` through `h3`) use `Plus Jakarta Sans` (`600`/`700`), body/labels use `Inter` (`400`–`700`) loaded in `app/_layout.tsx` via `@expo-google-fonts/*`, and all dynamic metrics apply `TABULAR_NUMS` (`fontVariant: ["tabular-nums"]`) to eliminate layout jitter.
  - `scripts/ci/check_contrast.py` enforces WCAG 2.2 AA (`>= 4.5x` normal text, `>= 3.0x` UI components) across `DARK_PALETTE`, `LIGHT_PALETTE` (including `surfaceHighest`, `*Text`, `info`, and alpha-composited `*Soft` pills), `AURA_DOMAINS` accents, `SettingsRow` switches, and `apps/admin` CSS tokens.
- **ADR-007 (Skia + Lottie Animation Layer with SVG Fallbacks for Expo Go & Dev-Client Parity)**:
  - `ProgressRing` renders smooth multi-segment gradient arcs via `@shopify/react-native-skia` (`Canvas`, `Path`, `LinearGradient`, `SweepGradient`) on native dev-clients while automatically falling back to `SvgRingFallback` (`react-native-svg`) on web or environments where Skia `Canvas` is unavailable.
  - Celebrations (`momentum-celebrate.json`) and VITA presence (`vita-orb.json`) use `lottie-react-native` gated on `ThemeContext.reducedMotion`, while `apps/mobile/jest.reanimated.mock.js` and `jest.setup.js` provide parity mocks (`useEvent`, `useHandler`, `useComposedEventHandler`, `isSharedValue`, `ReduceMotion`, Skia/Lottie/Blur stubs) without per-test overrides.
- **ADR-008 (`@gorhom/bottom-sheet` v5 with Modal & `reducedMotion` Fallback Strategy)**:
  - `BottomSheet` wraps `@gorhom/bottom-sheet` (`BottomSheetModal`, `BottomSheetView`, `BottomSheetBackdrop`) inside root `BottomSheetModalProvider` + `GestureHandlerRootView` with dynamic sizing and `ReduceMotion.Always` / `duration: 0` when `reducedMotion` is enabled.
  - When `Platform.OS === "web"` or `useBottomSheetModalInternal(true)` finds no host portal (e.g., isolated component tests), `BottomSheet` degrades transparently to a keyboard-avoiding React Native `Modal` so sheets stay accessible across all runtimes.
- **ADR-009 (Today Screen Density Cap & Non-Judgemental Schedule Model)**:
  - `groupScheduleMissions` (`src/lib/schedule.ts`) buckets active items into `Now` (`due`/`overdue`), `Next` (first 2 upcoming), and `Later` (remaining upcoming), capping initial active rows at `5` (`DEFAULT_VISIBLE_MISSIONS`) and collapsing `Done` items to prevent cognitive overload.
  - Overdue items render as `"Still open"` (`src/lib/copy.ts`) rather than `"PENDING"` or punitive failure copy; `TodaySheets` offers low-friction adaptation (`Switch to 20-Min Express Home Session`, `Take a Planned Recovery Day` counting at 100% Momentum, or `Reschedule to Tomorrow`), and `TodayDayWrapCard` anchors calm evening closure without streak-shame traps.


