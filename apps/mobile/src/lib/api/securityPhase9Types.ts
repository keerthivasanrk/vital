import type { TokenPair } from "@/src/lib/api/authHealthTypes";

export type ExternalAuthProvider = "supabase" | "clerk" | "auth0" | "firebase" | "apple";
export type AuthProviderName = "local" | ExternalAuthProvider;
export type SessionPlatform = "android" | "ios" | "web" | "api";
export type AccountDeletionStatus = "none" | "scheduled" | "cancelled" | "completed";
export type DeletionReasonCode =
  | "no_longer_needed"
  | "privacy_preference"
  | "switching_app"
  | "other";

export interface MfaAwareLoginRequest {
  readonly email?: string;
  readonly phone?: string;
  readonly password: string;
  readonly totp_code?: string;
  readonly session_label?: string;
  readonly platform?: string;
}

export interface MfaChallengeResponse {
  readonly mfa_required: true;
  readonly mfa_challenge_token: string;
  readonly factors: readonly string[];
  readonly user_id: string;
  readonly role: string;
}

export type LoginOrMfaResponse = TokenPair | MfaChallengeResponse;

export interface MfaLoginVerifyRequest {
  readonly mfa_challenge_token: string;
  readonly code: string;
  readonly session_label?: string;
  readonly platform?: string;
}

export interface StepUpRequest {
  readonly password?: string;
  readonly code?: string;
  readonly purpose?: string;
}

export interface StepUpResponse {
  readonly step_up_token: string;
  readonly expires_in_seconds: number;
  readonly amr: string;
  readonly purpose: string;
}

export interface OtpRequestPayload {
  readonly channel: "email" | "phone";
  readonly identifier: string;
  readonly purpose?: "login" | "verify";
}

export interface OtpRequestResponse {
  readonly challenge_id: string;
  readonly channel: "email" | "phone";
  readonly masked_target: string;
  readonly expires_in_seconds: number;
  readonly dev_code?: string;
  readonly sandbox_code_preview?: string;
}

export interface OtpVerifyPayload {
  readonly challenge_id: string;
  readonly code: string;
  readonly session_label?: string;
  readonly platform?: string;
}

export interface OtpVerifyConfirmResponse {
  readonly verified: boolean;
  readonly channel: string;
  readonly identifier: string;
}

export interface ProviderExchangeRequest {
  readonly provider: ExternalAuthProvider;
  readonly id_token: string;
  readonly display_name?: string;
  readonly dpdp_health_consent?: boolean;
  readonly date_of_birth?: string;
  readonly issuer?: string;
  readonly audience?: string;
  readonly session_label?: string;
  readonly platform?: string;
}

export interface PasskeyRegisterOptionsRequest {
  readonly device_label?: string;
}

export interface PasskeyRegisterVerifyRequest {
  readonly challenge_id: string;
  readonly credential: Readonly<Record<string, unknown>> | string;
  readonly device_label?: string;
}

export interface PasskeyLoginOptionsRequest {
  readonly email?: string;
}

export interface PasskeyLoginVerifyRequest {
  readonly challenge_id: string;
  readonly credential: Readonly<Record<string, unknown>> | string;
  readonly session_label?: string;
  readonly platform?: string;
}

export interface PasskeyChallengeOptionsResponse {
  readonly challenge_id: string;
  readonly options: Readonly<Record<string, unknown>>;
}

export interface PasskeyItem {
  readonly id: string;
  readonly credential_id: string;
  readonly device_label: string;
  readonly sign_count: number;
  readonly aaguid: string | null;
  readonly transports: readonly string[];
  readonly last_used_at: string | null;
  readonly created_at: string;
}

export interface ActiveSessionItem {
  readonly id: string;
  readonly session_label: string;
  readonly platform: SessionPlatform | string;
  readonly ip_prefix: string | null;
  readonly is_current: boolean;
  readonly last_used_at: string | null;
  readonly created_at: string;
  readonly expires_at: string;
}

export interface TotpSetupResponse {
  readonly secret: string;
  readonly otpauth_uri: string;
  readonly issuer: string;
}

export interface TotpConfirmResponse {
  readonly enabled: boolean;
  readonly backup_codes: readonly string[];
  readonly backup_codes_remaining: number;
}

export interface TotpDisableRequest {
  readonly password?: string;
  readonly code?: string;
}

export interface BackupCodesRegenerateResponse {
  readonly backup_codes: readonly string[];
  readonly backup_codes_remaining: number;
}

export interface DpdpExportDataBundle {
  readonly user?: {
    readonly id: string;
    readonly email: string | null;
    readonly phone: string | null;
    readonly auth_provider?: AuthProviderName | string;
    readonly created_at: string;
  };
  readonly profile?: {
    readonly display_name: string | null;
    readonly country: string | null;
    readonly height_cm: number | null;
  } | null;
  readonly measurements_count: number;
  readonly meals_count: number;
  readonly workouts_count: number;
  readonly xp_transactions_count: number;
  readonly [section: string]: unknown;
}

export interface DpdpExportResponse {
  readonly export_job_id: string;
  readonly status: string;
  readonly export_format?: string;
  readonly file_storage_key?: string | null;
  readonly download_url?: string | null;
  readonly download_expires_at?: string | null;
  readonly completed_at?: string | null;
  readonly data?: DpdpExportDataBundle;
}

export interface DpdpExportJobStatusResponse {
  readonly export_job_id: string;
  readonly status: string;
  readonly export_format: string;
  readonly created_at: string;
  readonly completed_at: string | null;
  readonly download_expires_at: string | null;
  readonly download_url: string | null;
}

export interface DeletionScheduleRequest {
  readonly step_up_token?: string;
  readonly password?: string;
  readonly code?: string;
  readonly reason_code?: DeletionReasonCode | string;
}

export interface DeletionConfirmRequest {
  readonly step_up_token?: string;
  readonly password?: string;
  readonly code?: string;
  readonly reason_code?: DeletionReasonCode | string;
  readonly require_step_up?: boolean;
}

export interface AccountDeletionStatusResponse {
  readonly deletion_job_id: string | null;
  readonly status: AccountDeletionStatus | string;
  readonly scheduled_purge_at: string | null;
  readonly cancelled_at: string | null;
  readonly purged_at: string | null;
  readonly step_up_verified: boolean;
  readonly reason_code: string | null;
  readonly requested_at: string | null;
  readonly retention_notice: string;
}

export interface AccountDeletionConfirmResponse {
  readonly deletion_job_id: string;
  readonly status: string;
  readonly retention_notice?: string;
  readonly storage_objects_deleted?: number;
  readonly derived_records_purged?: number;
  readonly step_up_verified?: boolean;
  readonly purged_at?: string;
}
