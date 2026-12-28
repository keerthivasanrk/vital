import {
  parseAppealResolveResult,
  parseModerationActionResult,
  parseModerationAppeals,
  parseModerationReports,
  type AppealResolvePayload,
  type AppealResolveResult,
  type ModerationActionPayload,
  type ModerationActionResult,
  type ModerationAppealItem,
  type ModerationReportItem,
  type ModerationReportQuery,
} from "./apiParsersModeration";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";

export async function getModerationReports(
  token: string,
  params?: ModerationReportQuery
): Promise<readonly ModerationReportItem[]> {
  const query: { status?: string; priority_tier?: string } = {};
  if (params?.status) {
    query.status = params.status;
  }
  if (params?.priority_tier) {
    query.priority_tier = params.priority_tier;
  }
  const hasQuery = Object.keys(query).length > 0;
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/moderation/reports", {
      ...(hasQuery ? { params: { query } } : {}),
      headers: authHeaders(token),
      signal,
    })
  );
  return parseModerationReports(data);
}

export async function actionModerationReport(
  token: string,
  reportId: string,
  payload: ModerationActionPayload
): Promise<ModerationActionResult> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/moderation/reports/{report_id}/action", {
      params: { path: { report_id: reportId } },
      body: payload,
      headers: authHeaders(token),
      signal,
    })
  );
  return parseModerationActionResult(data);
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

export async function listModerationAppeals(
  token: string,
  statusFilter?: string
): Promise<readonly ModerationAppealItem[]> {
  const hasStatus = typeof statusFilter === "string" && statusFilter.trim().length > 0;
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/moderation/appeals", {
      ...(hasStatus ? { params: { query: { status: statusFilter } } } : {}),
      headers: authHeaders(token),
      signal,
    })
  );
  return parseModerationAppeals(data);
}

export async function resolveModerationAppeal(
  token: string,
  appealId: string,
  payload: AppealResolvePayload
): Promise<AppealResolveResult> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/moderation/appeals/{appeal_id}/resolve", {
      params: { path: { appeal_id: appealId } },
      body: payload,
      headers: authHeaders(token),
      signal,
    })
  );
  return parseAppealResolveResult(data);
}

export const adminApi = {
  listReports: getModerationReports,
  actionReport: actionModerationReport,
  hideReportPost: hideReportedPost,
  listAppeals: listModerationAppeals,
  resolveAppeal: resolveModerationAppeal,
} as const;
