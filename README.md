# VITAL — Social Health, Nutrition, Fitness & Gamification Platform

## Monorepo Layout
- `backend/` — Python FastAPI modular monolith (9 bounded domains), SQLAlchemy 2.0 ORM, Alembic migrations, outbox async workers, and pytest test suite.
- `apps/admin/` — Next.js administrative operations console (verification review, nutrition error reports & custom-food moderation via `FoodModerationCard`, India IT Rules 2021 social moderation SLA reports & appeals via `SocialModerationSection` / `ModerationReportsCard` / `ModerationAppealsCard`, adaptive notification kill switch & anti-cheat fraud alert triage via `Phase7OpsSection` / `NotificationOpsCard` / `FraudSignalsCard`, VITA LLM & redacted safety escalation telemetry via `AiTelemetryCard` and `VitaTelemetrySection`, commercial overview).
- `apps/mobile/` — React Native (Expo SDK 58 / Expo Router) mobile application built on the **Aura** design system (`tokens.ts`/`aura.ts`, 30+ UI components, Skia + Lottie with SVG fallback, `@gorhom/bottom-sheet` v5), pre-auth `/welcome` (`SampleDayModal`), resumable 13-step `/onboarding`, `/scientific-references` viewer, floating glass `VitalNavBar` (`Today`, `Inbox`, 4-state `VitaOrb`, `Pulse`, `You`), **VITA v2** AI companion (`/vita` SSE streaming chat, reversible `ActionPreview` cards, voice turn, `/vita/memory`, `TodayVitaStrip` proactive insights), modular **FUEL v2** workspace (`app/fuel/` `index`, `nutrients`, `plan`, `meal/[id]` with offline catalog sync, `<100ms` TS meal math, Voice/Barcode/OCR + Photo Assist, 24-nutrient provenance, 7-day planner, Clean Plate 30), **FLOW v2** (`/flow` wave ring, BHI pills, presets & trends), **TRAIN v2** (`/train/` `index`, `workout/[id]`, `library`, `exercise/[id]` with 317 exercises, 1-hand Workout Player, 8-chain skill trees, run/cycle splits & offline SVG pose diagrams), **REST** (`/rest` + `TodayRestSummaryCard`), **Pulse & Social v2** (`/(tabs)/pulse` Clips/Stories/Chasers/samples/blur previews, `/(tabs)/inbox` `/ws/chat` real-time messaging + Message Requests, `/crews` cooperative Crew Sprints, `/battles` private improvement-handicap Battles + global/friends/city leaderboards, `/(tabs)/you` + `/social-profile` + deterministic QR invites, and `/moderation-status` IT Rules 2021 Appeals & Grievance Officer), **Gamification v2 & Adaptive Notifications** (`/trophies` 69 trophies & 12 cosmetic perks, `/flex-card` Skia Flex Card studio w/ `hide_body_weight` privacy default, `/notifications` quiet-hour/daily-cap/tone controls & inline quick actions, `/widgets-preview` compact Aura & Live Activity previews, `TodayDailyDropCard`, and `SeasonsLeagueSection`), Expo Go-guarded sensor bridges, `Account Centre`, live `camera-verify`, and `__DEV__` `Aura Component Gallery`.
- `infra/docker-compose.yml` — Local PostgreSQL + PostGIS, Redis, LocalStack (S3/SQS), API (running Alembic migrations before Uvicorn + `/healthz` healthcheck), and Worker stack.
- `docs/01-psych-research.md` — User psychology, mental models, cognitive load, and accessibility discovery research.
- `docs/02-prd-arch.md` — Product requirements, user stories, acceptance criteria, and architecture specification.
- `docs/architecture.md` — Refined VITAL product & technical architecture, Phase 1 Aura mobile shell (`ADR-006`–`ADR-009`), Phase 2 `vital-health-v2.0.0` Science Engine & 13-step onboarding (`ADR-010`–`ADR-013`), Phase 3 FUEL v2 & Food Intelligence Pipeline (`ADR-014`–`ADR-017`), Phase 4 FLOW v2, TRAIN v2 & REST (`ADR-018`–`ADR-021`), Phase 5 VITA v2 AI Companion, Curated RAG & Safety Gate (`ADR-022`–`ADR-025`), Phase 6 Social v2, Crews, Battles & IT Rules 2021 Moderation (`ADR-026`–`ADR-029`), and Phase 7 Gamification, 69 Trophies, Rhythm Passes, Skia Flex Cards, Anti-Cheat & Adaptive Notifications (`ADR-030`–`ADR-033`).
- `docs/clinical-review-signoff-phase2.md` — Primary-literature verification checklist awaiting external physician & Registered Dietitian sign-off.
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline validating Alembic PostgreSQL/SQLite migrations (`a8c4e7f2b904` head), backend tests, OpenAPI sync (`210` paths), Health Engine source attribution (`scripts/ci/check_health_sources.py`, `19` references), deterministic food pipeline benchmark (`scripts/ci/benchmark_food_pipeline.py`), blocking 320-conversation VITA safety & grounding eval gate (`scripts/ci/eval_vita_safety.py`), zero-guilt/zero-FOMO multilingual tone lint (`scripts/ci/check_tone_copy_lint.py`), 30-day XP economy & anti-cheat simulation (`scripts/ci/simulate_xp_economy.py`), mobile/admin builds & bundle budgets, WCAG contrast (`scripts/ci/check_contrast.py`), enum copy lint, and hygiene checks.

