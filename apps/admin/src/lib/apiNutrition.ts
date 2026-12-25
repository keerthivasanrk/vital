import type { components } from "./api-generated";
import { apiClient, authHeaders, runWithTimeout } from "./httpClient";
import { isRecord } from "./problem";

type Schemas = components["schemas"];

export type ResolveFoodReportPayload = Schemas["ResolveFoodReportRequest"];
export type ModerateFoodPayload = Schemas["ModerateFoodRequest"];

export interface FoodErrorReportItem {
  readonly id: string;
  readonly food_id: string;
  readonly canonical_name: string;
  readonly reporter_user_id: string;
  readonly issue_type: string;
  readonly description: string;
  readonly suggested_correction: Readonly<Record<string, unknown>>;
  readonly status: string;
  readonly created_at: string;
}

export interface PendingCustomFoodItem {
  readonly id: string;
  readonly canonical_name: string;
  readonly category: string;
  readonly nutrient_basis: string;
  readonly created_by_user_id: string | null;
  readonly moderation_status: string;
  readonly verified: boolean;
  readonly calories_per_100g: number | null;
  readonly protein_g_per_100g: number | null;
  readonly carbs_g_per_100g: number | null;
  readonly fat_g_per_100g: number | null;
  readonly fibre_g_per_100g: number | null;
}

export interface NutritionModerationQueue {
  readonly open_reports: readonly FoodErrorReportItem[];
  readonly pending_foods: readonly PendingCustomFoodItem[];
  readonly counts: {
    readonly open_reports: number;
    readonly pending_foods: number;
  };
}

export const EMPTY_NUTRITION_QUEUE: NutritionModerationQueue = {
  open_reports: [],
  pending_foods: [],
  counts: { open_reports: 0, pending_foods: 0 },
};

function strVal(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key];
  return typeof val === "string" ? val : fallback;
}

function optStrVal(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === "string" && val.trim() ? val : null;
}

function optNumVal(obj: Record<string, unknown>, key: string): number | null {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function parseFoodErrorReports(raw: unknown): readonly FoodErrorReportItem[] {
  if (!Array.isArray(raw)) return [];
  const items: FoodErrorReportItem[] = [];
  for (const row of raw) {
    if (!isRecord(row)) continue;
    const id = strVal(row, "id");
    if (!id) continue;
    items.push({
      id,
      food_id: strVal(row, "food_id"),
      canonical_name: strVal(row, "canonical_name", "Catalog Food"),
      reporter_user_id: strVal(row, "reporter_user_id"),
      issue_type: strVal(row, "issue_type", "accuracy"),
      description: strVal(row, "description"),
      suggested_correction: isRecord(row.suggested_correction) ? row.suggested_correction : {},
      status: strVal(row, "status", "open"),
      created_at: strVal(row, "created_at"),
    });
  }
  return items;
}

function parsePendingFoods(raw: unknown): readonly PendingCustomFoodItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PendingCustomFoodItem[] = [];
  for (const row of raw) {
    if (!isRecord(row)) continue;
    const id = strVal(row, "id");
    if (!id) continue;
    items.push({
      id,
      canonical_name: strVal(row, "canonical_name", "Custom Food"),
      category: strVal(row, "category", "composite"),
      nutrient_basis: strVal(row, "nutrient_basis", "cooked"),
      created_by_user_id: optStrVal(row, "created_by_user_id"),
      moderation_status: strVal(row, "moderation_status", "pending"),
      verified: typeof row.verified === "boolean" ? row.verified : false,
      calories_per_100g: optNumVal(row, "calories_per_100g"),
      protein_g_per_100g: optNumVal(row, "protein_g_per_100g"),
      carbs_g_per_100g: optNumVal(row, "carbs_g_per_100g"),
      fat_g_per_100g: optNumVal(row, "fat_g_per_100g"),
      fibre_g_per_100g: optNumVal(row, "fibre_g_per_100g"),
    });
  }
  return items;
}

export function parseNutritionModerationQueue(raw: Record<string, unknown>): NutritionModerationQueue {
  const open_reports = parseFoodErrorReports(raw.open_reports);
  const pending_foods = parsePendingFoods(raw.pending_foods);
  const countsRaw = isRecord(raw.counts) ? raw.counts : {};
  return {
    open_reports,
    pending_foods,
    counts: {
      open_reports: optNumVal(countsRaw, "open_reports") ?? open_reports.length,
      pending_foods: optNumVal(countsRaw, "pending_foods") ?? pending_foods.length,
    },
  };
}

export async function getNutritionModerationQueue(token: string): Promise<NutritionModerationQueue> {
  const data = await runWithTimeout((signal) =>
    apiClient.GET("/api/v1/admin/nutrition/queue", {
      headers: authHeaders(token),
      signal,
    })
  );
  return parseNutritionModerationQueue(data);
}

export async function resolveFoodErrorReport(
  token: string,
  reportId: string,
  payload: ResolveFoodReportPayload
): Promise<void> {
  await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/nutrition/reports/{report_id}/resolve", {
      params: { path: { report_id: reportId } },
      body: payload,
      headers: authHeaders(token),
      signal,
    })
  );
}

export async function moderateCustomFood(
  token: string,
  foodId: string,
  payload: ModerateFoodPayload
): Promise<void> {
  await runWithTimeout((signal) =>
    apiClient.POST("/api/v1/admin/nutrition/foods/{food_id}/moderate", {
      params: { path: { food_id: foodId } },
      body: payload,
      headers: authHeaders(token),
      signal,
    })
  );
}
