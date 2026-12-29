import {
  parseCoachReviewItem,
  parseCoachReviewList,
  parseEnrollmentRefundResult,
  parseInvoiceList,
  parseLedgerList,
  parseOfferModerationItem,
  parseOfferModerationList,
  parsePayoutItem,
  parsePayoutList,
  parseReconciliationReport,
} from "./apiParsersPhase8";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";
import type {
  AdminCoachReviewItem,
  AdminInvoiceItem,
  AdminLedgerListResponse,
  AdminOfferModerationItem,
  AdminPayoutItem,
  CoachQuery,
  CoachReviewPayload,
  EnrollmentRefundPayload,
  EnrollmentRefundResult,
  InvoiceQuery,
  LedgerQuery,
  OfferModeratePayload,
  OfferQuery,
  PayoutActionPayload,
  PayoutQuery,
  ReconciliationReport,
} from "./phase8AdminTypes";
import { VitalAdminApiError } from "./problem";

function clampLimit(raw: number | undefined, fallback: number, max: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(raw)));
}

function createIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}:${crypto.randomUUID()}`;
  }
  return `${prefix}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

function requireParsed<T>(parsed: T | null, label: string): T {
  if (!parsed) {
    throw new VitalAdminApiError(502, "Invalid Response", `Malformed ${label} response from server.`);
  }
  return parsed;
}

function buildFinanceFilterQuery(params?: {
  readonly coach_id?: string;
  readonly status?: string;
  readonly limit?: number;
}): { coach_id?: string; status?: string; limit: number } {
  const query: { coach_id?: string; status?: string; limit: number } = {
    limit: clampLimit(params?.limit, 100, 1000),
  };
  if (params?.coach_id?.trim()) query.coach_id = params.coach_id.trim();
  if (params?.status?.trim()) query.status = params.status.trim();
  return query;
}

export async function listCoachesForReview(
  token: string,
  params?: CoachQuery
): Promise<readonly AdminCoachReviewItem[]> {
  const query: { verification_status?: string; limit: number } = {
    limit: clampLimit(params?.limit, 100, 500),
  };
  if (params?.verification_status && params.verification_status !== "all") {
    query.verification_status = params.verification_status;
  }
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/coaches", { params: { query }, headers: authHeaders(token), signal })
  );
  return parseCoachReviewList(data);
}

export async function reviewCoachKyc(
  token: string,
  coachId: string,
  payload: CoachReviewPayload
): Promise<AdminCoachReviewItem> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/commerce/coaches/{coach_id}/review", {
      params: { path: { coach_id: coachId } },
      body: {
        decision: payload.decision,
        note: payload.note.trim(),
        approve_credentials: payload.approve_credentials ?? true,
        ...(payload.pan_verified !== undefined ? { pan_verified: payload.pan_verified } : {}),
      },
      headers: authHeaders(token),
      signal,
    })
  );
  return requireParsed(parseCoachReviewItem(data), "coach review");
}

export async function listOffersForModeration(
  token: string,
  params?: OfferQuery
): Promise<readonly AdminOfferModerationItem[]> {
  const query: { moderation_status?: string; limit: number } = {
    limit: clampLimit(params?.limit, 100, 500),
  };
  if (params?.moderation_status && params.moderation_status !== "all") {
    query.moderation_status = params.moderation_status;
  }
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/offers", { params: { query }, headers: authHeaders(token), signal })
  );
  return parseOfferModerationList(data);
}

export async function moderateOffer(
  token: string,
  offerId: string,
  payload: OfferModeratePayload
): Promise<AdminOfferModerationItem> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/commerce/offers/{offer_id}/moderate", {
      params: { path: { offer_id: offerId } },
      body: { moderation_status: payload.moderation_status, note: payload.note.trim() },
      headers: authHeaders(token),
      signal,
    })
  );
  return requireParsed(parseOfferModerationItem(data), "offer moderation");
}

export async function listLedger(
  token: string,
  params?: LedgerQuery
): Promise<AdminLedgerListResponse> {
  const query: { account_code?: string; journal_id?: string; enrollment_id?: string; limit: number } = {
    limit: clampLimit(params?.limit, 100, 1000),
  };
  if (params?.account_code?.trim()) query.account_code = params.account_code.trim();
  if (params?.journal_id?.trim()) query.journal_id = params.journal_id.trim();
  if (params?.enrollment_id?.trim()) query.enrollment_id = params.enrollment_id.trim();
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/ledger", { params: { query }, headers: authHeaders(token), signal })
  );
  return parseLedgerList(data);
}

export async function exportLedgerCsvText(token: string): Promise<string> {
  return runWithTimeout<string>((signal) =>
    apiClient.GET("/api/v1/admin/commerce/ledger/export.csv", {
      headers: authHeaders(token),
      parseAs: "text",
      signal,
    })
  );
}

export async function exportPayoutsCsvText(token: string): Promise<string> {
  return runWithTimeout<string>((signal) =>
    apiClient.GET("/api/v1/admin/commerce/payouts/export.csv", {
      headers: authHeaders(token),
      parseAs: "text",
      signal,
    })
  );
}

export async function listInvoices(token: string, params?: InvoiceQuery): Promise<readonly AdminInvoiceItem[]> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/invoices", {
      params: { query: buildFinanceFilterQuery(params) },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseInvoiceList(data);
}

export async function listPayouts(token: string, params?: PayoutQuery): Promise<readonly AdminPayoutItem[]> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/payouts", {
      params: { query: buildFinanceFilterQuery(params) },
      headers: authHeaders(token),
      signal,
    })
  );
  return parsePayoutList(data);
}

export async function actionPayout(
  token: string,
  payoutId: string,
  payload: PayoutActionPayload
): Promise<AdminPayoutItem> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/commerce/payouts/{payout_id}/action", {
      params: { path: { payout_id: payoutId } },
      body: { action: payload.action, note: payload.note.trim() },
      headers: authHeaders(token),
      signal,
    })
  );
  return requireParsed(parsePayoutItem(data), "payout action");
}

export async function refundEnrollment(
  token: string,
  enrollmentId: string,
  payload: EnrollmentRefundPayload,
  idempotencyKey?: string
): Promise<EnrollmentRefundResult> {
  const effectiveKey = idempotencyKey?.trim() || createIdempotencyKey(`refund-${enrollmentId}`);
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/commerce/enrollments/{enrollment_id}/refund", {
      params: { path: { enrollment_id: enrollmentId.trim() }, header: { "Idempotency-Key": effectiveKey } },
      body: { reason: payload.reason.trim() },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseEnrollmentRefundResult(data);
}

export async function getReconciliation(token: string): Promise<ReconciliationReport> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/commerce/reconciliation", { headers: authHeaders(token), signal })
  );
  return parseReconciliationReport(data);
}
