import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  BarcodeLookupResponse,
  CleanPlateLogInput,
  CleanPlateStatus,
  CopyYesterdayResponse,
  CustomFoodCreateInput,
  FoodDetailResponse,
  FoodErrorReportInput,
  FoodErrorReportResponse,
  FoodSearchOptions,
  LabelOcrParseResponse,
  MealDetailResponse,
  MealPlanGenerateInput,
  MealPlanResponse,
  MealPlanSwapInput,
  MealSlot,
  MealUpdateInput,
  NextMealResponse,
  OfflineCatalogPayload,
  OfflineFoodEntry,
  SaveMealAsRecipeInput,
  SupplementFastingCreateInput,
  SupplementFastingListResponse,
  SupplementFastingLogItem,
  UserUtensilsResponse,
  UtensilUpsertInput,
  VoiceMealParseResponse,
} from "@/src/lib/api/types";

function buildFoodSearchQuery(q: string, opts?: FoodSearchOptions): string {
  const params = new URLSearchParams();
  params.set("q", q);
  if (opts?.dietary_tag) params.set("dietary_tag", opts.dietary_tag);
  if (opts?.jain_only !== undefined) params.set("jain_only", String(opts.jain_only));
  if (opts?.fasting_ok !== undefined) params.set("fasting_ok", String(opts.fasting_ok));
  if (opts?.limit !== undefined) params.set("limit", String(opts.limit));
  return `/nutrition/foods/search?${params.toString()}`;
}

export function createFitnessNutritionPhase3Methods(transport: VitalHttpTransport) {
  return {
    getOfflineCatalog() {
      return transport.request<OfflineCatalogPayload>("/nutrition/offline-catalog");
    },

    getFoodDetail(foodId: string) {
      return transport.request<FoodDetailResponse>(`/nutrition/foods/${encodeURIComponent(foodId)}`);
    },

    searchFoods(q: string, opts?: FoodSearchOptions) {
      return transport.request<{ items: OfflineFoodEntry[] }>(buildFoodSearchQuery(q, opts));
    },

    getUtensils() {
      return transport.request<UserUtensilsResponse>("/nutrition/utensils");
    },

    updateUtensils(payload: UtensilUpsertInput) {
      return transport.request<UserUtensilsResponse>("/nutrition/utensils", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getMealDetail(mealId: string) {
      return transport.request<MealDetailResponse>(`/nutrition/meals/${encodeURIComponent(mealId)}`);
    },

    updateMeal(mealId: string, payload: MealUpdateInput) {
      return transport.request<MealDetailResponse>(`/nutrition/meals/${encodeURIComponent(mealId)}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    deleteMeal(mealId: string) {
      return transport.request<{ deleted: boolean; id: string }>(
        `/nutrition/meals/${encodeURIComponent(mealId)}`,
        { method: "DELETE" }
      );
    },

    copyYesterdayMeals(
      mealType?: "breakfast" | "lunch" | "snack" | "dinner" | "other" | null,
      idempotencyKey?: string
    ) {
      return transport.request<CopyYesterdayResponse>("/nutrition/meals/copy-yesterday", {
        method: "POST",
        body: JSON.stringify(mealType !== undefined ? { meal_type: mealType } : {}),
        ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}),
      });
    },

    saveMealAsRecipe(mealId: string, payload?: SaveMealAsRecipeInput) {
      return transport.request<{
        id: string;
        name: string;
        servings: number;
        nutrition_summary: Record<string, unknown>;
      }>(`/nutrition/meals/${encodeURIComponent(mealId)}/save-as-recipe`, {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      });
    },

    parseVoiceMeal(text: string, language = "en-IN") {
      return transport.request<VoiceMealParseResponse>("/nutrition/meals/parse", {
        method: "POST",
        body: JSON.stringify({ text, language }),
      });
    },

    lookupBarcode(barcode: string) {
      return transport.request<BarcodeLookupResponse>(
        `/nutrition/foods/barcode/${encodeURIComponent(barcode)}`
      );
    },

    parseLabelOcr(rawText: string) {
      return transport.request<LabelOcrParseResponse>("/nutrition/foods/ocr-parse", {
        method: "POST",
        body: JSON.stringify({ raw_text: rawText }),
      });
    },

    createCustomFood(payload: CustomFoodCreateInput) {
      return transport.request<FoodDetailResponse>("/nutrition/foods/custom", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    reportFoodError(foodId: string, payload: FoodErrorReportInput) {
      return transport.request<FoodErrorReportResponse>(
        `/nutrition/foods/${encodeURIComponent(foodId)}/report-error`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    getNextMeal(slot?: MealSlot) {
      const qs = slot ? `?slot=${encodeURIComponent(slot)}` : "";
      return transport.request<NextMealResponse>(`/nutrition/next-meal${qs}`);
    },

    getMealPlan() {
      return transport.request<MealPlanResponse>("/nutrition/meal-plan");
    },

    generateMealPlan(payload?: MealPlanGenerateInput) {
      return transport.request<MealPlanResponse>("/nutrition/meal-plan", {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      });
    },

    swapMealPlanItem(payload: MealPlanSwapInput) {
      return transport.request<MealPlanResponse>("/nutrition/meal-plan/swap", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getCleanPlate() {
      return transport.request<CleanPlateStatus>("/nutrition/clean-plate");
    },

    logCleanPlate(payload?: CleanPlateLogInput) {
      return transport.request<CleanPlateStatus>("/nutrition/clean-plate", {
        method: "POST",
        body: JSON.stringify(payload ?? { completed: true }),
      });
    },

    getSupplementFasting() {
      return transport.request<SupplementFastingListResponse>("/nutrition/supplement-fasting");
    },

    logSupplementFasting(payload: SupplementFastingCreateInput) {
      return transport.request<SupplementFastingLogItem>("/nutrition/supplement-fasting", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  };
}
