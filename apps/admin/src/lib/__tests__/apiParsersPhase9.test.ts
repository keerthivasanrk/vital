import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseAuditLogList,
  parseLoginOutcome,
  parseMaskedUsersList,
  parseSecurityComplianceSummary,
  parseUserMutationResult,
} from "../apiParsersPhase9";

describe("apiParsersPhase9", () => {
  it("parses login token pair vs mfa_required challenge and rejects malformed payloads", () => {
    const mfaOutcome = parseLoginOutcome({
      mfa_required: true,
      mfa_challenge_token: "mfa_tok_123456",
      factors: ["totp", "backup_code"],
      user_id: "adm-1",
      role: "admin",
    });
    assert.ok(mfaOutcome);
    assert.equal(mfaOutcome.status, "mfa_required");
    assert.equal(mfaOutcome.mfa_required, true);
    if (mfaOutcome.status === "mfa_required") {
      assert.equal(mfaOutcome.mfa_challenge_token, "mfa_tok_123456");
      assert.deepEqual(mfaOutcome.factors, ["totp", "backup_code"]);
      assert.equal(mfaOutcome.role, "admin");
    }

    const tokenOutcome = parseLoginOutcome({
      access_token: "jwt-access-123",
      refresh_token: "ref-123",
      token_type: "bearer",
      user_id: "adm-1",
      role: "admin",
    });
    assert.ok(tokenOutcome);
    assert.equal(tokenOutcome.status, "authenticated");
    assert.equal(tokenOutcome.mfa_required, false);
    if (tokenOutcome.status === "authenticated") {
      assert.equal(tokenOutcome.tokens.access_token, "jwt-access-123");
      assert.equal(tokenOutcome.tokens.refresh_token, "ref-123");
      assert.equal(tokenOutcome.tokens.role, "admin");
    }

    assert.equal(parseLoginOutcome({ mfa_required: true, mfa_challenge_token: "   " }), null);
    assert.equal(parseLoginOutcome({ access_token: "" }), null);
    assert.equal(parseLoginOutcome(null), null);
  });

  it("parses scrubbed AuditLog entries and redacts secrets or inline PII in details", () => {
    const result = parseAuditLogList({
      items: [
        {
          id: "aud-1",
          actor_user_id: "adm-1",
          actor_email_masked: "sec_admin@vital.in",
          actor_email: "sec_admin@vital.in",
          actor_role: "admin",
          action: "SECURITY_PROBE",
          target_type: "user",
          target_id: "u-9",
          details: {
            note: "Checked leak@vital.in and +919876543210",
            totp_secret: "JBSWY3DPEHPK3PXP",
            password: "raw-password",
            nested: {
              access_token: "secret-access",
              safe_flag: true,
            },
          },
          created_at: "2026-12-29T10:15:00Z",
        },
        { id: "   ", action: "INVALID" },
      ],
      total: 1,
    });

    assert.equal(result.total, 1);
    assert.equal(result.items.length, 1);
    const entry = result.items[0];
    assert.ok(entry);
    assert.equal(entry.actor_email_masked, "s***n@vital.in");
    assert.equal("actor_email" in entry, false);
    assert.equal(entry.details.totp_secret, "[REDACTED]");
    assert.equal(entry.details.password, "[REDACTED]");
    assert.equal(entry.details.note, "Checked [REDACTED_EMAIL] and [REDACTED_PHONE]");
    assert.deepEqual(entry.details.nested, { access_token: "[REDACTED]", safe_flag: true });
    assert.equal(entry.created_at, "2026-12-29T10:15:00Z");
  });

  it("parses masked security users and ensures raw emails, phones, and secrets stay absent", () => {
    const parsed = parseMaskedUsersList({
      items: [
        {
          id: "usr-1",
          email: "raw_secret@vital.in",
          phone: "+919988776655",
          password_hash: "$2b$12$abcdef",
          totp_secret: "SECRETBASE32",
          backup_codes: ["ABCD-1234"],
          email_masked: "raw_secret@vital.in",
          phone_masked: "+919988776655",
          display_name: "Target User leak@vital.in",
          role: "moderator",
          is_active: true,
          auth_provider: "local",
          two_factor_enabled: true,
          passkeys_count: 2,
          active_sessions_count: 3,
          failed_login_attempts: 1,
          locked_until: null,
          last_login_at: "2026-12-29T09:00:00Z",
          created_at: "2026-12-01T08:00:00Z",
        },
        {
          id: "usr-2",
          email: "only_raw_without_masked@vital.in",
          display_name: "Clean Member",
          role: "user",
          is_active: false,
        },
      ],
      total: 2,
    });

    assert.equal(parsed.total, 2);
    assert.equal(parsed.items.length, 2);

    const first = parsed.items[0];
    assert.ok(first);
    assert.equal(first.email_masked, "r***t@vital.in");
    assert.equal(first.phone_masked, "***6655");
    assert.equal(first.display_name, "Target User [REDACTED_EMAIL]");
    assert.equal(first.two_factor_enabled, true);
    assert.equal(first.passkeys_count, 2);
    assert.equal(first.active_sessions_count, 3);
    assert.equal("email" in first, false);
    assert.equal("phone" in first, false);
    assert.equal("password_hash" in first, false);
    assert.equal("totp_secret" in first, false);
    assert.equal("backup_codes" in first, false);

    const second = parsed.items[1];
    assert.ok(second);
    assert.equal(second.email_masked, null);
    assert.equal("email" in second, false);
    assert.equal(second.is_active, false);
  });

  it("parses OWASP ASVS / MASVS compliance summary including pentest banner", () => {
    const summary = parseSecurityComplianceSummary({
      auth_provider: "local",
      rate_limit_enabled: true,
      security_headers_enabled: true,
      field_encryption_active: true,
      allow_ws_query_token: false,
      require_admin_2fa: true,
      total_users: 42,
      users_with_2fa: 18,
      passkeys_registered: 7,
      active_sessions_count: 25,
      scheduled_deletions: 2,
      completed_deletions: 5,
      audit_logs_total: 120,
      pending_external_pentest: true,
      pentest_status_notice: "Automated controls active; external pentest pending.",
    });

    assert.equal(summary.auth_provider, "local");
    assert.equal(summary.rate_limit_enabled, true);
    assert.equal(summary.allow_ws_query_token, false);
    assert.equal(summary.require_admin_2fa, true);
    assert.equal(summary.total_users, 42);
    assert.equal(summary.users_with_2fa, 18);
    assert.equal(summary.passkeys_registered, 7);
    assert.equal(summary.scheduled_deletions, 2);
    assert.equal(summary.completed_deletions, 5);
    assert.equal(summary.pending_external_pentest, true);
    assert.equal(summary.pentest_status_notice, "Automated controls active; external pentest pending.");

    const fallback = parseSecurityComplianceSummary({ total_users: -4 });
    assert.equal(fallback.total_users, 0);
    assert.equal(fallback.pending_external_pentest, true);
    assert.ok(fallback.pentest_status_notice.includes("penetration testing"));
  });

  it("parses role, suspend, and unlock user mutation responses safely", () => {
    const roleRes = parseUserMutationResult({
      user_id: "u-1",
      previous_role: "user",
      role: "moderator",
      note: "Promoted after review by ops@vital.in",
      updated_at: "2026-12-29T12:00:00Z",
    });
    assert.deepEqual(roleRes, {
      kind: "role_updated",
      user_id: "u-1",
      previous_role: "user",
      role: "moderator",
      note: "Promoted after review by [REDACTED_EMAIL]",
      updated_at: "2026-12-29T12:00:00Z",
    });

    const suspRes = parseUserMutationResult({
      user_id: "u-1",
      is_active: false,
      suspended: true,
      revoked_sessions: 3,
      reason: "Abuse investigation",
    });
    assert.deepEqual(suspRes, {
      kind: "suspension_updated",
      user_id: "u-1",
      is_active: false,
      suspended: true,
      revoked_sessions: 3,
      reason: "Abuse investigation",
    });

    const unlockRes = parseUserMutationResult({
      user_id: "u-1",
      failed_login_attempts: 0,
      locked_until: null,
      unlocked: true,
    });
    assert.deepEqual(unlockRes, {
      kind: "lockout_unlocked",
      user_id: "u-1",
      failed_login_attempts: 0,
      locked_until: null,
      unlocked: true,
    });

    assert.equal(parseUserMutationResult({ user_id: "" }), null);
    assert.equal(parseUserMutationResult({ user_id: "u-1" }), null);
  });
});
