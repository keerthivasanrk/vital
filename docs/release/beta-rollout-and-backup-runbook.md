# VITAL — Staged Beta Rollout, Latency Budgets, Backup/Restore & Launch Runbook

**Alembic Schema Head:** `d9a3e5f1b208` (`phase10_analytics_launch_hardening`)  
**API Surface:** `279` OpenAPI paths (`backend/openapi.json`)  
**External / Staging Verification Status:** **`PENDING HARDWARE/EXTERNAL EXECUTION`** (Single-node ASGI/SQLite latency benchmarks and unit/CI checks run locally; distributed PostgreSQL `k6` load testing, store track promotions, physical device Maestro/screen-reader QA, external pentest, CA/legal review, and clinician sign-off require external/staging execution).

---

## 1. Staged Rollout Cadence & Automated Halt Rules (`ReleaseRolloutRecord`)

Staged releases are tracked in `release_rollouts` and evaluated via `POST /api/v1/admin/analytics/rollouts` (Admin UI: `Phase10AnalyticsSection` -> `GuardrailRatesCard` / `RolloutHistoryPanel`), governed by `backend/app/core/launch_defaults.py`:

| Parameter | Env Variable (`VITAL_*`) | Default Budget | Automated Halt Behavior (`staged_rollout_gate_enabled=True`) |
|---|---|---|---|
| Crash-Free Session Rate | `VITAL_LAUNCH_CRASH_FREE_HALT_PCT` | **`>= 99.5%`** (bounds `[90.0, 100.0]`) | Any rollout with `crash_free_rate_pct < 99.5` transitions to `status="halted"` with `AUDIT_LOG` `ROLLOUT_AUTO_HALTED`. |
| API Read Latency (`p95`) | `VITAL_API_P95_READ_BUDGET_MS` | **`< 300 ms`** (`>= 50 ms`) | Breaching `p95_read_ms > 300` automatically halts promotion with explicit `halt_reason`. |
| API Write Latency (`p95`) | `VITAL_API_P95_WRITE_BUDGET_MS` | **`< 500 ms`** (`>= 50 ms`) | Breaching `p95_write_ms > 500` automatically halts promotion with explicit `halt_reason`. |
| Analytics Retention | `VITAL_TELEMETRY_RETENTION_DAYS` | **`180` days** (`>= 1`) | Bounds pseudonymous `TelemetryEvent` & `WellbeingPulse` retention; immediate deletion still purges via DPDP erasure (`erase_user_analytics_data`). |

### Staged Promotion Gates
1. **Stage 0 — Internal / Dev-Client (`eas.json` `development` / `android.track="internal"`):** Validate fail-closed `Settings.validate_production_safety()` (`VITAL_ENVIRONMENT=production`, Postgres DB, non-default secrets, `food_provider != "demo"`, `billing_provider != "sandbox"`, `VITAL_ALLOW_WS_QUERY_TOKEN=false`, `VITAL_REQUIRE_ADMIN_2FA=true`).
2. **Stage 1 — Closed Beta (`5%` -> `10%`):** Observe >= 24h Sentry crash-free `>= 99.5%`, `p95` read `< 300ms` / write `< 500ms`, zero `500` spikes, and Admin North Star / Guardrail cards (`notification_opt_out_rate_pct`, `moderation_report_rate_pct`, `safety_escalations_total`, `ai_cost_per_active_user_usd`).
3. **Stage 2 — Expanded Beta (`25%` -> `50%`):** Re-verify rollout health via `POST /api/v1/admin/analytics/rollouts` before each percentage step; halt immediately on any breach.
4. **Stage 3 — General Availability (`100%`):** Mark `status="completed"` only after all external/hardware sign-offs in Section 4 are resolved.

### Emergency Kill Switches (Instant Feature Flags / Admin Ops)
Toggle immediately via Admin UI or `PUT /api/v1/admin/feature-flags/{key}` (or env `VITAL_FEATURE_FLAG_<KEY>`):
- `telemetry_ingestion_enabled=false` — pause pseudonymous product telemetry ingestion.
- `wellbeing_pulse_enabled=false` — pause Wellbeing Pulse submissions.
- `staged_rollout_gate_enabled=true` — keep rollout halt enforcement active (do not disable in production).
- `notifications_global_kill_switch=true` — halt all outbound push/adaptive notifications.
- `billing_checkout=false`, `coach_payouts=false` — freeze marketplace checkouts and `T+7` settlements.

---

## 2. Latency Benchmarking & Distributed Load Verification