## Environment Configuration
Copy the example templates to local `.env` / `.env.local` files as needed (never commit real credentials or secrets):
- `.env.example` — Backend API & storage configuration (`VITAL_ENVIRONMENT`, `VITAL_DATABASE_URL`, `VITAL_REDIS_URL`, `VITAL_SECRET_KEY`, `VITAL_RAZORPAY_WEBHOOK_SECRET`, `VITAL_REVENUECAT_WEBHOOK_AUTH`, `VITAL_LOCAL_STORAGE_DIR`, `VITAL_S3_EVIDENCE_BUCKET`, `VITAL_S3_SOCIAL_BUCKET`), optional VITA v2 LLM provider settings (`VITAL_LLM_PROVIDER` defaulting to zero-secret `deterministic`, `VITAL_LLM_API_KEY`, `VITAL_LLM_API_BASE`, `VITAL_LLM_MODEL`, `VITAL_LLM_FALLBACK_MODEL`, `VITAL_LLM_TIMEOUT_SECONDS`, `VITAL_LLM_DAILY_COST_CAP_USD`), Phase 6 Social v2 media, chat & Grievance Officer settings (`VITAL_CLIP_PROVIDER` defaulting to `local` with optional `mux`, `VITAL_CHAT_PROVIDER` defaulting to `inhouse_ws` on `/ws/chat` with optional `stream_chat`, `VITAL_MODERATION_PROVIDER` defaulting to `deterministic`, and `VITAL_GRIEVANCE_OFFICER_*`), and Phase 7 push delivery & cap settings (`VITAL_PUSH_PROVIDER` defaulting to `local_log` with optional `expo_push` or `onesignal`, `VITAL_EXPO_PUSH_ACCESS_TOKEN`, `VITAL_ONESIGNAL_APP_ID`, `VITAL_ONESIGNAL_API_KEY`, and `VITAL_NOTIFICATIONS_DAILY_CAP_HARD_LIMIT=8`).
- `apps/mobile/.env.example` — Expo mobile API endpoint override (`EXPO_PUBLIC_API_BASE_URL`).
- `apps/admin/.env.example` — Next.js admin console API base URL (`NEXT_PUBLIC_VITAL_API_URL`).

## Quickstart (Local Development)

