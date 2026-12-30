import {
  parseAdminAnalyticsDashboard,
  parseReleaseRolloutItem,
  parseReleaseRolloutListResponse,
} from "./apiParsersPhase10";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";
import type {
  AdminAnalyticsDashboard,
  ReleaseRolloutItem,
  ReleaseRolloutListResponse,
  RolloutEvaluatePayload,
} from "./phase10AdminTypes";
import { VitalAdminApiError } from "./problem";

export async function fetchAnalyticsDashboard(token: string): Promise<AdminAnalyticsDashboard> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/analytics/dashboard", {
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseAdminAnalyticsDashboard(data);
  if (!parsed) {
    throw new VitalAdminApiError(
      502,
      "Invalid Response",
      "Malformed analytics dashboard response from server."
    );
  }
  return parsed;
}

export async function listAnalyticsRollouts(token: string): Promise<ReleaseRolloutListResponse> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/analytics/rollouts", {
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseReleaseRolloutListResponse(data);
  if (!parsed) {
    throw new VitalAdminApiError(
      502,
      "Invalid Response",
      "Malformed rollout list response from server."
    );
  }
  return parsed;
}

export async function evaluateRolloutGate(
  token: string,
  payload: RolloutEvaluatePayload
): Promise<ReleaseRolloutItem> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/analytics/rollouts", {
      body: {
        version: payload.version.trim(),
        channel: payload.channel.trim().toLowerCase(),
        rollout_pct: Math.min(100, Math.max(0, Math.round(payload.rollout_pct))),
        crash_free_rate_pct: payload.crash_free_rate_pct,
        p95_read_ms: payload.p95_read_ms,
        p95_write_ms: payload.p95_write_ms,
      },
      headers: authHeaders(token),
      signal,
    })
  );
  const parsed = parseReleaseRolloutItem(data);
  if (!parsed) {
    throw new VitalAdminApiError(
      502,
      "Invalid Response",
      "Malformed rollout evaluation response from server."
    );
  }
  return parsed;
}

export const analyticsAdminApi = {
  fetchAnalyticsDashboard,
  listAnalyticsRollouts,
  evaluateRolloutGate,
} as const;
