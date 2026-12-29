import { isRecord } from "./problem";

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE = /(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

const SENSITIVE_AUDIT_KEYS = new Set([
  "access_token",
  "api_key",
  "authorization",
  "backup_codes",
  "bearer",
  "challenge",
  "credential_id",
  "email",
  "ip_address",
  "jwt",
  "mfa_challenge_token",
  "pan_number",
  "password",
  "password_hash",
  "phone",
  "private_key",
  "public_key",
  "refresh_token",
  "secret",
  "secret_encrypted",
  "step_up_token",
  "token",
  "totp_secret",
]);

export function scrubInlinePii(value: string): string {
  return value
    .replace(BEARER_RE, "Bearer [REDACTED_TOKEN]")
    .replace(JWT_RE, "[REDACTED_JWT]")
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(PHONE_RE, "[REDACTED_PHONE]");
}

function scrubAuditValue(value: unknown, keyName?: string): unknown {
  if (keyName && SENSITIVE_AUDIT_KEYS.has(keyName.toLowerCase())) {
    return "[REDACTED]";
  }
  if (typeof value === "string") {
    return scrubInlinePii(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubAuditValue(item));
  }
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = scrubAuditValue(v, k);
    }
    return out;
  }
  return value;
}

export function scrubAuditDetails(raw: unknown): Readonly<Record<string, unknown>> {
  if (!isRecord(raw)) {
    return {};
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[k] = scrubAuditValue(v, k);
  }
  return out;
}

export function sanitizeMaskedEmail(rawValue: string | null): string | null {
  if (!rawValue) {
    return null;
  }
  const trimmed = rawValue.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return null;
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.includes("*")) {
    return `${local}@${domain}`;
  }
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function sanitizeMaskedPhone(rawValue: string | null): string | null {
  if (!rawValue) {
    return null;
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("***")) {
    return trimmed;
  }
  return trimmed.length >= 4 ? `***${trimmed.slice(-4)}` : "***";
}
