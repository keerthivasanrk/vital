import type {
  AccountDeletionStatus,
  AuthProviderName,
  DeletionReasonCode,
  SessionPlatform,
} from "@/src/lib/api/securityPhase9Types";

export type DpdpConsentType =
  | "health_data_processing"
  | "photo_analysis"
  | "ai_personalization"
  | "sensor_health_sync"
  | "analytics_telemetry"
  | "marketing_updates"
  | "coach_data_sharing";

export const DPDP_CONSENT_ORDER: readonly DpdpConsentType[] = [
  "health_data_processing",
  "photo_analysis",
  "ai_personalization",
  "sensor_health_sync",
  "analytics_telemetry",
  "marketing_updates",
  "coach_data_sharing",
] as const;

export const DPDP_CONSENT_TITLES: Readonly<Record<DpdpConsentType, string>> = {
  health_data_processing: "Health Data Processing (DPDP)",
  photo_analysis: "Camera & Photo Verification",
  ai_personalization: "VITA AI Personalization",
  sensor_health_sync: "Health Connect / Sensor Sync",
  analytics_telemetry: "Privacy-Safe Diagnostics",
  marketing_updates: "Product & Community Updates",
  coach_data_sharing: "Coach Data Sharing (Coach Pass)",
};

export const DPDP_CONSENT_DESCRIPTIONS: Readonly<Record<DpdpConsentType, string>> = {
  health_data_processing:
    "Core measurements, nutrition logs, workouts, and safety-checked targets stored privately for your plan.",
  photo_analysis:
    "Private meal scans and activity proof captures stored in isolated private evidence storage.",
  ai_personalization:
    "Allows VITA to tailor guidance using your confirmed preferences. Deterministic local guidance stays active either way.",
  sensor_health_sync:
    "Optional activity, sleep, and workout sync from Health Connect or Apple Health.",
  analytics_telemetry:
    "Crash and performance diagnostics with personal health fields scrubbed before sending.",
  marketing_updates:
    "Occasional product notes and community highlights. Always optional and unticked by default.",
  coach_data_sharing:
    "Permits sharing selected scopes with a verified coach only when you grant an explicit Coach Pass.",
};

export const DELETION_STATUS_LABELS: Readonly<Record<AccountDeletionStatus, string>> = {
  none: "No Pending Deletion",
  scheduled: "Scheduled (Cooling-Off Active)",
  cancelled: "Cancelled — Account Active",
  completed: "Completed",
};

export const DELETION_REASON_LABELS: Readonly<Record<DeletionReasonCode, string>> = {
  no_longer_needed: "No longer needed",
  privacy_preference: "Privacy preference",
  switching_app: "Using another app",
  other: "Other reason",
};

export const EXPORT_JOB_STATUS_LABELS: Readonly<Record<string, string>> = {
  completed: "Ready to Share",
  pending: "Preparing Archive",
  processing: "Compiling Archive",
  failed: "Could Not Complete",
};

export const SESSION_PLATFORM_LABELS: Readonly<Record<SessionPlatform, string>> = {
  android: "Android",
  ios: "iOS",
  web: "Web",
  api: "API Client",
};

export const AUTH_PROVIDER_LABELS: Readonly<Record<AuthProviderName, string>> = {
  local: "Email & Password",
  supabase: "Supabase",
  clerk: "Clerk",
  auth0: "Auth0",
  firebase: "Firebase",
  apple: "Sign in with Apple",
};

function createPhase9Formatter(
  labels: Readonly<Record<string, string>>,
  fallbackPrefix?: string
): (value: string) => string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(labels)) {
    map.set(k, v);
    map.set(k.toLowerCase(), v);
  }
  return (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) return "";
    const matched = map.get(trimmed) ?? map.get(trimmed.toLowerCase());
    if (matched) return matched;
    if (fallbackPrefix) return fallbackPrefix;
    return trimmed.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };
}

export const formatDpdpConsentTitle = createPhase9Formatter(DPDP_CONSENT_TITLES);
export const formatDpdpConsentDescription = createPhase9Formatter(
  DPDP_CONSENT_DESCRIPTIONS,
  "Optional DPDP data processing consent that you can adjust anytime."
);
export const formatDeletionStatus = createPhase9Formatter(DELETION_STATUS_LABELS);
export const formatDeletionReasonCode = createPhase9Formatter(DELETION_REASON_LABELS);
export const formatExportJobStatus = createPhase9Formatter(EXPORT_JOB_STATUS_LABELS);
export const formatSessionPlatform = createPhase9Formatter(SESSION_PLATFORM_LABELS);
export const formatAuthProvider = createPhase9Formatter(AUTH_PROVIDER_LABELS);
