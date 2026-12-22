# VITAL — Social Health, Nutrition, Fitness & Gamification Platform

## Monorepo Layout
- `backend/` — Python FastAPI modular monolith (9 bounded domains), SQLAlchemy 2.0 ORM, Alembic migrations, outbox async workers, and pytest test suite.
- `apps/admin/` — Next.js administrative operations console (verification review, content moderation, AI telemetry, commercial overview).
- `apps/mobile/` — React Native (Expo SDK 58 / Expo Router) mobile application built on the **Aura** design system (`tokens.ts`/`aura.ts`, 30+ UI components, Skia + Lottie with SVG fallback, `@gorhom/bottom-sheet` v5), pre-auth `/welcome` (`SampleDayModal`), resumable 13-step `/onboarding`, `/scientific-references` viewer, floating glass `VitalNavBar` (`Today`, `Inbox`, `VITA`, `Pulse`, `You`), core workspaces (`Fuel`, `Flow`, `Train`, `Account Centre`), live `camera-verify`, and `__DEV__` `Aura Component Gallery`.
- `infra/docker-compose.yml` — Local PostgreSQL + PostGIS, Redis, LocalStack (S3/SQS), API (running Alembic migrations before Uvicorn + `/healthz` healthcheck), and Worker stack.
- `docs/01-psych-research.md` — User psychology, mental models, cognitive load, and accessibility discovery research.
- `docs/02-prd-arch.md` — Product requirements, user stories, acceptance criteria, and architecture specification.
- `docs/architecture.md` — Refined VITAL product & technical architecture, Phase 1 Aura mobile shell (`ADR-006`–`ADR-009`), and Phase 2 `vital-health-v2.0.0` Science Engine & 13-step onboarding (`ADR-010`–`ADR-013`).
- `docs/clinical-review-signoff-phase2.md` — Primary-literature verification checklist awaiting external physician & Registered Dietitian sign-off.
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline validating Alembic PostgreSQL/SQLite migrations (`b9e2c4a1f803` head), backend tests, OpenAPI sync, Health Engine source attribution (`scripts/ci/check_health_sources.py`), mobile/admin builds & bundle budgets, WCAG contrast (`scripts/ci/check_contrast.py`), enum copy lint, and hygiene checks.

## Environment Configuration
Copy the example templates to local `.env` / `.env.local` files as needed (never commit real credentials or secrets):
- `.env.example` — Backend API & storage configuration (`VITAL_ENVIRONMENT`, `VITAL_DATABASE_URL`, `VITAL_REDIS_URL`, `VITAL_SECRET_KEY`, `VITAL_RAZORPAY_WEBHOOK_SECRET`, `VITAL_REVENUECAT_WEBHOOK_AUTH`, `VITAL_LOCAL_STORAGE_DIR`, `VITAL_S3_EVIDENCE_BUCKET`, `VITAL_S3_SOCIAL_BUCKET`).
- `apps/mobile/.env.example` — Expo mobile API endpoint override (`EXPO_PUBLIC_API_BASE_URL`).
- `apps/admin/.env.example` — Next.js admin console API base URL (`NEXT_PUBLIC_VITAL_API_URL`).

## Quickstart (Local Development)

### 1. Backend API & Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Async Outbox Worker
```powershell
cd backend
.\.venv\Scripts\python.exe -m app.workers.runner
```

### 3. Next.js Admin Dashboard
```powershell
cd apps/admin
npm install
npm run dev
```

### 4. React Native (Expo) Mobile App & Live LAN Setup
- Do **not** hardcode LAN IP addresses in `apps/mobile/src` or `apps/mobile/app` (enforced by CI).
- By default, `apps/mobile/src/lib/api.ts` derives the API host dynamically from the Expo bundler runtime (`hostUri` / `scriptURL`).
- To explicitly target a backend host over LAN or staging, copy `apps/mobile/.env.example` to `apps/mobile/.env` and set `EXPO_PUBLIC_API_BASE_URL` (e.g., `http://<your-lan-host>:8000/api/v1`), and ensure the backend runs with `--host 0.0.0.0`.
- In `__DEV__` builds, open **Today -> Settings (Account Centre) -> Developer -> Aura Component Gallery** (`/dev-gallery`) to inspect dark/light Aura tokens, component states, and 200% font-scale previews.
```powershell
cd apps/mobile
npm install
npm run start           # Expo Go / LAN bundler (or `npm run start:dev-client` for native Skia dev-client)
npm run typecheck
npm run lint
npm test
```
