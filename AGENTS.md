# VITAL Engineering Constitution & Team Guide

> **Policy:** Zero sales funnels, zero pricing upsells, zero dark patterns. Truthful, deterministic, privacy-first health software.

## Execution Order
1. **Discovery (`@user-psychologist` + Research Persona):** Analyze user psychology, edge cases, and technical feasibility. Save to `docs/01-psych-research.md`.
2. **Planning & PM:** Convert `docs/01-psych-research.md` into user stories, acceptance criteria, and architecture specs in `docs/02-prd-arch.md`.
3. **Engineering:** Build modular, clean code following `docs/02-prd-arch.md`.
4. **QA & Browser Verification:** Run automated tests and browser checks; loop fixes back to Engineering until all checks pass.
5. **Release & DevOps:** Prepare CI/CD, validate environment configs, and run staging/production deployment.

---

## 1. Mission & Product Definition

- **Product Pillars:**
  - **VITA** — Grounded Personal AI Health Companion (explains, suggests, and asks explicit confirmation before changing plans or preferences).
  - **FUEL** — Adaptive Nutrition & Bowl/Portion Intelligence (`USDA CC0` + curated Indian recipes + `IFCT` strictly gated on commercial licensing).
  - **FLOW** — Climate-aware Hydration tracking with honest photo-capture boundaries.
  - **TRAIN** — Dynamic Multi-Day Workout & Skill Progression Engine (gym, home, calisthenics, running, cycling, yoga).
  - **REST** — Sleep, recovery readiness, and planned recovery days.
  - **PULSE** — Ethical social community (Flex Cards, Clips, Stories, Chasers, Inbox, category-fair opt-in Battles).
  - **Verified Coach Marketplace** — Human coaching built on explicit, revocable user consent grants.
- **Commercial Model (Free / Plus / Pro):**
  - Core health tracking, safety guardrails, deterministic targets, DPDP privacy controls, and basic accountability are **never paywalled**.
  - Paid tiers (`Plus`, `Pro`) expand convenience/capacity without manipulative urgency or upsell traps.
- **Market Posture (India-First, Global-Ready):**
  - **India-First:** ICMR-NIN 2024 nutrient references, IFCT license-gated governance, INR/UPI via Razorpay, Indian household utensils (`small_katori`, `medium_bowl`, `large_bowl`), cooking richness/yield math, Indian languages ready.
  - **Global-Ready:** RevenueCat billing support, IANA `ZoneInfo` local day bounds, regional South Asian & WHO BMI cutoffs.
- **North-Star & Guard Metrics:**
  - **North-Star Metric:** *Weekly Healthy Days* (days with authentic fueling, hydration, movement, or planned recovery).
  - **Guard Metrics:** Rhythm retention without dark patterns; 0 unverified XP minting; 100% safety-floor enforcement; low verification false-review rate; opt-in social/leaderboard compliance; 0 diagnostic medical claims.

---

## 2. Constitution

### 2.1 Ethical Engagement (Self-Determination Theory)
- **SDT Pillars:** Design every habit loop for **Autonomy** (choice & dignified adaptation), **Competence** (progressive skill & clear feedback), and **Relatedness** (opt-in supportive Crews & Cheers).
- **Banned Dark Patterns:** Zero paywall popups, zero upsell banners in core flows, zero artificial countdowns/FOMO, zero shame copy, and zero punitive streak-reset traps.
- **Rhythm Grace Mechanics:** Planned recovery days count at 100% Momentum; missed workouts offer low-friction adaptation (`Express Home Session`, `Planned Recovery Day`, `Reschedule`); `recovery_grace_days_remaining` absorbs real-life breaks.

### 2.2 Health Safety
- **Non-Diagnostic & 18+ Only:** VITAL is a non-diagnostic wellness product for adults aged `18+` (`minimum_adult_age = 18`). Never claim medical diagnosis, treatment, or cure.
- **Deterministic Math (LLM Never Calculates):** All BMI, WHtR, BMR (`Mifflin-St Jeor` / `Katch-McArdle`), TDEE, clinical calorie floors, macro/micronutrient totals, bowl weights, and cooking yields execute deterministically with `formula_version` and reference attribution. LLMs only converse, explain, and propose confirmed actions.
- **Source Registry:** Cite and anchor targets to `WHO`, `ACSM`, `ICMR-NIN 2024`, and `ISSN`.
- **Conservative Mode & Red-Flag Routing:** Enforce minimum calorie safety floors, block deficits for underweight users, and surface explicit clinical consultation notices for medical conditions, pregnancy, or dietary restrictions.
- **ED Safeguards / No-Numbers Mode:** Never shame intake or body metrics; keep body weight, waist, and nutrition logs private by default; support non-numeric progress and calm recovery framing.
- **Claims Policy:** Label estimates transparently (`is_estimated`, confidence intervals, single-day micronutrient non-deficiency notice, and photo-hydration container-presence disclaimer).

