import {
  EMPTY_NUTRITION_QUEUE,
  VitalAdminApiError,
  getAdminOverview,
  getAiMetrics,
  getEvidenceReviewQueue,
  getFeatureFlags,
  getModerationReports,
  getNutritionModerationQueue,
  type AIMetrics,
  type AdminOverview,
  type EvidenceDetail,
  type EvidenceReviewItem,
  type FeatureFlagItem,
  type ModerationReport,
  type NutritionModerationQueue,
} from "@/lib/api";

export interface WorkspaceData {
  readonly overview: AdminOverview | null;
  readonly reviews: readonly EvidenceReviewItem[];
  readonly detailsById: Readonly<Record<string, EvidenceDetail>>;
  readonly reports: readonly ModerationReport[];
  readonly nutritionQueue: NutritionModerationQueue;
  readonly aiMetrics: AIMetrics | null;
  readonly featureFlags: readonly FeatureFlagItem[];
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
  reports: [],
  nutritionQueue: EMPTY_NUTRITION_QUEUE,
  aiMetrics: null,
  featureFlags: [],
};

export function formatAdminError(err: Error | null, fallback: string): string {
  if (err instanceof VitalAdminApiError) {
    return err.message;
  }
  return err && err.message.trim() ? err.message : fallback;
}

export async function fetchRoleWorkspace(activeToken: string, role: string) {
  const [reviews, reports, nutritionQueue, overview, aiMetrics, featureFlags] = await Promise.all([
    getEvidenceReviewQueue(activeToken),
    getModerationReports(activeToken),
    getNutritionModerationQueue(activeToken),
    role === "admin" ? getAdminOverview(activeToken) : Promise.resolve(null),
    role === "admin" ? getAiMetrics(activeToken) : Promise.resolve(null),
    role === "admin" ? getFeatureFlags(activeToken) : Promise.resolve([]),
  ]);
  return { reviews, reports, nutritionQueue, overview, aiMetrics, featureFlags };
}

