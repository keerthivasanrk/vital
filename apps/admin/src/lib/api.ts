import createClient from "openapi-fetch";
import type { paths } from "./api-generated";
import {
  parseAIMetrics,
  parseAdminOverview,
  parseEvidenceDetail,
  parseEvidenceReviews,
  parseFeatureFlags,
  parseModerationReports,
  type AIMetrics,
  type AdminOverview,
  type AdminSessionUser,
  type EvidenceDetail,
  type EvidenceReviewItem,
  type FeatureFlagItem,
  type LoginTokenPair,
  type ModerationReport,
} from "./api-parsers";
import { VitalAdminApiError, toVitalAdminApiError } from "./problem";

export const API_BASE: string = (
  process.env.NEXT_PUBLIC_VITAL_API_URL ?? "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

export const API_ORIGIN: string = API_BASE.replace(/\/api\/v1$/, "").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 15_000;

const apiClient = createClient<paths>({
  baseUrl: API_ORIGIN,
  cache: "no-store",
});

export type {
  AIMetrics,
  AdminOverview,
  AdminSessionUser,
  EvidenceDetail,
  EvidenceReviewItem,
  FeatureFlagItem,
  LoginTokenPair,
  ModerationReport,
} from "./api-parsers";
export { VitalAdminApiError } from "./problem";

function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isAbortLikeError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  return err instanceof Error && err.name === "AbortError";
}

async function runWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<{
    readonly data?: T;
    readonly error?: unknown;
    readonly response: Response;
  }>
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const result = await operation(controller.signal);
    if (!result.response.ok || result.error !== undefined || result.data === undefined) {
      throw toVitalAdminApiError(result.error, result.response.status, result.response.statusText);
    }
    return result.data;
  } catch (err) {
    if (err instanceof VitalAdminApiError) {
      throw err;
    }
    if (isAbortLikeError(err)) {
      throw new VitalAdminApiError(
        408,
        "Request Timeout",
        "Request timed out after 15 seconds.",
        "https://vital.health/errors/request_timeout"
      );
    }
    if (err instanceof Error) {
      throw new VitalAdminApiError(
        0,
        "Network Error",
        err.message || "Unable to reach VITAL API server.",
        "https://vital.health/errors/network_error"
      );
    }
    throw new VitalAdminApiError(0, "Network Error", "Unable to reach VITAL API server.");
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function loginWithPassword(email: string, password: string): Promise<LoginTokenPair> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/auth/login", {
      body: { email, password },
      signal,
    })
  );
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_type: data.token_type,
    user_id: data.user_id,
    role: data.role,
  };
}

export async function getCurrentUser(token: string): Promise<AdminSessionUser> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/users/me", {
      headers: authHeaders(token),
      signal,
    })
  );
  return {
    id: data.id,
    email: data.email,
    display_name: data.display_name,
    role: data.role,
  };
}

export async function getAdminOverview(token: string): Promise<AdminOverview> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/overview", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseAdminOverview(data);
}

export async function getAiMetrics(token: string): Promise<AIMetrics> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/ai-metrics", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseAIMetrics(data);
}

export async function getEvidenceReviewQueue(token: string): Promise<readonly EvidenceReviewItem[]> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/verification/reviews", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseEvidenceReviews(data);
}

export async function getEvidenceDetails(token: string, evidenceId: string): Promise<EvidenceDetail> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/verification/{evidence_id}/status", {
      params: { path: { evidence_id: evidenceId } },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseEvidenceDetail(data);
}

export async function reviewEvidence(
  token: string,
  evidenceId: string,
  decision: "evidence_accepted" | "rejected",
  reason: string
): Promise<void> {
  await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/verification/{evidence_id}/review", {
      params: { path: { evidence_id: evidenceId } },
      body: { decision, reason },
      headers: authHeaders(token),
      signal,
    })
  );
}

export async function getModerationReports(token: string): Promise<readonly ModerationReport[]> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/moderation/reports", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseModerationReports(data);
}

export async function hideReportedPost(token: string, reportId: string): Promise<void> {
  await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/moderation/reports/{report_id}/hide-post", {
      params: { path: { report_id: reportId } },
      headers: authHeaders(token),
      signal,
    })
  );
}

export async function getFeatureFlags(token?: string): Promise<readonly FeatureFlagItem[]> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/platform/feature-flags", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseFeatureFlags(data);
}

export async function updateFeatureFlag(
  token: string,
  key: string,
  enabled: boolean,
  description?: string
): Promise<void> {
  await runWithTimeout((signal) =>
    apiClient.PUT("/api/v1/admin/feature-flags/{key}", {
      params: { path: { key } },
      body: { enabled, description: description ?? null },
      headers: authHeaders(token),
      signal,
    })
  );
}

export function resolveMediaUrl(signedMediaUrl: string | null): string | null {
  if (!signedMediaUrl) {
    return null;
  }
  const trimmed = signedMediaUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return `${API_ORIGIN}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch (err) {
    if (err instanceof TypeError) {
      return null;
    }
    throw err;
  }
}