### 2.3 Privacy (DPDP Act 2023 & GDPR-Ready)
- **Unticked Granular Consent:** All consents default to unticked/opt-out (`UserConsent.granted` defaults `False`; explicit consent version tracked).
- **Data Minimization & Bucket Isolation:** Private camera evidence (`vital-evidence-private`) is strictly isolated from public social media (`vital-social-public`) and served only via short-lived HMAC-signed URLs. Never collect or store facial embeddings.
- **Revocable Coach Consent Grants:** Coach memory/preference changes and third-party coach access require explicit, revocable user approval.
- **Immutable Audit & Erasure:** Record `audit_logs` on registration, consent updates, password changes, admin reviews, DPDP exports, and cascading PII deletion.

### 2.4 Engineering Rules
- **Strict Typing & Static Quality:** TypeScript `strict` across `apps/`; Python fully typed + `ruff` + `import-linter` (`app.core` must never import `app.modules.*`; prevent circular `identity <-> health` coupling).
- **Zero Hardcoded LAN IPs or Secrets:** All secrets, origins, DB URLs, and endpoints come from env configuration (`VITAL_*`) with fail-closed production validation.
- **Alembic Owns Schema:** Every schema change requires an Alembic migration (`upgrade()` + `downgrade()` using `batch_alter_table` for SQLite compatibility) synced with SQLAlchemy models. Never enable `run_create_all_on_startup` in production.
- **Pydantic Contracts & Tests:** Validate every boundary with Pydantic v2 schemas and accompany every behavior/endpoint change with automated tests that can fail.
- **Idempotency:** Enforce idempotency keys (`IdempotencyKey` + `execute_idempotent` payload-hash checking) and append-only ledgers (`xp_ledger`, `webhook_events`) on money, XP, consent, and sensitive actions.
- **Feature Flags, Offline-First & Observability:** Gate risky/staged capabilities via `feature_flags` (DB + env override); preserve offline-first capture/logging queues (`Pending Sync`); emit RFC 7807 `application/problem+json` errors with `X-Request-Id` and PII-scrubbed Sentry telemetry (when `VITAL_SENTRY_DSN` is set).

### 2.5 Truthfulness & Agent Behavior
- **Demo Flagging & Prod Exclusion:** Any demo/synthetic provider or evidence MUST carry `is_demo=True`, be visibly badged in UI, and be strictly rejected in `production` (`food_provider != "demo"`).
- **No Fabricated Results:** Never fabricate metrics, test passes, or execution outputs; always distinguish `NOT EXECUTED` from executed.
- **Execution Discipline:** Follow `plan -> implement -> verify -> evidence` end-to-end before claiming completion.

---

## 3. Phase 0 Defect Guardrails (D1–D14)

