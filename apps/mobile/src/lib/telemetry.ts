import Constants from "expo-constants";
import * as Sentry from "@sentry/react-native";
import PostHog from "posthog-react-native";
import {
  dispatchFirstPartyTelemetry,
  sanitizeTelemetryProperties,
} from "@/src/lib/telemetryApi";

const SENSITIVE_KEY_PATTERN =
  /(token|authorization|cookie|password|secret|image|photo|base64|health|weight|waist|bmi|bmr|tdee|calories|protein|carbs|fat|meal|food|glucose|consent|email|phone|dob|date_of_birth)/i;

let analyticsConsentGranted = false;
let sentryInitialized = false;
let posthogClient: PostHog | null = null;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function scrubTelemetryValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[TRUNCATED]";
  if (Array.isArray(value)) {
    return value.map((item) => scrubTelemetryValue(item, depth + 1));
  }
  if (!isPlainRecord(value)) {
    return value;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, fieldVal] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = "[REDACTED]";
    } else {
      clean[key] = scrubTelemetryValue(fieldVal, depth + 1);
    }
  }
  return clean;
}

export function scrubSentryEvent<T extends Sentry.ErrorEvent>(event: T): T {
  const scrubbedExtra = event.extra
    ? (scrubTelemetryValue(event.extra) as Record<string, unknown>)
    : undefined;
  const scrubbedContexts = event.contexts
    ? (scrubTelemetryValue(event.contexts) as Sentry.ErrorEvent["contexts"])
    : undefined;
  const scrubbedHeaders = event.request?.headers
    ? (scrubTelemetryValue(event.request.headers) as Record<string, string>)
    : undefined;

  return {
    ...event,
    ...(scrubbedExtra ? { extra: scrubbedExtra } : {}),
    ...(scrubbedContexts ? { contexts: scrubbedContexts } : {}),
    ...(event.user
      ? { user: { id: event.user.id } }
      : {}),
    ...(event.request
      ? {
          request: {
            ...event.request,
            ...(scrubbedHeaders ? { headers: scrubbedHeaders } : {}),
            data: undefined,
            cookies: undefined,
          },
        }
      : {}),
    ...(event.breadcrumbs
      ? {
          breadcrumbs: event.breadcrumbs.map((crumb) => ({
            ...crumb,
            data: crumb.data
              ? (scrubTelemetryValue(crumb.data) as Record<string, unknown>)
              : undefined,
          })),
        }
      : {}),
  };
}

export function initTelemetry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  const isExpoGo = Constants.appOwnership === "expo";

  if (dsn && !sentryInitialized && !isExpoGo) {
    try {
      Sentry.init({
        dsn,
        enableNative: true,
        tracesSampleRate: 0.1,
        sendDefaultPii: false,
        beforeSend(event) {
          return scrubSentryEvent(event);
        },
      });
      sentryInitialized = true;
    } catch {
      // Safe fallback when native Sentry bridge is unavailable
      sentryInitialized = false;
    }
  }

  const posthogKey = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim();
  const posthogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com";
  if (posthogKey && !posthogClient) {
    try {
      posthogClient = new PostHog(posthogKey, {
        host: posthogHost,
        disabled: !analyticsConsentGranted,
      });
    } catch {
      posthogClient = null;
    }
  }
}

export function setTelemetryConsent(granted: boolean): void {
  analyticsConsentGranted = granted;
  if (!posthogClient) return;
  if (granted) {
    void posthogClient.optIn();
  } else {
    void posthogClient.optOut();
  }
}

export function isTelemetryConsentGranted(): boolean {
  return analyticsConsentGranted;
}

export function trackTelemetryEvent(
  eventName: string,
  properties?: Readonly<Record<string, unknown>>
): void {
  if (!analyticsConsentGranted) return;
  const safeProps = sanitizeTelemetryProperties(properties);
  if (posthogClient) {
    posthogClient.capture(
      eventName,
      safeProps as Record<string, string | number | boolean | null>
    );
  }
  void dispatchFirstPartyTelemetry(eventName, safeProps);
}

export function captureTelemetryError(error: unknown, context?: Readonly<Record<string, unknown>>): void {
  if (!sentryInitialized) return;
  const safeContext = context ? (scrubTelemetryValue(context) as Record<string, unknown>) : undefined;
  Sentry.captureException(error, safeContext ? { extra: safeContext } : undefined);
}
