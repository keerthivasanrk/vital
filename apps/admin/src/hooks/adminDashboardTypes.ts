import {
  EMPTY_NUTRITION_QUEUE,
  VitalAdminApiError,
  adminApi,
  getAdminOverview,
  getAiMetrics,
  getEvidenceReviewQueue,
  getFeatureFlags,
  getNutritionModerationQueue,
  type AIMetrics,
  type AdminOverview,
  type EvidenceDetail,
  type EvidenceReviewItem,
  type FeatureFlagItem,
  type FraudSignalQuery,
  type NotificationMetricsSummary,
  type NutritionModerationQueue,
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