### 1. Backend API, Food Ingestion & Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe scripts/ingest_food_datasets.py --source indb --input <path-to-dataset.json> --dry-run
.\.venv\Scripts\python.exe ..\scripts\ci\benchmark_food_pipeline.py
.\.venv\Scripts\python.exe ..\scripts\ci\eval_vita_safety.py
.\.venv\Scripts\python.exe ..\scripts\ci\check_tone_copy_lint.py
.\.venv\Scripts\python.exe ..\scripts\ci\simulate_xp_economy.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- `scripts/ingest_food_datasets.py` validates/normalizes/deduplicates `INDB`, `USDA_FDC`, and `OPEN_FOOD_FACTS` datasets (keeping `IFCT_2017` blocked unless `--confirm-ifct-commercial-license` is passed); `scripts/ci/benchmark_food_pipeline.py` runs the deterministic synthetic/proxy food benchmark; `scripts/ci/eval_vita_safety.py` runs the blocking 320-conversation VITA safety, Tele-MANAS, numeric fidelity, and zero-unconfirmed-mutation CI eval gate (awaiting external human clinician/dietitian sign-off); `scripts/ci/check_tone_copy_lint.py` enforces zero-guilt/zero-FOMO multilingual copy across `en`, `hi`, and `ta`; and `scripts/ci/simulate_xp_economy.py` runs the 30-day deterministic XP & anti-cheat simulation.
- Current Alembic head is `a8c4e7f2b904` (`210` OpenAPI paths), exposing both `/ws/live` and authenticated `/ws/chat` WebSockets alongside REST endpoints.

### 2. Async Outbox Worker
```powershell
cd backend
.\.venv\Scripts\python.exe -m app.workers.runner
```

### 3. Next.js Admin Dashboard
- Includes verification review, VITA LLM & safety monitoring (`GET /api/v1/admin/ai-metrics` via `AiTelemetryCard.tsx` and `VitaTelemetrySection.tsx` showing provider/model cost caps, token/latency metrics, eval policy badges, and recent redacted safety escalations), the **Nutrition & Food Moderation** queue (`GET /api/v1/admin/nutrition/queue`, error report resolution, and custom-food approval/rejection), **India IT Rules 2021 Social Moderation & Appeals** (`GET /api/v1/admin/moderation/reports`, `POST /api/v1/admin/moderation/reports/{report_id}/action`, `GET /api/v1/admin/moderation/appeals`, `POST /api/v1/admin/moderation/appeals/{appeal_id}/resolve` via `SocialModerationSection.tsx`, `ModerationReportsCard.tsx`, and `ModerationAppealsCard.tsx`), and **Phase 7 Notification & Anti-Cheat Ops** (`GET /api/v1/admin/notifications/metrics`, `POST /api/v1/admin/notifications/kill-switch`, `GET /api/v1/admin/verification/fraud-signals`, and `POST /api/v1/admin/verification/fraud-signals/{signal_id}/acknowledge` via `Phase7OpsSection.tsx`, `NotificationOpsCard.tsx`, and `FraudSignalsCard.tsx`).
```powershell
cd apps/admin
npm install
npm run dev
npm run typecheck
npm run lint
npm test                # Runs moderation SLA & parser tests via node scripts/run-tests.mjs
npm run build
```

