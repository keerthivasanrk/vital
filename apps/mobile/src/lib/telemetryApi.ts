import Constants from "expo-constants";
import { vitalClient } from "@/src/lib/api";
import { i18n, resolveSupportedLocale } from "@/src/lib/i18n";

export const TELEMETRY_EVENT_NAME_RE = /^[a-z][a-z0-9]*_[a-z0-9_]+$/;

const FORBIDDEN_TELEMETRY_TOKENS = new Set([
  "weight", "weight_kg", "calories", "kcal", "protein", "carbs", "fat", "macros",
  "fibre", "fiber", "sugar", "sodium", "potassium", "body_fat", "waist", "height",
  "bmi", "bmr", "tdee", "meal", "food", "food_name", "dish", "recipe", "ingredient",
  "water_ml", "amount_ml", "hydration_ml", "glucose", "blood", "heart_rate", "sleep",
  "soreness", "stress", "rpe", "reps", "email", "phone", "mobile", "photo", "image",
  "base64", "password", "token", "authorization", "cookie", "secret", "notes", "note",
  "comment", "message", "free_text", "caption", "bio", "name", "display_name", "username",
  "user_id", "raw_user_id", "dob", "date_of_birth", "ip", "address", "location", "gps",
]);

const EMAIL_VALUE_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const DATA_URI_VALUE_RE = /(?:data:image\/|;base64,)/i;
const PHONE_VALUE_RE = /^\+?[0-9][0-9\s-]{8,15}[0-9]$/;
const MAX_TELEMETRY_DEPTH = 6;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isForbiddenTelemetryKey(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  if (!trimmed) return true;
  const snake = trimmed.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  if (FORBIDDEN_TELEMETRY_TOKENS.has(snake)) return true;
  const tokens = snake.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.some((tok) => FORBIDDEN_TELEMETRY_TOKENS.has(tok));
}

function isSensitiveScalarValue(value: unknown): boolean {
  if (typeof value !== "string") return false;
  return (
    EMAIL_VALUE_RE.test(value) ||
    DATA_URI_VALUE_RE.test(value) ||
    PHONE_VALUE_RE.test(value.trim())
  );
}

function sanitizeNestedValue(value: unknown, depth: number): unknown {
  if (depth > MAX_TELEMETRY_DEPTH || value === undefined || typeof value === "function") {
    return undefined;
  }
  if (isSensitiveScalarValue(value)) {
    return undefined;
  }
  if (Array.isArray(value)) {
    const cleanItems = value
      .map((item) => sanitizeNestedValue(item, depth + 1))
      .filter((item) => item !== undefined);
    return cleanItems;
  }
  if (!isPlainRecord(value)) {
    return typeof value === "number" && !Number.isFinite(value) ? undefined : value;
  }
  const cleanRecord: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (isForbiddenTelemetryKey(k)) continue;
    const cleaned = sanitizeNestedValue(v, depth + 1);
    if (cleaned !== undefined) {
      cleanRecord[k] = cleaned;
    }
  }
  return cleanRecord;
}

export function sanitizeTelemetryProperties(
  properties?: Readonly<Record<string, unknown>>
): Record<string, unknown> {
  if (!properties || !isPlainRecord(properties)) {
    return {};
  }
  const sanitized = sanitizeNestedValue(properties, 0);
  return isPlainRecord(sanitized) ? sanitized : {};
}

export async function dispatchFirstPartyTelemetry(
  eventName: string,
  cleanProperties: Readonly<Record<string, unknown>>
): Promise<void> {
  if (!TELEMETRY_EVENT_NAME_RE.test(eventName)) return;
  if (!vitalClient.getToken?.()) return;

  const appVersion = Constants.expoConfig?.version?.trim() || "1.0.0";
  const locale = resolveSupportedLocale(i18n.language);

  try {
    await vitalClient.ingestTelemetryEvent({
      event_name: eventName,
      app_version: appVersion,
      locale,
      properties: cleanProperties,
    });
  } catch {
    // Telemetry is strictly best-effort and must never disrupt user flows offline or on error
  }
}
