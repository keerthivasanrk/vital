# VITAL — Apple App Store Privacy & Review Pack (`com.vital.health`)

**Target Binary:** `apps/mobile/app.json` (`VITAL`, slug `vital-health`, version `1.0.0`, iOS bundle ID `com.vital.health`, buildNumber `1`, `supportsTablet: false`)  
**EAS Submit Profile:** `apps/mobile/eas.json` (`submit.production.ios`: `bundleIdentifier: "com.vital.health"`, `language: "en-US"`)  
**Submission Status:** **`PENDING HARDWARE/EXTERNAL EXECUTION`** (App Store Connect upload, TestFlight review, Privacy Nutrition Label questionnaire filing, physical iOS device VoiceOver / Face ID EAS Dev Build verification, and Apple App Review remain pending external Apple Developer / physical device execution).

---

## 1. Verified `app.json` Info.plist & Privacy Manifest (`PrivacyInfo.xcprivacy`)

| Manifest / Info.plist Key | Configured Value (`apps/mobile/app.json`) | Code & Purpose Justification |
|---|---|---|
| `ios.infoPlist.ITSAppUsesNonExemptEncryption` | `false` | VITAL uses standard HTTPS/TLS and OS Keychain (`expo-secure-store`) / standard platform crypto only; no custom non-exempt encryption algorithms shipped in binary. |
| `ios.infoPlist.NSCameraUsageDescription` | `"VITAL uses the live in-app camera to log meals and capture verified activity check-ins."` | Used solely on user-initiated `camera-verify` captures; transient bytes are not persisted unless the user explicitly enables `save_evidence` (`photo_analysis` DPDP consent unticked by default). |
| `ios.infoPlist.NSHealthShareUsageDescription` | `"VITAL reads steps, workouts, and sleep summaries with your permission."` | Optional, unticked-by-default (`sensor_health_sync` DPDP consent); gated via `apps/mobile/src/lib/sensors/healthSyncBridge.ts` with safe Expo Go degradation. |
| `ios.infoPlist.NSFaceIDUsageDescription` | `"VITAL uses Face ID to protect local access to your personal health logs when Biometric App Lock is enabled."` | Optional user-enabled `BiometricLockGate` (`biometricBridge.ts`). Note: hardware-invalidated keystore keys & native FIDO2 `react-native-passkeys` require an EAS Dev Build (`NOT EXECUTED` in Expo Go). |
| `ios.privacyManifests.NSPrivacyTracking` | `false` | Zero cross-app / third-party ad tracking (`NSPrivacyTrackingDomains: []`). |
| `ios.privacyManifests.NSPrivacyAccessedAPITypes` | `UserDefaults` (`CA92.1`), `FileTimestamp` (`C617.1`), `DiskSpace` (`E174.1`) | Covers Expo / React Native / `expo-file-system` app-functionality storage metadata; zero third-party fingerprinting. |

---

## 2. App Store Guideline 4.8 (Authentication Parity) Disclosure

- `backend/app/core/flag_definitions.py`: `oauth_social_login = False`, `apple_signin_enabled = False`.
- VITAL uses **first-party Email, Phone & OTP / TOTP 2FA authentication only** (zero third-party Google/Facebook/X social sign-in buttons).
- `apps/mobile/src/components/auth/AuthFormPanel.tsx` displays `auth.apple48Disclosure`: *"First-party Email, Phone & OTP sign-in only · Tokens stored in hardware-backed SecureStore."*
- If third-party OAuth is ever enabled (`oauth_social_login=true`), Sign in with Apple (`apple_signin_enabled=true`, `backend/app/core/auth_provider.py` JWKS verifier) must be enabled simultaneously before App Store submission.

---

## 3. App Store Privacy Nutrition Label Mapping (Pre-Entry Reference)

| App Store Data Category | Collected? | Linked to User? | Used for Tracking? | VITAL Ground-Truth Scope & Controls |
|---|---|---|---|---|
| **Contact Info** (Email Address / Phone Number) | Yes (user-provided at registration/login) | Yes (account identity) | **No** | Stored for first-party auth, TOTP/OTP security, and DPDP export/erasure (`apps/mobile/app/auth.tsx`). |
| **Health & Fitness** (Body metrics, meals, hydration, sleep, workouts, readiness) | Yes (18+ user-entered or consented sync) | Yes (private by default) | **No** | Core `health_data_processing` consent required; `No-Numbers Mode` and `Hide Weight Trends` supported; strictly excluded from `telemetry_events`. |
| **User Content** (Meal/activity verification photos, Pulse posts, Inbox messages) | Yes (user-initiated) | Yes | **No** | Private evidence (`vital-evidence-private`) isolated from public social media (`vital-social-public`) via HMAC-signed URLs; zero facial embeddings collected. |
| **Identifiers & Usage / Diagnostics** (Pseudonymous analytics & crash diagnostics) | **Optional (Opt-In Only)** | **No** in `TelemetryEvent` (`pseudonymous_user_id` HMAC-SHA256) | **No** | Strictly gated behind unticked-by-default `analytics_telemetry` DPDP consent (`telemetry_service.py`, `telemetry.ts`); health/PII keys stripped (`sanitizeTelemetryProperties`, `scrubSentryEvent`); purged on DPDP account deletion (`erase_user_analytics_data`). |
| **Financial Info / Purchases** | Yes (only if enrolling in Plus/Pro/Coach offers) | Yes | **No** | Processed via configured billing rail (`BillingProvider`); statutory tax rows anonymized (`"deleted_user"`, `NULL` FKs) on DPDP erasure. |

---

## 4. Health & Wellness Claims / Non-Diagnostic Review Notes (Guideline 1.4.1 / 5.1.1)

1. **Adults 18+ Only:** Age gate enforced on client (`ageGate.ts`) and server (`minimum_adult_age = 18` in `register_user` / `update_profile`).
2. **Non-Diagnostic Wellness Positioning:** Every calculation (`vital-health-v2.0.0`) surfaces deterministic formulas, uncertainty ranges, and `WHO` / `ACSM` / `ICMR-NIN 2024` / `ISSN` citations (`/scientific-references`); `PAR-Q+` & `Conservative Mode` pause deficits and show clinical consultation notices; `VITA` escalations provide Tele-MANAS (`14416` / `1-800-891-4416`).
3. **In-App Account Deletion (Guideline 5.1.1(v)):** `apps/mobile/app/privacy-ledger.tsx` provides step-up verified 7-day cooling-off deletion and immediate permanent deletion (`DELETE /api/v1/privacy/account`), purging PII, storage objects, and pseudonymous analytics.

---

## 5. Pre-Submission Execution Checklist (`PENDING HARDWARE/EXTERNAL EXECUTION`)

- [x] `scripts/ci/check_release_readiness.py` verifies `app.json` PNG assets, `ITSAppUsesNonExemptEncryption=false`, `NSPrivacyTracking=false`, `CA92.1`/`C617.1`/`E174.1`, and `eas.json` profiles.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Build iOS production archive via `eas build --platform ios --profile production` and upload to App Store Connect.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Complete App Store Connect Privacy Nutrition Label & Age Rating (`18+` / medical/wellness disclaimer) questionnaires.
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Run physical iPhone TestFlight QA (VoiceOver, Dynamic Type 200%, Face ID EAS Dev Build biometric/passkey check, and in-app deletion verification).
- [ ] **PENDING HARDWARE/EXTERNAL EXECUTION:** Attach External Clinician Sign-Off (`docs/clinical-review-signoff-phase2.md`) and External Pentest Report (`docs/security-masvs-asvs-phase9.md`) before App Review release.
