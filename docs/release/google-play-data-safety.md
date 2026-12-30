# VITAL — Google Play Data Safety & Health Declaration (`com.vital.health`)

**Target Package:** `apps/mobile/app.json` (`com.vital.health`, `versionCode: 1`)  
**EAS Submit Profile:** `apps/mobile/eas.json` (`submit.production.android`: `track: "internal"`, `releaseStatus: "draft"`)  
**Submission Status:** **`PENDING HARDWARE/EXTERNAL EXECUTION`** (Google Play Console Data Safety submission, Health Apps / Health Connect declaration review, Play Integrity validation, physical Android TalkBack QA, and internal/closed track rollout remain pending external Google Play Console / physical device execution).

---

## 1. Declared Android Permissions (`apps/mobile/app.json`)

| Android Permission | Purpose & User Control | Consent & Privacy Boundary |
|---|---|---|
| `CAMERA` | Live in-app meal logging and optional workout/hydration capture (`/camera-verify`). | Requested only when user opens camera flow; `photo_analysis` DPDP consent starts `false`; transient images disposed unless saved. |
| `USE_BIOMETRIC` / `USE_FINGERPRINT` | Optional Biometric App Lock (`BiometricLockGate`). | Disabled by default; hardware-backed keystore invalidation & native FIDO2 `react-native-passkeys` require an EAS Dev Build (`NOT EXECUTED` in Expo Go). |
| `android.permission.health.READ_STEPS` | Optional step count import via Android Health Connect. | Gated behind unticked-by-default `sensor_health_sync` DPDP consent (`healthSyncBridge.ts`); requires EAS Dev Build (`StoreClient` uses safe manual fallback). |
| `android.permission.health.READ_EXERCISE` | Optional workout summary import via Android Health Connect. | Gated behind unticked-by-default `sensor_health_sync` DPDP consent; never sold or used for ads. |

---

## 2. Google Play Data Safety Form Mapping

| Data Safety Section | VITAL Declaration | Implementation Evidence |
|---|---|---|
| **Data Encryption in Transit** | **Yes** — All API/WebSocket traffic uses HTTPS/WSS (`Strict-Transport-Security` in prod, `allow_ws_query_token=false` configurable). | `backend/app/core/security_headers.py`, `backend/app/main.py` |
| **Data Encryption at Rest & Token Storage** | **Yes** — OS Keychain/EncryptedSharedPreferences (`expo-secure-store`) on client; `HKDF-SHA256` + `Fernet` AEAD for TOTP secrets, `PBKDF2-HMAC-SHA256` passwords, SHA-256 hashed refresh/OTP challenges on server. | `backend/app/core/encryption.py`, `backend/app/core/security.py`, `apps/mobile/src/context/AuthContext.tsx` |
| **Account Deletion Support** | **Yes (In-App + Web/Support Path)** — 7-day cooling-off scheduled deletion or immediate deletion in `/privacy-ledger`, cascading across primary DB, private/social storage, and pseudonymous analytics (`erase_user_analytics_data`). | `apps/mobile/app/privacy-ledger.tsx`, `backend/app/modules/platform/dpdp_erasure*.py` |
| **Personal Info (Email / Phone / Name)** | Collected (optional for account creation & auth); **Not shared** with third parties; **Not used for advertising**. | `backend/app/modules/identity/models.py` |
| **Health and Fitness (Metrics, Meals, Hydration, Workouts, Sleep, Wellbeing Pulse)** | Collected with explicit `health_data_processing` DPDP consent; optional `WellbeingPulse` & `analytics_telemetry` consent unticked by default; private by default (`show_on_leaderboards=false`). | `backend/app/modules/identity/consents.py`, `backend/app/modules/platform/telemetry_service.py` |
| **Photos and Videos** | User-initiated meal/activity captures & Pulse clips; private bucket (`vital-evidence-private`) isolated from public social bucket (`vital-social-public`) with HMAC-signed URLs. | `backend/app/core/storage.py` |
| **App Activity & Diagnostics (`TelemetryEvent` / Sentry)** | **Optional only** (requires explicit opt-in `analytics_telemetry` DPDP consent); health/PII keys stripped (`FORBIDDEN_TELEMETRY_KEYS`, `scrubSentryEvent`); pseudonymous HMAC-SHA256 `pseudonymous_user_id` (`180`-day retention). | `backend/app/modules/platform/telemetry_service.py`, `apps/mobile/src/lib/telemetry.ts` |
| **Third-Party Sharing** | **Zero ad/broker sharing.** Optional Sentry/PostHog SDKs stay disabled without env keys and consent (`setTelemetryConsent(false)` default); payment/billing rails process checkout only when initiated. | `apps/mobile/src/lib/telemetry.ts`, `backend/app/core/billing_provider.py` |

---

## 3. Google Play Health Apps, India DPDP Act 2023 & IT Rules 2021 Compliance

- **Health Apps Category Declaration:** VITAL provides non-diagnostic fitness, nutrition, hydration, and recovery education for **adults 18+ only** (`minimum_adult_age = 18`), anchored to `WHO`, `ACSM`, `ICMR-NIN 2024`, and `ISSN`.
- **India IT Rules 2021 & Consumer Protection (E-Commerce) Rules 2020:** Statutory Grievance Officer (`VITAL_GRIEVANCE_OFFICER_*`) and 24h/15d moderation appeal SLAs are surfaced in `/moderation-status` and `/coaches/[id]`.
- **India Billing & Tax Disclosure:** Marketplace checkout defaults to `VITAL_BILLING_PROVIDER=sandbox` (blocked in production) until Chartered Accountant (CA) & Legal Counsel verify GST (`18%` `SAC 999293`), CGST Sec 52 TCS (`0.50%`), Sec 194-O / Sec 206AA TDS, and `T+7` payout settlement before enabling live production payouts.

---

## 4. Pre-Submission Execution Checklist (`PENDING HARDWARE/EXTERNAL EXECUTION`)

- [x] `apps/mobile/app.json` declares minimal Android permissions + `#0A1017` adaptive icon, validated by `scripts/ci/check_release_readiness.py`.
- [x] `apps/mobile/eas.json` targets `internal` track with `releaseStatus: "draft"` and zero committed secrets.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Build Android AAB via `eas build --platform android --profile production` and upload draft to Google Play Console Internal Testing.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Submit Google Play Data Safety, Health Apps Declaration, and Health Connect (`READ_STEPS`, `READ_EXERCISE`) review forms in Play Console.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Verify Play Integrity (`UserDevice.integrity_verified`) and physical Android TalkBack + 200% font-scale QA across all 5 Maestro flows.