1. **CI Single-Node ASGI Smoke Benchmark (`scripts/ci/benchmark_api_latency.py`):**
   - Runs `alembic upgrade head` against an isolated temporary SQLite database and drives `>= 30` reads (`/healthz`, `/api/v1/users/me`, `/api/v1/nutrition/daily-summary`, `/api/v1/nutrition/hydration/today`, `/api/v1/workouts/today`) and `>= 20` writes (`/api/v1/nutrition/hydration/log`, `/api/v1/platform/telemetry/wellbeing-pulse`, `/api/v1/platform/telemetry/events`) via `httpx.ASGITransport`, asserting `p95_read_ms < 300` and `p95_write_ms < 500`.
   - **Scope Caveat:** Measures single-process Python ASGI + local SQLite only; does **not** model multi-replica PostgreSQL contention, connection pooling, or WAN TLS overhead.
2. **Staging Distributed Load Test (`k6/vital_load_test.js`) — `PENDING HARDWARE/EXTERNAL EXECUTION`:**
   - Run against an isolated staging cluster backed by PostgreSQL 16 + Redis (never production):
     ```bash
     BASE_URL=https://staging-api.example.com k6 run k6/vital_load_test.js
     ```
   - Enforces `read_latency: ["p(95)<300"]`, `write_latency: ["p(95)<500"]`, and `http_req_failed: ["rate<0.01"]`.

---

## 3. PostgreSQL 16 & Object Storage Backup, Restore & Migration Recovery Runbook

### A. Pre-Release Database Backup & Verification
1. Take a logical snapshot prior to every `alembic upgrade head` deployment:
   ```bash
   pg_dump "$VITAL_DATABASE_URL" --format=custom --no-owner --file="vital_pre_${RELEASE_TAG}.dump"
   ```
2. Verify continuous WAL / Point-in-Time Recovery (PITR) snapshots are active on managed PostgreSQL 16 with encrypted-at-rest volumes and >= 30-day retention (excluding DPDP-erased user PII from unredacted backups per retention policy).
3. Run schema migration and verify head:
   ```bash
   alembic upgrade head
   alembic current   # Expected: d9a3e5f1b208 (head)
   ```

### B. Restore Drill & Schema Rollback Procedure
1. **Isolated Restore Drill (Staging):**
   ```bash
   createdb vital_restore_drill
   pg_restore --dbname="$DRILL_DB_URL" --no-owner --exit-on-error "vital_pre_${RELEASE_TAG}.dump"
   alembic current
   ```
   Confirm row-count integrity across `users`, `ledger_entries` (balanced debits == credits), `telemetry_events`, `wellbeing_pulses`, and `release_rollouts`, plus run `pytest` smoke checks against the restored drill DB.
2. **Object Storage (`vital-evidence-private` & `vital-social-public`):**
   - Keep S3 bucket versioning enabled with separate IAM policies (`vital-evidence-private` strictly private; zero public ACLs).
   - Periodically verify `ObjectStorageService.list_keys()` + DPDP erasure deletion parity (`AccountDeletionJob.storage_objects_deleted`).
3. **Alembic Emergency Rollback (Only if Zero Destructive Data Written or Post-Restore):**
   - Downgrade single phase if required (`alembic downgrade c4f8a2d9e607` -> restores pre-Phase-10 schema cleanly) or restore pre-deployment `pg_dump`.

---

## 4. External & Hardware Pre-GA Sign-Off Ledger (`PENDING HARDWARE/EXTERNAL EXECUTION`)

| Sign-Off Item | Artifact / Reference | Current Status |
|---|---|---|
| **App Store Connect & TestFlight Submission** | `docs/release/apple-privacy-review-pack.md`, `apps/mobile/app.json`, `apps/mobile/eas.json` | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
| **Google Play Console Data Safety & Internal Track** | `docs/release/google-play-data-safety.md`, `apps/mobile/app.json`, `apps/mobile/eas.json` | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
| **Physical Device TalkBack / VoiceOver & Maestro E2E** | `docs/release/accessibility-audit-runbook.md`, `.maestro/01..05` | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
| **Staging Distributed Postgres `k6` Load Test** | `k6/vital_load_test.js` | **`PENDING HARDWARE/EXTERNAL EXECUTION`** |
| **External Third-Party Penetration Test** | `docs/security-masvs-asvs-phase9.md` | **`PENDING`** |
| **External Physician & Registered Dietitian Review** | `docs/clinical-review-signoff-phase2.md` | **`PENDING`** |
| **Chartered Accountant (CA) & Legal Counsel Tax / E-Commerce Rules Review** | `backend/app/core/billing_defaults.py` | **`PENDING`** |
