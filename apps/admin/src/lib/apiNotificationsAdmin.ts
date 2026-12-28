import {
  parseFraudSignalAckResult,
  parseNotificationKillSwitchResult,
  parseNotificationMetricsSummary,
  parseVerificationFraudSignals,
} from "./apiParsersPhase7";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";
import type {
  FraudSignalAckPayload,
  FraudSignalQuery,
  NotificationKillSwitchPayload,
  NotificationKillSwitchResult,
  NotificationMetricsSummary,
  VerificationFraudSignalItem,
  VerificationFraudSignalsResponse,
} from "./phase7AdminTypes";

export async function getNotificationMetrics(token: string): Promise<NotificationMetricsSummary> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/notifications/metrics", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseNotificationMetricsSummary(data);
}

export async function toggleNotificationKillSwitch(
  token: string,
  payload: NotificationKillSwitchPayload
): Promise<NotificationKillSwitchResult> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/notifications/kill-switch", {
      body: {
        enabled: payload.enabled,
        note: payload.note.trim(),
      },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseNotificationKillSwitchResult(data);
}

export async function listVerificationFraudSignals(
  token: string,
  params?: FraudSignalQuery
): Promise<VerificationFraudSignalsResponse> {
  const query: {
    signal_type?: string;
    severity?: string;
    acknowledged?: boolean;
    limit?: number;
  } = {};
  if (params?.signal_type) {
    query.signal_type = params.signal_type;
  }
  if (params?.severity) {
    query.severity = params.severity;
  }
  if (typeof params?.acknowledged === "boolean") {
    query.acknowledged = params.acknowledged;
  }
  if (typeof params?.limit === "number" && Number.isFinite(params.limit)) {
    query.limit = Math.min(200, Math.max(1, Math.floor(params.limit)));
  }
  const hasQuery = Object.keys(query).length > 0;
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/verification/fraud-signals", {
      ...(hasQuery ? { params: { query } } : {}),
      headers: authHeaders(token),
      signal,
    })
  );
  return parseVerificationFraudSignals(data);
}

export async function acknowledgeVerificationFraudSignal(
  token: string,
  signalId: string,
  payload?: FraudSignalAckPayload
): Promise<VerificationFraudSignalItem> {
  const data = await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/verification/fraud-signals/{signal_id}/acknowledge", {
      params: { path: { signal_id: signalId } },
      body: { note: payload?.note?.trim() ?? "" },
      headers: authHeaders(token),
      signal,
    })
  );
  return parseFraudSignalAckResult(data, signalId);
}
