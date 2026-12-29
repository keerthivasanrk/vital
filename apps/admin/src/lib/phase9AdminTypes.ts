export const USER_ROLE_OPTIONS = [
  "user",
  "moderator",
  "admin",
  "coach",
  "verified_coach",
] as const;

export type UserRoleOption = (typeof USER_ROLE_OPTIONS)[number];

export const DEFAULT_PENTEST_STATUS_NOTICE =
  "Automated OWASP ASVS 5.0 and MASVS v2 security controls are active; external third-party penetration testing and formal security sign-off remain pending prior to general availability." as const;

export interface LoginTokenPair {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly token_type: string;
  readonly user_id: string;
  readonly role: string;
}

export interface PendingMfaChallenge {
  readonly mfa_challenge_token: string;
  readonly factors: readonly string[];
  readonly user_id: string;
  readonly role: string;
}

export type AdminLoginOutcome =
  | {
      readonly status: "authenticated";
      readonly mfa_required: false;
      readonly tokens: LoginTokenPair;
    }
  | ({
      readonly status: "mfa_required";
      readonly mfa_required: true;
    } & PendingMfaChallenge);

export interface AuditLogEntry {
  readonly id: string;
  readonly actor_user_id: string | null;
  readonly actor_email_masked: string | null;
  readonly actor_role: string | null;
  readonly action: string;
  readonly target_type: string;
  readonly target_id: string | null;
  readonly details: Readonly<Record<string, unknown>>;
  readonly created_at: string | null;
}

export interface AuditLogListResponse {
  readonly items: readonly AuditLogEntry[];
  readonly total: number;
}

export interface AuditLogQuery {
  readonly action?: string;
  readonly target_type?: string;
  readonly actor_user_id?: string;
  readonly limit?: number;
}

export interface MaskedSecurityUser {
  readonly id: string;
  readonly email_masked: string | null;
  readonly phone_masked: string | null;
  readonly display_name: string;
  readonly role: string;
  readonly is_active: boolean;
  readonly auth_provider: string;
  readonly two_factor_enabled: boolean;
  readonly passkeys_count: number;
  readonly active_sessions_count: number;
  readonly failed_login_attempts: number;
  readonly locked_until: string | null;
  readonly last_login_at: string | null;
  readonly created_at: string | null;
}

export interface MaskedSecurityUsersResponse {
  readonly items: readonly MaskedSecurityUser[];
  readonly total: number;
}

export interface MaskedUsersQuery {
  readonly query?: string;
  readonly role?: string;
  readonly limit?: number;
}

export interface SecurityComplianceSummary {
  readonly auth_provider: string;
  readonly rate_limit_enabled: boolean;
  readonly security_headers_enabled: boolean;
  readonly field_encryption_active: boolean;
  readonly allow_ws_query_token: boolean;
  readonly require_admin_2fa: boolean;
  readonly total_users: number;
  readonly users_with_2fa: number;
  readonly passkeys_registered: number;
  readonly active_sessions_count: number;
  readonly scheduled_deletions: number;
  readonly completed_deletions: number;
  readonly audit_logs_total: number;
  readonly pending_external_pentest: boolean;
  readonly pentest_status_notice: string;
}

export interface UpdateUserRolePayload {
  readonly role: UserRoleOption;
  readonly note: string;
}

export interface SuspendUserPayload {
  readonly suspended: boolean;
  readonly reason: string;
}

export interface UnlockUserPayload {
  readonly note?: string | null;
}

export interface RoleUpdateMutationResult {
  readonly kind: "role_updated";
  readonly user_id: string;
  readonly previous_role: string;
  readonly role: string;
  readonly note: string;
  readonly updated_at: string | null;
}

export interface SuspendMutationResult {
  readonly kind: "suspension_updated";
  readonly user_id: string;
  readonly is_active: boolean;
  readonly suspended: boolean;
  readonly revoked_sessions: number;
  readonly reason: string;
}

export interface UnlockMutationResult {
  readonly kind: "lockout_unlocked";
  readonly user_id: string;
  readonly failed_login_attempts: number;
  readonly locked_until: string | null;
  readonly unlocked: boolean;
}

export type SecurityUserMutationResult =
  | RoleUpdateMutationResult
  | SuspendMutationResult
  | UnlockMutationResult;