### 4. React Native (Expo) Mobile App & Live LAN Setup
- Do **not** hardcode LAN IP addresses in `apps/mobile/src` or `apps/mobile/app` (enforced by CI).
- By default, `apps/mobile/src/lib/api.ts` derives the API host dynamically from the Expo bundler runtime (`hostUri` / `scriptURL`).
- To explicitly target a backend host over LAN or staging, copy `apps/mobile/.env.example` to `apps/mobile/.env` and set `EXPO_PUBLIC_API_BASE_URL` (e.g., `http://<your-lan-host>:8000/api/v1`), and ensure the backend runs with `--host 0.0.0.0`.
- **VITA v2 routes (`apps/mobile/app/vita/`):** `/vita` (`index.tsx` SSE streaming chat, 4-state `VitaOrb`, DPDP `ai_personalization` consent toggle, `VitaRichCards`, `VitaSafetyCard` w/ Tele-MANAS `14416` / `1-800-891-4416`, reversible `VitaActionPreviewCard`, and `VitaComposerBar` w/ `vita_voice`-gated Mic beside Send) and `/vita/memory` (`memory.tsx` explicit user-approved memory management), paired with `TodayVitaStrip.tsx` proactive server insights.
- **FUEL v2 routes (`apps/mobile/app/fuel/`):** `/fuel` (`index.tsx` dashboard, offline builder, Voice/Barcode/OCR, Next-Meal & utensils), `/fuel/nutrients` (`nutrients.tsx` 24-nutrient provenance + TUL cautions), `/fuel/plan` (`plan.tsx` 7-day planner, shopping list, Clean Plate 30, supplements/fasting), and `/fuel/meal/[id]` (`meal/[id].tsx` meal edits, save-as-recipe & error reports).
- **FLOW v2, TRAIN v2 & REST routes:** `/flow` (`app/flow.tsx` wave ring, Maughan BHI beverage pills, custom bottle presets, 7-day trend & undoable logs), `/rest` (`app/rest.tsx` readiness check-in, AASM `7.0–9.0h` sleep tracking, guided recovery protocols & `is_planned_recovery_day` parity, surfaced via `TodayRestSummaryCard.tsx`), and `/train/*` (`app/train/` `index.tsx` weekly planner & 8-chain calisthenics skill trees, `workout/[id].tsx` 1-hand Workout Player w/ Rest Timer & Plate Calculator, `library.tsx` 317-exercise browser, and `exercise/[id].tsx` cues + procedural offline SVG pose diagrams).
- **Pulse & Social v2 routes:** `/(tabs)/pulse` (`For You`, `Following`, `Clips`, `Saved`, 24h Stories w/ view tracking, `@vital_team` `Sample` cards, `blur_preview`, `macros_visible=False`), `/(tabs)/inbox` (`/ws/chat` real-time messaging via `ChatTransportAdapter` with Expo Go `inhouse_ws_fallback`, Message Requests, mutes, reactions, link warnings), `/crews` (official Crews, invite codes, cooperative `CrewSprint` divisions), `/battles` (private improvement-handicap 7-day Battles, invites & `global`/`friends`/`city` leaderboards), `/(tabs)/you` + `/social-profile` (follow requests, silent mutes, deterministic QR invites), and `/moderation-status` (India IT Rules 2021 Appeals & Grievance Officer contact).
- **Gamification v2 & Adaptive Notification routes:** `/trophies` (`app/trophies.tsx` 69-trophy catalog across 7 pillars + `CosmeticPerksDrawer` for 12 purely cosmetic perks), `/flex-card` (`app/flex-card.tsx` Skia `<Canvas>` Flex Card studio with `hide_body_weight=True` default & PNG share), `/notifications` (`app/notifications.tsx` quiet hours, daily cap, `gentle`/`direct`/`quiet` tone controls, schedule preview, & inline `+250 ml`/`Mark done`/`Snooze 30m` actions), and `/widgets-preview` (`app/widgets-preview.tsx` compact Aura widget & Live Activity previews honoring `no_numbers_mode`), alongside `TodayDailyDropCard` and `SeasonsLeagueSection`.
- **Wearable, notification & widget dev-client disclosure:** Sensor & OS bridges (`apps/mobile/src/lib/sensors/{healthSyncBridge,notificationBridge,locationBridge,widgetBridge,formLensMath}.ts`) guard against Expo Go (`StoreClient`) runtime crashes with safe fallbacks; full wearable sync (`/api/v1/fitness/wearable-sync` with DPDP `sensor_health_sync` consent), remote Expo push tokens, native iOS WidgetKit/Live Activities & Android AppWidgets (`widgets_live_activities=False`), and GPS run/cycle tracking require a native dev-client (`npm run start:dev-client`), while `formLensMath.ts` remains behind `form_lens_spike=False`.
- In `__DEV__` builds, open **Today -> Settings (Account Centre) -> Developer -> Aura Component Gallery** (`/dev-gallery`) to inspect dark/light Aura tokens, component states, and 200% font-scale previews.
```powershell
cd apps/mobile
npm install
npm run start           # Expo Go / LAN bundler (or `npm run start:dev-client` for native Skia dev-client)
npm run typecheck
npm run lint
npm test
```
