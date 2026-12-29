import {
  parseAuditLogList,
  parseLoginOutcome,
  parseMaskedUsersList,
  parseSecurityComplianceSummary,
  parseUserMutationResult,
} from "./apiParsersPhase9";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";
import type {
  AdminLoginOutcome,
  AuditLogListResponse,
  AuditLogQuery,
  LoginTokenPair,
  MaskedSecurityUsersResponse,
  MaskedUsersQuery,
  RoleUpdateMutationResult,
  SecurityComplianceSummary,
  SuspendMutationResult,
  SuspendUserPayload,
  UnlockMutationResult,
  UnlockUserPayload,
  UpdateUserRolePayload,
} from "./phase9AdminTypes";
import { VitalAdminApiError } from "./problem";

function clampLimit(raw: number | undefined, fallback = 50, max = 200): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(max, Math.max(1, Math.floor(raw)));
}

export async function loginWithPasswordOrMfa(
  email: string,
  password: string
): Promise<AdminLoginOutcome> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/auth/login", {
      body: { email, password },
      signal,
    })
  );
  const parsed = parseLoginOutcome(data);
  if (!parsed) {
    throw new VitalAdminApiError(502, "Invalid Response", "Malformed login response from server.");
  }
  return parsed;
}

export async function completeAdminMfaLogin(
  mfaChallengeToken: string,
  code: string
): Promise<LoginTokenPair> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/auth/login/mfa", {
      body: {
        mfa_challenge_token: mfaChallengeToken.trim(),
        code: code.trim(),
      },
      signal,
    })
  );
  const parsed = parseLoginOutcome(data);
  if (!parsed || parsed.status !== "authenticated") {
    throw new VitalAdminApiError(502, "Invalid Response", "Malformed MFA login response from server.");
  }
  return parsed.tokens;
}

export async function listSecurityAuditLogs(
  token: string,
  params?: AuditLogQuery
): Promise<AuditLogListResponse> {
  const query: {
    action?: string;
    target_type?: string;
    actor_user_id?: string;
    limit: number;
  } = {
    limit: clampLimit(params?.limit, 50, 200),
  };
  if (params?.action?.trim()) {
    query.action = params.action.trim();
  }
  if (params?.target_type?.trim()) {
    query.target_type = params.target_type.trim();
  }
  if (params?.actor_user_id?.trim()) {
    query.actor_user_id = params.actor_user_id.trim();
  }
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/security/audit-logs", {
      params: { query },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseAuditLogList(data);
}

export async function listMaskedSecurityUsers(
  token: string,
  params?: MaskedUsersQuery
): Promise<MaskedSecurityUsersResponse> {
  const query: {
    query?: string;
    role?: string;
    limit: number;
  } = {
    limit: clampLimit(params?.limit, 50, 200),
  };
  if (params?.query?.trim()) {
    query.query = params.query.trim();
  }
  if (params?.role?.trim() && params.role.trim() !== "all") {
    query.role = params.role.trim();
  }
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/security/users", {
      params: { query },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseMaskedUsersList(data);
}

export async function updateSecurityUserRole(
  token: string,
  userId: string,
  payload: UpdateUserRolePayload
): Promise<RoleUpdateMutationResult> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/security/users/{user_id}/role", {
      params: { path: { user_id: userId.trim() } },
      body: {
        role: payload.role,
        note: payload.note.trim(),
      },
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseUserMutationResult(data);
  if (!parsed || parsed.kind !== "role_updated") {
    throw new VitalAdminApiError(502, "Invalid Response", "Malformed user role update response.");
  }
  return parsed;
}

export async function suspendSecurityUser(
  token: string,
  userId: string,
  payload: SuspendUserPayload
): Promise<SuspendMutationResult> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/security/users/{user_id}/suspend", {
      params: { path: { user_id: userId.trim() } },
      body: {
        suspended: payload.suspended,
        reason: payload.reason.trim(),
      },
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseUserMutationResult(data);
  if (!parsed || parsed.kind !== "suspension_updated") {
    throw new VitalAdminApiError(502, "Invalid Response", "Malformed user suspension response.");
  }
  return parsed;
}

export async function unlockSecurityUser(
  token: string,
  userId: string,
  payload?: UnlockUserPayload
): Promise<UnlockMutationResult> {
  const trimmedNote = payload?.note?.trim() ?? "";
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/security/users/{user_id}/unlock", {
      params: { path: { user_id: userId.trim() } },
      body: { note: trimmedNote || null },
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseUserMutationResult(data);
  if (!parsed || parsed.kind !== "lockout_unlocked") {
    throw new VitalAdminApiError(502, "Invalid Response", "Malformed user unlock response.");
  }
  return parsed;
}

export async function getSecurityComplianceSummary(
  token: string
): Promise<SecurityComplianceSummary> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/security/compliance-summary", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseSecurityComplianceSummary(data);
}

export const securityAdminApi = {
  loginWithPasswordOrMfa,
  completeAdminMfaLogin,
  listSecurityAuditLogs,
  listMaskedSecurityUsers,
  updateSecurityUserRole,
  suspendSecurityUser,
  unlockSecurityUser,
  getSecurityComplianceSummary,
} as const;