- **D1 (Fail-Closed Prod Config):** `Settings` model validator rejects default `secret_key`, default webhook secrets, wildcard `*` CORS, `demo` food provider, and SQLite DB URLs when `environment == "production"`.
- **D2 (Explicit CORS):** `CORSMiddleware` uses `settings.cors_origins` (never `allow_origins=["*"]` with credentials in production).
- **D3 (Alembic Schema Ownership):** `run_create_all_on_startup` defaults `False`; all migrations use SQLite-safe `batch_alter_table` and match ORM models cleanly (`upgrade` / `downgrade` verified).
- **D4 (Authenticated WebSocket):** `/ws/live` requires a valid JWT access token (`?token=` or `Authorization: Bearer ...`) and closes with `1008` policy violation if missing/invalid.
- **D5 (Storage Traversal & Media Type):** `ObjectStorageService` enforces `Path.resolve().is_relative_to(...)`; `/media/{bucket}/{key}` detects MIME type via `guess_media_type(key)` rather than hardcoding `image/jpeg`.
- **D6 (RFC 7807 Errors & Request Tracing):** Domain errors subclass `VitalAppError` and render `application/problem+json` with `request_id` (`X-Request-Id` middleware), sanitized 500s, and PII-scrubbed Sentry hooks.
- **D7 (UTC & IANA Timezone Integrity):** `ensure_utc` / `format_utc_iso` normalize naive SQLite datetimes to UTC (`Z`); `validate_iana_timezone` rejects unknown timezones instead of silently falling back to UTC.
- **D8 (Payload-Checked Idempotency):** `execute_idempotent` detects key reuse with mismatched payload hashes (`409` `VitalAppError`) and replays stored responses deterministically.
- **D9 (Unticked Consents & Boolean Defaults):** `user_consents.granted` defaults `False`, `show_on_leaderboards` defaults `False`, `allow_messages_from` defaults `"chasers"`, and Alembic boolean defaults use `sa.false()` (never `sa.text('0')`).
- **D10 (Demo/Provider Provenance):** `activity_evidence` tracks `is_demo`, `provider_name`, and `quality_metrics` so synthetic artifacts never masquerade as live production verification.
- **D11 (Nutrient Basis Provenance):** `foods.nutrient_basis` defaults `"cooked"` and pairs with raw-to-cooked yield conversions so macro math stays consistent across client and server.
- **D12 (Feature Flag Governance):** `feature_flags` table + env overrides control `photo_food_estimation`, `demo_food_provider`, `vita_voice`, and `self_serve_plan_activation` (off in prod).
- **D13 (Schedule & Audit Traceability):** `daily_schedule_items.updated_at` and `audit_logs` preserve full change lineage.
- **D14 (Boundary & Dependency Gates):** CI enforces `ruff check`, `lint-imports` (no `app.core -> app.modules.*`, no circular `identity <-> health`), `pip-audit`, and `pytest`.

---

## 4. VITAL "Aura" Design System & Glossary

- **Design Tokens (`apps/mobile/src/theme/tokens.ts`):**
  - **Dark (`DARK_PALETTE` — Default):** `#0A1017` background, `#111923` surface, `#18232E` elevated, `#131D28` muted, `#F5F7FA` textPrimary, `#9AA8B5` textSecondary, `#8E9DAB` textMuted, `#B8F36B` accentLime (`#0A1017` ink), `#7DCBFF` accentCyan, `#A99AFF` accentAI.
  - **Light (`LIGHT_PALETTE`):** `#F7F6F2` warm background, `#FFFFFF` surface, `#EEF1EC` elevated, `#131921` textPrimary, `#52606D` textSecondary/Muted, `#84CC16` accentLime, `#3F6212` AA-accessible `accentLimeText`, `#0284C7` accentCyan, `#6D5AE6` accentAI.
- **WCAG 2.2 AA Standards:** Minimum `44x44` dp touch targets on all interactive controls; `accessibilityRole="progressbar"` + explicit numeric values on rings/bars; 200% dynamic font-scale resilience (`minHeight`, `flexWrap`); `reducedMotion` honored in `ThemeContext` and sheets; >= 4.5:1 text contrast.
- **Navigation Shell (`VitalNavBar`):** 5-slot bottom bar (`Today` | `Inbox` | elevated `56x56` `#A99AFF` **VITA Orb** | `Pulse` | `You`).
- **Naming Glossary:**
  - **Aura** — VITAL's calm, high-contrast visual language and daily wellness presence.
  - **Momentum** — Today's completion percentage across scheduled missions and planned recovery.
  - **Rhythm** — Ethical streak mechanic built with recovery grace days and zero shame.
  - **VITAL XP** — Server-derived progress points issued strictly from verified evidence/sessions.
  - **Chasers / Chasing** — VITAL followers and following relationships in Pulse.
  - **Cheers** — Supportive positive social reactions on Chaser milestones and Flex Cards.
  - **Flex Card** — Structured milestone share card (PRs, Momentum, Rhythm) keeping private body/meal logs hidden.
  - **Crew Sprint** — Short cooperative Crew goal cycle.
  - **Battle** — Private-by-default, category-segmented 7-day accountability challenge.
  - **Coach Pass** — Granular, time-bound, revocable user consent grant for Verified Coach access.
  - **Blueprint** — Multi-day structured training/fueling plan adapted to user modality and schedule.
  - **Crew** — Small, high-trust accountability group within Pulse.
