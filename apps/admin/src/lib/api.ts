import {
  actionModerationReport,
  adminApi as moderationAdminApi,
  getModerationReports,
  hideReportedPost,
  listModerationAppeals,
  resolveModerationAppeal,
} from "./apiModeration";
import {
  acknowledgeVerificationFraudSignal,
  getNotificationMetrics,
  listVerificationFraudSignals,
  toggleNotificationKillSwitch,
} from "./apiNotificationsAdmin";
import { analyticsAdminApi } from "./apiAnalyticsAdmin";
import {
  actionPayout, exportLedgerCsvText, exportPayoutsCsvText, getReconciliation,
  listCoachesForReview, listInvoices, listLedger, listOffersForModeration,
  listPayouts, moderateOffer, refundEnrollment, reviewCoachKyc,
} from "./apiCommerceAdmin";
import { loginWithPasswordOrMfa, securityAdminApi } from "./apiSecurityAdmin";
import {
  parseAIMetrics,
  parseAdminOverview,
  parseEvidenceDetail,
  parseEvidenceReviews,
  parseFeatureFlags,
  type AIMetrics,
  type AdminOverview,
  type AdminSessionUser,
  type EvidenceDetail,
  type EvidenceReviewItem,
  type FeatureFlagItem,
  type LoginTokenPair,
} from "./api-parsers";
import { API_ORIGIN, apiClient, authHeaders, runWithTimeout } from "./httpClient";
import { VitalAdminApiError } from "./problem";

export { API_BASE, API_ORIGIN } from "./httpClient";
export {
  actionModerationReport,
  getModerationReports,
  hideReportedPost,
  listModerationAppeals,
  resolveModerationAppeal,
};
export * from "./apiAnalyticsAdmin";
export * from "./apiCommerceAdmin";
export * from "./apiNotificationsAdmin";
export * from "./apiNutrition";
export * from "./apiParsersModeration";
export * from "./apiParsersPhase7";
export * from "./apiParsersPhase8";
export * from "./apiParsersPhase9";
export * from "./apiParsersPhase10";
export * from "./apiSecurityAdmin";
export * from "./phase7AdminTypes";
export * from "./phase8AdminTypes";
export * from "./phase9AdminTypes";
export * from "./phase10AdminTypes";

export const adminApi = {
  ...moderationAdminApi,
  ...securityAdminApi,
  ...analyticsAdminApi,
  getNotificationMetrics,
  toggleNotificationKillSwitch,
  listFraudSignals: listVerificationFraudSignals,
  acknowledgeFraudSignal: acknowledgeVerificationFraudSignal,
  listCoachesForReview, reviewCoachKyc, listOffersForModeration, moderateOffer,
  listLedger, exportLedgerCsvText, exportPayoutsCsvText, listInvoices,
  listPayouts, actionPayout, refundEnrollment, getReconciliation,
} as const;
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
export type {
  VitaAiTelemetry,
  VitaEscalationSummary,
  VitaEvalPolicy,
  VitaProviderUsage,
  VitaProvidersSummary,
} from "./apiParsersVita";
export { VitalAdminApiError } from "./problem";

export async function loginWithPassword(email: string, password: string): Promise<LoginTokenPair> {
  const outcome = await loginWithPasswordOrMfa(email, password);
  if (outcome.status === "mfa_required") {
    throw new VitalAdminApiError(
      401,
      "MFA Required",
      "Two-factor verification code required for this account."
    );
  }
  return outcome.tokens;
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
