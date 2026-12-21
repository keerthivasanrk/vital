import * as Sentry from "@sentry/nextjs";
import type { ErrorEvent, Exception } from "@sentry/nextjs";
import { isRecord } from "./problem";

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_PATTERN = /(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)/g;
const BEARER_TOKEN_PATTERN = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "proxy-authorization",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-csrf-token",
  "x-razorpay-signature",
]);

const SENSITIVE_KEYS = new Set([
  "access_token",
  "api_key",
  "authorization",
  "bearer",
  "bmi",
  "bmr_kcal",
  "body_fat_pct",
  "body_measurements",
  "calories",
  "carbs_g",
  "date_of_birth",
  "dob",
  "email",
  "fat_g",
  "fibre_g",
  "food",
  "foods",
  "health_metrics",
  "height_cm",
  "image",
  "image_base64",
  "ip_address",
  "jwt",
  "location_city",
  "meal",
  "meals",
  "measurements",
  "media",
  "password",
  "password_hash",
  "phone",
  "photo",
  "private_key",
  "protein_g",
  "refresh_token",
  "secret",
  "sig",
  "signature",
  "tdee_kcal",
  "token",
  "waist_cm",
  "weight_kg",
]);

let telemetryInitialized = false;

function scrubString(value: string): string {
  return value
    .replace(BEARER_TOKEN_PATTERN, "Bearer [REDACTED_TOKEN]")
    .replace(JWT_PATTERN, "[REDACTED_JWT]")
    .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replace(PHONE_PATTERN, "[REDACTED_PHONE]");
}

function scrubValue(value: unknown, keyName?: string): unknown {
  if (keyName && SENSITIVE_KEYS.has(keyName.toLowerCase())) {
    return "[REDACTED]";
  }
  if (typeof value === "string") {
    return scrubString(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item));
  }
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = scrubValue(v, k);
    }
    return out;
  }
  return value;
}

function scrubHeaders(headers: Readonly<Record<string, string>>): Record<string, string> {
  const scrubbed: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    scrubbed[k] = SENSITIVE_HEADERS.has(k.toLowerCase()) ? "[REDACTED]" : scrubString(v);
  }
  return scrubbed;
}

function scrubCookies(cookies: Readonly<Record<string, string>>): Record<string, string> {
  const scrubbed: Record<string, string> = {};
  for (const key of Object.keys(cookies)) {
    scrubbed[key] = "[REDACTED]";
  }
  return scrubbed;
}

function scrubQueryString(
  query: NonNullable<NonNullable<ErrorEvent["request"]>["query_string"]>
): NonNullable<NonNullable<ErrorEvent["request"]>["query_string"]> {
  if (typeof query === "string") {
    return scrubString(query);
  }
  if (Array.isArray(query)) {
    return query.map(([k, v]) => [
      k,
      SENSITIVE_KEYS.has(k.toLowerCase()) ? "[REDACTED]" : scrubString(v),
    ]);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(query)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? "[REDACTED]" : scrubString(v);
  }
  return out;
}

function scrubStringRecord(record: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    out[k] = scrubValue(v, k);
  }
  return out;
}

function scrubTags(
  tags: NonNullable<ErrorEvent["tags"]>
): NonNullable<ErrorEvent["tags"]> {
  const out: NonNullable<ErrorEvent["tags"]> = {};
  for (const [k, v] of Object.entries(tags)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "string") {
      out[k] = scrubString(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function scrubExceptionValue(exception: Exception): Exception {
  return {
    ...exception,
    ...(exception.value !== undefined ? { value: scrubString(exception.value) } : {}),
  };
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const nextEvent: ErrorEvent = { ...event };

  if (nextEvent.message) {
    nextEvent.message = scrubString(nextEvent.message);
  }

  if (nextEvent.exception?.values) {
    nextEvent.exception = {
      ...nextEvent.exception,
      values: nextEvent.exception.values.map(scrubExceptionValue),
    };
  }

  if (nextEvent.request) {
    nextEvent.request = {
      ...nextEvent.request,
      ...(nextEvent.request.url !== undefined ? { url: scrubString(nextEvent.request.url) } : {}),
      ...(nextEvent.request.headers ? { headers: scrubHeaders(nextEvent.request.headers) } : {}),
      ...(nextEvent.request.cookies ? { cookies: scrubCookies(nextEvent.request.cookies) } : {}),
      ...(nextEvent.request.data !== undefined ? { data: scrubValue(nextEvent.request.data) } : {}),
      ...(nextEvent.request.query_string !== undefined
        ? { query_string: scrubQueryString(nextEvent.request.query_string) }
        : {}),
    };
  }

  if (nextEvent.user) {
    nextEvent.user = nextEvent.user.id !== undefined ? { id: nextEvent.user.id } : {};
  }

  if (nextEvent.tags) {
    nextEvent.tags = scrubTags(nextEvent.tags);
  }

  if (nextEvent.extra) {
    nextEvent.extra = scrubStringRecord(nextEvent.extra);
  }

  if (nextEvent.breadcrumbs) {
    nextEvent.breadcrumbs = nextEvent.breadcrumbs.map((crumb) => ({
      ...crumb,
      ...(crumb.message ? { message: scrubString(crumb.message) } : {}),
      ...(crumb.data ? { data: scrubStringRecord(crumb.data) } : {}),
    }));
  }

  return nextEvent;
}

export function getConfiguredSentryDsn(): string | null {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN ?? process.env.SENTRY_DSN ?? "";
  const trimmed = dsn.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function initAdminTelemetry(): boolean {
  const dsn = getConfiguredSentryDsn();
  if (!dsn) {
    return false;
  }
  if (telemetryInitialized) {
    return true;
  }

  Sentry.init({
    dsn,
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0.0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });
  telemetryInitialized = true;
  return true;
}

export function reportAdminError(error: unknown, context?: Readonly<Record<string, string>>): void {
  if (!initAdminTelemetry()) {
    return;
  }
  Sentry.withScope((scope) => {
    if (context) {
      for (const [k, v] of Object.entries(context)) {
        const sanitized = SENSITIVE_KEYS.has(k.toLowerCase()) ? "[REDACTED]" : scrubString(v);
        scope.setTag(k, sanitized);
      }
    }
    Sentry.captureException(error);
  });
}
