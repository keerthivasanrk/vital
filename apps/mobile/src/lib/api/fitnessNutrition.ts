import { createFitnessNutritionPhase3Methods } from "@/src/lib/api/fitnessNutritionPhase3";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  FoodRecognitionInput,
  FoodRecognitionResponse,
  HydrationToday,
  MealCreateInput,
  NutritionSummary,
  PlannerCompleteResponse,
  PlannerSkipResponse,
  ScheduleItem,
  WorkoutGenerateInput,
  WorkoutPlanConfirmResponse,
  WorkoutPlanProposalResponse,
  WorkoutSessionUpdateInput,
} from "@/src/lib/api/types";

export interface WorkoutSetPatch {
  readonly exercise_id?: string | null;
  readonly exercise_name: string;
  readonly set_number: number;
  readonly reps?: number;
  readonly weight_kg?: number;
  readonly duration_seconds?: number;
  readonly completed?: boolean;
}

export interface WorkoutSessionPatchInput {
  readonly evidence_id?: string | null;
  readonly planned_exercises?: readonly Record<string, unknown>[] | null;
  readonly sets?: readonly WorkoutSetPatch[] | null;
  readonly status?: WorkoutSessionUpdateInput["status"];
  readonly switch_to_home?: boolean;
}

export function createFitnessNutritionMethods(transport: VitalHttpTransport) {
  return {
    getDailySchedule() {
      return transport.request<{ items: ScheduleItem[] }>("/planner/today");
    },

    completePlannerItem(itemId: string, idempotencyKey?: string) {
      return transport.requestOpenApi<PlannerCompleteResponse>(
        transport.getOpenApiClient().POST("/api/v1/planner/today/{item_id}/complete", {
          params: {
            path: { item_id: itemId },
            header: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
          },
        }) as Promise<{ data?: PlannerCompleteResponse; error?: unknown; response: Response }>
      );
    },

    skipPlannerItem(itemId: string) {
      return transport.requestOpenApi<PlannerSkipResponse>(
        transport.getOpenApiClient().POST("/api/v1/planner/today/{item_id}/skip", {
          params: { path: { item_id: itemId } },
        }) as Promise<{ data?: PlannerSkipResponse; error?: unknown; response: Response }>
      );
    },

    rescheduleItem(scheduleItemId: string, action: "shorter_session" | "recovery_day" | "reschedule") {
      return transport.request("/planner/reschedule", {
        method: "POST",
        body: JSON.stringify({ schedule_item_id: scheduleItemId, action }),
      });
    },

    getExercises(category?: string) {
      const qs = category ? `?category=${encodeURIComponent(category)}` : "";
      return transport.request<
        {
          id: string;
          name: string;
          category: string;
          muscle_groups: string[];
          difficulty: string;
          equipment: string[];
          suggested_sets: number;
          suggested_reps: string;
          rest_seconds: number;
          alternatives: string[];
          progression_chain: string | null;
        }[]
      >(`/workouts/exercises${qs}`);
    },

    previewWorkoutPlan(payload: Omit<WorkoutGenerateInput, "preview_only" | "confirm">) {
      return transport.requestOpenApi<WorkoutPlanProposalResponse>(
        transport.getOpenApiClient().POST("/api/v1/workouts/plan/generate", {
          body: { ...payload, preview_only: true },
        }) as Promise<{ data?: WorkoutPlanProposalResponse; error?: unknown; response: Response }>
      );
    },

    confirmWorkoutPlan(payload: Omit<WorkoutGenerateInput, "preview_only" | "confirm">) {
      return transport.requestOpenApi<WorkoutPlanConfirmResponse>(
        transport.getOpenApiClient().POST("/api/v1/workouts/plan/confirm", {
          body: { ...payload, preview_only: false, confirm: true },
        }) as Promise<{ data?: WorkoutPlanConfirmResponse; error?: unknown; response: Response }>
      );
    },

    generateWorkout(payload: {
      training_style?: string;
      weekly_days?: number;
      session_minutes?: number;
      calisthenics_baseline?: Record<string, number>;
    }) {
      return transport.request("/workouts/generate", { method: "POST", body: JSON.stringify(payload) });
    },

    getTodayWorkout() {
      return transport.request<{
        session: {
          id: string;
          title: string;
          training_style: string;
          status: string;
          planned_exercises: { name: string; sets: number; reps: string; rest_seconds?: number; alternatives?: string[] }[];
        } | null;
      }>("/workouts/today");
    },

    updateWorkoutSession(sessionId: string, payload: WorkoutSessionPatchInput) {
      const normalizedBody: WorkoutSessionUpdateInput = {
        ...(payload.evidence_id !== undefined ? { evidence_id: payload.evidence_id } : {}),
        ...(payload.planned_exercises !== undefined
          ? {
              planned_exercises: payload.planned_exercises
                ? payload.planned_exercises.map((item) => ({ ...item }))
                : null,
            }
          : {}),
        ...(payload.sets !== undefined
          ? {
              sets: payload.sets
                ? payload.sets.map((s) => ({
                    exercise_id: s.exercise_id,
                    exercise_name: s.exercise_name,
                    set_number: s.set_number,
                    reps: s.reps ?? 0,
                    weight_kg: s.weight_kg ?? 0,
                    duration_seconds: s.duration_seconds ?? 0,
                    completed: s.completed ?? true,
                  }))
                : null,
            }
          : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        switch_to_home: payload.switch_to_home ?? false,
      };
      return transport.request<{
        id: string;
        status: string;
        xp_award?: { xp_amount?: number; verification_tier?: string; battle_eligible?: boolean } | null;
      }>(`/workouts/sessions/${sessionId}`, {
        method: "PUT",
        body: JSON.stringify(normalizedBody),
      });
    },

    getPersonalRecords() {
      return transport.request<{ id: string; exercise_name: string; value: number; record_type: string }[]>(
        "/workouts/personal-records"
      );
    },

    ...createFitnessNutritionPhase3Methods(transport),

    recognizeFood(payload: Partial<FoodRecognitionInput>) {
      return transport.requestOpenApi<FoodRecognitionResponse>(
        transport.getOpenApiClient().POST("/api/v1/nutrition/food-recognition", {
          body: {
            detected_hints: [],
            bowl_mode: "basic",
            utensil_preset: "medium_bowl",
            cooking_richness: "standard",
            save_evidence: false,
            portion_tier: "medium",
            ...payload,
          },
        }) as Promise<{ data?: FoodRecognitionResponse; error?: unknown; response: Response }>
      );
    },

    logMeal(payload: MealCreateInput) {
      return transport.request("/nutrition/meals", { method: "POST", body: JSON.stringify(payload) });
    },

    getNutritionSummary() {
      return transport.request<NutritionSummary>("/nutrition/daily-summary");
    },

    getNutritionHistory(days = 7) {
      return transport.request<{ days: number; history: { date: string; calories: number; protein_g: number }[] }>(
        `/nutrition/history?days=${days}`
      );
    },

    getRecipes() {
      return transport.request<{ items: { id: string; name: string; servings: number; nutrition_summary: Record<string, unknown> }[] }>(
        "/nutrition/recipes"
      );
    },

    createRecipe(payload: {
      name: string;
      servings: number;
      cooking_richness?: "home_light" | "standard" | "restaurant_rich";
      ingredients: { food_id: string; weight_g: number; is_raw_weight?: boolean }[];
    }) {
      return transport.request("/nutrition/recipes", { method: "POST", body: JSON.stringify(payload) });
    },

    getMealRecommendations() {
      return transport.request<{
        remaining_protein_g: number;
        remaining_calories: number;
        suggestions: { title: string; protein_g: number; calories: number; prep_minutes: number }[];
      }>("/nutrition/recommendations");
    },

    getHydrationToday(hotClimate = false) {
      return transport.request<HydrationToday>(`/nutrition/hydration/today?hot_climate=${hotClimate}`);
    },

    logHydration(amount_ml: number, evidence_id?: string) {
      return transport.request("/nutrition/hydration/log", {
        method: "POST",
        body: JSON.stringify({ amount_ml, evidence_id }),
      });
    },

    startCaptureSession(activityType: string) {
      return transport.request<{ session_id: string; nonce: string; activity_type: string }>(
        "/verification/session",
        {
          method: "POST",
          body: JSON.stringify({ activity_type: activityType, device_integrity_ok: true }),
        }
      );
    },

    submitLiveEvidence(payload: { session_id: string; nonce: string; image_base64: string }) {
      return transport.request<{
        evidence_id: string;
        status: string;
        ai_confidence: number;
        reason: string;
        guidance?: string;
        is_demo?: boolean;
        provider_name?: string;
        leaderboard_verified?: boolean;
      }>("/verification/submit", {
        method: "POST",
        body: JSON.stringify({ ...payload, capture_source: "in_app_camera", sensor_metadata: {} }),
      });
    },
  };
}
