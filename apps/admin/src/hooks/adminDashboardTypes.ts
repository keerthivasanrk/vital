import {
  EMPTY_NUTRITION_QUEUE,
  VitalAdminApiError,
  adminApi,
  fetchAnalyticsDashboard,
  getAdminOverview,
  getAiMetrics,
  getEvidenceReviewQueue,
  getFeatureFlags,
  getNutritionModerationQueue,
  type AIMetrics,
  type AdminAnalyticsDashboard,
  type AdminCoachReviewItem,
  type AdminInvoiceItem,
  type AdminLedgerListResponse,
  type AdminOfferModerationItem,
  type AdminOverview,
  type AdminPayoutItem,
  type AuditLogEntry,
  type AuditLogQuery,
  type CoachReviewFilter,
  type EvidenceDetail,
  type EvidenceReviewItem,
  type FeatureFlagItem,
  type FraudSignalQuery,
  type MaskedSecurityUser,
  type MaskedUsersQuery,
  type NotificationMetricsSummary,
  type NutritionModerationQueue,
  type ReconciliationReport,
  type SecurityComplianceSummary,
  type VerificationFraudSignalItem,
} from "@/lib/api";

export interface WorkspaceData {
  readonly overview: AdminOverview | null;
  readonly reviews: readonly EvidenceReviewItem[];
  readonly detailsById: Readonly<Record<string, EvidenceDetail>>;
  readonly nutritionQueue: NutritionModerationQueue;
  readonly aiMetrics: AIMetrics | null;
  readonly featureFlags: readonly FeatureFlagItem[];
}

export interface Phase7WorkspaceData {
  readonly notificationMetrics: NotificationMetricsSummary | null;
  readonly fraudSignals: readonly VerificationFraudSignalItem[];
  readonly fraudSignalsTotal: number;
}

export interface Phase8WorkspaceData {
  readonly coaches: readonly AdminCoachReviewItem[];
  readonly offers: readonly AdminOfferModerationItem[];
  readonly ledger: AdminLedgerListResponse;
  readonly invoices: readonly AdminInvoiceItem[];
  readonly payouts: readonly AdminPayoutItem[];
  readonly reconciliation: ReconciliationReport | null;
}

export interface Phase9WorkspaceData {
  readonly auditLogs: readonly AuditLogEntry[];
  readonly auditLogsTotal: number;
  readonly maskedUsers: readonly MaskedSecurityUser[];
  readonly maskedUsersTotal: number;
  readonly complianceSummary: SecurityComplianceSummary | null;
}

export interface Phase10WorkspaceData {
  readonly analyticsDashboard: AdminAnalyticsDashboard | null;
}

export interface ActionDescriptor {
  readonly pendingKey: string;
  readonly context: Readonly<Record<string, string>>;
  readonly fallbackError: string;
  readonly requiresRoleSession?: boolean;
}

export const EMPTY_WORKSPACE: WorkspaceData = {
  overview: null,
  reviews: [],
  detailsById: {},
  nutritionQueue: EMPTY_NUTRITION_QUEUE,
  aiMetrics: null,
  featureFlags: [],
};

export const EMPTY_PHASE7_WORKSPACE: Phase7WorkspaceData = {
  notificationMetrics: null,
  fraudSignals: [],
  fraudSignalsTotal: 0,
};

export const EMPTY_PHASE8_WORKSPACE: Phase8WorkspaceData = {
  coaches: [],
  offers: [],
  ledger: {
    items: [],
    summary: { global_debits_paise: 0, global_credits_paise: 0, balanced: true },
  },
  invoices: [],
  payouts: [],
  reconciliation: null,
};

export const EMPTY_PHASE9_WORKSPACE: Phase9WorkspaceData = {
  auditLogs: [],
  auditLogsTotal: 0,
  maskedUsers: [],
  maskedUsersTotal: 0,
  complianceSummary: null,
};

export const EMPTY_PHASE10_WORKSPACE: Phase10WorkspaceData = {
  analyticsDashboard: null,
};

export function formatAdminError(err: Error | null, fallback: string): string {
  if (err instanceof VitalAdminApiError) {
    return err.message;
  }
  return err && err.message.trim() ? err.message : fallback;
}

export async function fetchRoleWorkspace(activeToken: string, role: string) {
  const [reviews, nutritionQueue, overview, aiMetrics, featureFlags] = await Promise.all([
    getEvidenceReviewQueue(activeToken),
    getNutritionModerationQueue(activeToken),
    role === "admin" ? getAdminOverview(activeToken) : Promise.resolve(null),
    role === "admin" ? getAiMetrics(activeToken) : Promise.resolve(null),
    role === "admin" ? getFeatureFlags(activeToken) : Promise.resolve([]),
  ]);
  return { reviews, nutritionQueue, overview, aiMetrics, featureFlags };
}

export async function fetchPhase7Workspace(
  activeToken: string,
  role: string,
  fraudQuery?: FraudSignalQuery
): Promise<Phase7WorkspaceData> {
  const [notificationMetrics, fraudResp] = await Promise.all([
    role === "admin" ? adminApi.getNotificationMetrics(activeToken) : Promise.resolve(null),
    adminApi.listFraudSignals(activeToken, fraudQuery),
  ]);
  return {
    notificationMetrics,
    fraudSignals: fraudResp.items,
    fraudSignalsTotal: fraudResp.total,
  };
}

export async function fetchPhase8Workspace(
  activeToken: string,
  coachFilter: CoachReviewFilter
): Promise<Phase8WorkspaceData> {
  const coachQuery =
    coachFilter === "all" ? { limit: 100 } : { verification_status: coachFilter, limit: 100 };
  const [coaches, offers, ledger, invoices, payouts, reconciliation] = await Promise.all([
    adminApi.listCoachesForReview(activeToken, coachQuery),
    adminApi.listOffersForModeration(activeToken, { limit: 100 }),
    adminApi.listLedger(activeToken, { limit: 100 }),
    adminApi.listInvoices(activeToken, { limit: 100 }),
    adminApi.listPayouts(activeToken, { limit: 100 }),
    adminApi.getReconciliation(activeToken),
  ]);
  return { coaches, offers, ledger, invoices, payouts, reconciliation };
}

export async function fetchPhase9Workspace(
  activeToken: string,
  role: string,
  auditQuery?: AuditLogQuery,
  usersQuery?: MaskedUsersQuery
): Promise<Phase9WorkspaceData> {
  const isAdminRole = role === "admin";
  const [auditResp, usersResp, complianceSummary] = await Promise.all([
    adminApi.listSecurityAuditLogs(activeToken, auditQuery),
    isAdminRole
      ? adminApi.listMaskedSecurityUsers(activeToken, usersQuery)
      : Promise.resolve({ items: [], total: 0 }),
    isAdminRole
      ? adminApi.getSecurityComplianceSummary(activeToken)
      : Promise.resolve(null),
  ]);
  return {
    auditLogs: auditResp.items,
    auditLogsTotal: auditResp.total,
    maskedUsers: usersResp.items,
    maskedUsersTotal: usersResp.total,
    complianceSummary,
  };
}

export async function fetchPhase10Workspace(
  activeToken: string,
  role: string
): Promise<Phase10WorkspaceData> {
  if (role !== "admin") {
    return EMPTY_PHASE10_WORKSPACE;
  }
  const analyticsDashboard = await fetchAnalyticsDashboard(activeToken);
  return { analyticsDashboard };
}

