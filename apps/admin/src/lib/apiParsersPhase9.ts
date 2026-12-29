import {
  extractEnvelopeItems,
  readBool,
  readNonNegInt,
  readOptStr,
  readStr,
  readStrArray,
} from "./apiParsersFinancePhase8";
import {
  DEFAULT_PENTEST_STATUS_NOTICE,
  type AdminLoginOutcome,
  type AuditLogEntry,
  type AuditLogListResponse,
  type MaskedSecurityUser,
  type MaskedSecurityUsersResponse,
  type SecurityComplianceSummary,
  type SecurityUserMutationResult,
} from "./phase9AdminTypes";
import {
  sanitizeMaskedEmail,
  sanitizeMaskedPhone,
  scrubAuditDetails,
  scrubInlinePii,
} from "./piiScrubberPhase9";
import { isRecord } from "./problem";

export function parseLoginOutcome(raw: unknown): AdminLoginOutcome | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (raw.mfa_required === true) {
    const challengeToken = readStr(raw, "mfa_challenge_token").trim();
    if (!challengeToken) {
      return null;
    }
    const factors = readStrArray(raw.factors);
    return {
      status: "mfa_required",
      mfa_required: true,
      mfa_challenge_token: challengeToken,
      factors: factors.length > 0 ? factors : ["totp", "backup_code"],
      user_id: readStr(raw, "user_id"),
      role: readStr(raw, "role", "user") || "user",
    };
  }
  const accessToken = readStr(raw, "access_token").trim();
  if (!accessToken) {
    return null;
  }
  return {
    status: "authenticated",
    mfa_required: false,
    tokens: {
      access_token: accessToken,
      refresh_token: readStr(raw, "refresh_token"),
      token_type: readStr(raw, "token_type", "bearer") || "bearer",
      user_id: readStr(raw, "user_id"),
      role: readStr(raw, "role", "user") || "user",
    },
  };
}

export function parseAuditLogEntry(raw: unknown): AuditLogEntry | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    actor_user_id: readOptStr(raw, "actor_user_id"),
    actor_email_masked: sanitizeMaskedEmail(readOptStr(raw, "actor_email_masked")),
    actor_role: readOptStr(raw, "actor_role"),
    action: readStr(raw, "action", "UNKNOWN") || "UNKNOWN",
    target_type: readStr(raw, "target_type", "unknown") || "unknown",
    target_id: readOptStr(raw, "target_id"),
    details: scrubAuditDetails(raw.details),
    created_at: readOptStr(raw, "created_at"),
  };
}

export function parseAuditLogList(raw: unknown): AuditLogListResponse {
  const rows = extractEnvelopeItems(raw);
  const items: AuditLogEntry[] = [];
  for (const row of rows) {
    const parsed = parseAuditLogEntry(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  const rawTotal = isRecord(raw) ? readNonNegInt(raw, "total", items.length) : items.length;
  return { items, total: Math.max(items.length, rawTotal) };
}

export function parseMaskedSecurityUser(raw: unknown): MaskedSecurityUser | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    email_masked: sanitizeMaskedEmail(readOptStr(raw, "email_masked")),
    phone_masked: sanitizeMaskedPhone(readOptStr(raw, "phone_masked")),
    display_name: scrubInlinePii(readStr(raw, "display_name")),
    role: readStr(raw, "role", "user") || "user",
    is_active: readBool(raw, "is_active", true),
    auth_provider: readStr(raw, "auth_provider", "local") || "local",
    two_factor_enabled: readBool(raw, "two_factor_enabled", false),
    passkeys_count: readNonNegInt(raw, "passkeys_count"),
    active_sessions_count: readNonNegInt(raw, "active_sessions_count"),
    failed_login_attempts: readNonNegInt(raw, "failed_login_attempts"),
    locked_until: readOptStr(raw, "locked_until"),
    last_login_at: readOptStr(raw, "last_login_at"),
    created_at: readOptStr(raw, "created_at"),
  };
}

export function parseMaskedUsersList(raw: unknown): MaskedSecurityUsersResponse {
  const rows = extractEnvelopeItems(raw);
  const items: MaskedSecurityUser[] = [];
  for (const row of rows) {
    const parsed = parseMaskedSecurityUser(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  const rawTotal = isRecord(raw) ? readNonNegInt(raw, "total", items.length) : items.length;
  return { items, total: Math.max(items.length, rawTotal) };
}

export function parseSecurityComplianceSummary(raw: unknown): SecurityComplianceSummary {
  const src = isRecord(raw) ? raw : {};
  const noticeRaw = readOptStr(src, "pentest_status_notice");
  return {
    auth_provider: readStr(src, "auth_provider", "local") || "local",
    rate_limit_enabled: readBool(src, "rate_limit_enabled", false),
    security_headers_enabled: readBool(src, "security_headers_enabled", false),
    field_encryption_active: readBool(src, "field_encryption_active", false),
    allow_ws_query_token: readBool(src, "allow_ws_query_token", false),
    require_admin_2fa: readBool(src, "require_admin_2fa", false),
    total_users: readNonNegInt(src, "total_users"),
    users_with_2fa: readNonNegInt(src, "users_with_2fa"),
    passkeys_registered: readNonNegInt(src, "passkeys_registered"),
    active_sessions_count: readNonNegInt(src, "active_sessions_count"),
    scheduled_deletions: readNonNegInt(src, "scheduled_deletions"),
    completed_deletions: readNonNegInt(src, "completed_deletions"),
    audit_logs_total: readNonNegInt(src, "audit_logs_total"),
    pending_external_pentest: readBool(src, "pending_external_pentest", true),
    pentest_status_notice: noticeRaw ? scrubInlinePii(noticeRaw) : DEFAULT_PENTEST_STATUS_NOTICE,
  };
}

export function parseUserMutationResult(raw: unknown): SecurityUserMutationResult | null {
  if (!isRecord(raw)) {
    return null;
  }
  const userId = readStr(raw, "user_id").trim();
  if (!userId) {
    return null;
  }
  if ("previous_role" in raw || (typeof raw.role === "string" && !("suspended" in raw) && !("unlocked" in raw))) {
    const role = readStr(raw, "role").trim();
    if (!role) {
      return null;
    }
    return {
      kind: "role_updated",
      user_id: userId,
      previous_role: readStr(raw, "previous_role"),
      role,
      note: scrubInlinePii(readStr(raw, "note")),
      updated_at: readOptStr(raw, "updated_at"),
    };
  }
  if ("suspended" in raw || "is_active" in raw) {
    const suspended = readBool(raw, "suspended", false);
    return {
      kind: "suspension_updated",
      user_id: userId,
      is_active: readBool(raw, "is_active", !suspended),
      suspended,
      revoked_sessions: readNonNegInt(raw, "revoked_sessions"),
      reason: scrubInlinePii(readStr(raw, "reason")),
    };
  }
  if ("unlocked" in raw || "failed_login_attempts" in raw) {
    return {
      kind: "lockout_unlocked",
      user_id: userId,
      failed_login_attempts: readNonNegInt(raw, "failed_login_attempts"),
      locked_until: readOptStr(raw, "locked_until"),
      unlocked: readBool(raw, "unlocked", true),
    };
  }
  return null;
}
