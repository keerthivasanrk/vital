import type {
  AccountCentreResponse,
  AccountDeletionConfirmResponse,
  AccountDeletionStatusResponse,
  ActiveSessionItem,
  ConsentRecord,
  DpdpExportResponse,
  PasskeyItem,
  TotpConfirmResponse,
  TotpSetupResponse,
} from "@/src/lib/api";

export const SAMPLE_7_DPDP_CONSENTS: readonly ConsentRecord[] = [
  {
    consent_type: "health_data_processing",
    policy_version: "2025.1",
    granted: true,
    required: true,
    granted_at: "2026-12-01T08:00:00Z",
    revoked_at: null,
  },
  {
    consent_type: "photo_analysis",
    policy_version: "2025.1",
    granted: true,
    required: false,
    granted_at: "2026-12-02T09:30:00Z",
    revoked_at: null,
  },
  {
    consent_type: "ai_personalization",
    policy_version: "2025.1",
    granted: false,
    required: false,
    granted_at: null,
    revoked_at: null,
  },
  {
    consent_type: "sensor_health_sync",
    policy_version: "2025.1",
    granted: false,
    required: false,
    granted_at: null,
    revoked_at: null,
  },
  {
    consent_type: "analytics_telemetry",
    policy_version: "2025.1",
    granted: false,
    required: false,
    granted_at: null,
    revoked_at: null,
  },
  {
    consent_type: "marketing_updates",
    policy_version: "2025.1",
    granted: false,
    required: false,
    granted_at: null,
    revoked_at: null,
  },
  {
    consent_type: "coach_data_sharing",
    policy_version: "2025.1",
    granted: false,
    required: false,
    granted_at: null,
    revoked_at: null,
  },
];

export const SAMPLE_DPDP_EXPORT: DpdpExportResponse = {
  export_job_id: "exp-job-9001",
  status: "completed",
  export_format: "json_csv",
  download_expires_at: "2026-12-31T12:00:00Z",
  completed_at: "2026-12-29T12:00:00Z",
  data: {
    user: { id: "u-1", email: "meera@vital.in", phone: null, auth_provider: "local", created_at: "2026-01-01T00:00:00Z" },
    profile: { display_name: "Meera Rao", country: "IN", height_cm: 164 },
    measurements_count: 12,
    meals_count: 45,
    workouts_count: 18,
    xp_transactions_count: 34,
  },
};

export const SAMPLE_DELETION_NONE: AccountDeletionStatusResponse = {
  deletion_job_id: null,
  status: "none",
  scheduled_purge_at: null,
  cancelled_at: null,
  purged_at: null,
  step_up_verified: false,
  reason_code: null,
  requested_at: null,
  retention_notice:
    "Statutory financial, GST/TCS, TDS Sec 194-O, invoice, payout, and double-entry ledger records are retained in anonymized form ('deleted_user').",
};

export const SAMPLE_DELETION_SCHEDULED: AccountDeletionStatusResponse = {
  ...SAMPLE_DELETION_NONE,
  deletion_job_id: "del-job-101",
  status: "scheduled",
  scheduled_purge_at: "2027-01-12T10:00:00Z",
  step_up_verified: true,
  reason_code: "privacy_preference",
  requested_at: "2026-12-29T10:00:00Z",
};

export const SAMPLE_DELETION_CANCELLED: AccountDeletionStatusResponse = {
  ...SAMPLE_DELETION_SCHEDULED,
  status: "cancelled",
  cancelled_at: "2026-12-29T11:00:00Z",
};

export const SAMPLE_DELETION_CONFIRMED: AccountDeletionConfirmResponse = {
  deletion_job_id: "del-job-102",
  status: "completed",
  step_up_verified: true,
  storage_objects_deleted: 4,
  derived_records_purged: 9,
  retention_notice: SAMPLE_DELETION_NONE.retention_notice,
  purged_at: "2026-12-29T12:30:00Z",
};

export const SAMPLE_ACCOUNT_CENTRE: AccountCentreResponse = {
  account: {
    user_id: "u-1",
    email: "meera@vital.in",
    phone: null,
    username: "meera",
    display_name: "Meera Rao",
  },
  settings: {
    default_post_visibility: "friends",
    allow_friend_requests: true,
    show_on_leaderboards: false,
    units_system: "metric",
    is_private_account: false,
    allow_messages_from: "chasers",
    theme_preference: "dark",
    two_factor_enabled: false,
    reduced_motion: false,
  },
  security: { active_sessions_count: 2, sessions: [] },
  consents: [],
};

export const SAMPLE_SESSIONS: readonly ActiveSessionItem[] = [
  {
    id: "sess-current",
    session_label: "Pixel 9 · Expo Go",
    platform: "android",
    ip_prefix: "49.36.12.*",
    is_current: true,
    last_used_at: "2026-12-29T12:00:00Z",
    created_at: "2026-12-20T09:00:00Z",
    expires_at: "2027-01-20T09:00:00Z",
  },
  {
    id: "sess-other",
    session_label: "Chrome · Linux Desktop",
    platform: "web",
    ip_prefix: "103.21.44.*",
    is_current: false,
    last_used_at: "2026-12-28T16:45:00Z",
    created_at: "2026-12-18T11:00:00Z",
    expires_at: "2027-01-18T11:00:00Z",
  },
];

export const SAMPLE_PASSKEYS: readonly PasskeyItem[] = [
  {
    id: "pk-1",
    credential_id: "cred-b64-001",
    device_label: "Meera iCloud Keychain",
    sign_count: 3,
    aaguid: "00000000-0000-0000-0000-000000000000",
    transports: ["internal", "hybrid"],
    last_used_at: "2026-12-27T08:15:00Z",
    created_at: "2026-12-10T07:00:00Z",
  },
];

export const SAMPLE_TOTP_SETUP: TotpSetupResponse = {
  secret: "JBSWY3DPEHPK3PXP",
  otpauth_uri: "otpauth://totp/VITAL:meera@vital.in?secret=JBSWY3DPEHPK3PXP&issuer=VITAL",
  issuer: "VITAL",
};

export const SAMPLE_TOTP_CONFIRM: TotpConfirmResponse = {
  enabled: true,
  backup_codes_remaining: 8,
  backup_codes: [
    "ABCD-1111", "EFGH-2222", "IJKL-3333", "MNOP-4444",
    "QRST-5555", "UVWX-6666", "YZ12-7777", "3456-8888",
  ],
};
