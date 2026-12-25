import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  ActivityHistoryResponse,
  ActivityLogInput,
  ActivitySessionItem,
  ExerciseDetailResponse,
  ExerciseListItem,
  ExerciseSearchParams,
  HydrationHistoryResponse,
  HydrationLogOptions,
  HydrationPresetItem,
  HydrationPresetUpsertInput,
  HydrationPresetUpsertResponse,
  HydrationReminderSchedule,
  HydrationTimelineItem,
  HydrationTodayV2,
  ReadinessCheckinInput,
  ReadinessCheckinListResponse,
  RecoveryCheckinResponse,
  RecoveryOverviewResponse,
  RecoverySessionCreateInput,
  RecoverySessionItem,
  SleepLogCreateInput,
  SleepLogItem,
  SleepLogListResponse,
  WearableSyncPayload,
  WearableSyncResult,
  WearableSyncStatusResponse,
  WorkoutAnalyticsResponse,
  WorkoutSessionDetailResponse,
  WorkoutWeeklySessionsResponse,
} from "@/src/lib/api/types";

function buildExerciseSearchQuery(params?: ExerciseSearchParams): string {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.category) qs.set("category", params.category);
  if (params?.equipment) qs.set("equipment", params.equipment);
  if (params?.difficulty) qs.set("difficulty", params.difficulty);
  if (params?.progression_chain) qs.set("progression_chain", params.progression_chain);
  if (params?.limit !== undefined) qs.set("limit", String(params.limit));
  const suffix = qs.toString();
  return suffix ? `/workouts/exercises?${suffix}` : "/workouts/exercises";
}

function buildActivityHistoryQuery(days: number, activityType?: string): string {
  const qs = new URLSearchParams();
  qs.set("days", String(days));
  if (activityType) qs.set("activity_type", activityType);
  return `/workouts/activities/history?${qs.toString()}`;
}

export function createFitnessNutritionPhase4Methods(transport: VitalHttpTransport) {
  return {
    getHydrationToday(hotClimate = false, exerciseMinutes = 0) {
      return transport.request<HydrationTodayV2>(
        `/nutrition/hydration/today?hot_climate=${hotClimate}&exercise_minutes=${exerciseMinutes}`
      );
    },

    logHydration(amount_ml: number, evidence_id?: string, opts?: HydrationLogOptions) {
      const body: Record<string, unknown> = { amount_ml };
      if (evidence_id !== undefined) body.evidence_id = evidence_id;
      if (opts?.beverage_type !== undefined) body.beverage_type = opts.beverage_type;
      if (opts?.hydration_factor !== undefined) body.hydration_factor = opts.hydration_factor;
      if (opts?.electrolytes !== undefined) body.electrolytes = opts.electrolytes;
      if (opts?.note !== undefined) body.note = opts.note;
      return transport.request<Partial<HydrationTimelineItem>>("/nutrition/hydration/log", {
        method: "POST",
        body: JSON.stringify(body),
        ...(opts?.idempotencyKey ? { headers: { "Idempotency-Key": opts.idempotencyKey } } : {}),
      });
    },

    deleteHydrationLog(entryId: string) {
      return transport.request<HydrationTodayV2>(
        `/nutrition/hydration/log/${encodeURIComponent(entryId)}`,
        { method: "DELETE" }
      );
    },

    getHydrationHistory(days = 7) {
      return transport.request<HydrationHistoryResponse>(`/nutrition/hydration/history?days=${days}`);
    },

    getHydrationPresets() {
      return transport.request<{ readonly presets: readonly HydrationPresetItem[] }>(
        "/nutrition/hydration/presets"
      );
    },

    saveHydrationPreset(payload: HydrationPresetUpsertInput) {
      return transport.request<HydrationPresetUpsertResponse>("/nutrition/hydration/presets", {
        method: "POST",
        body: JSON.stringify({ is_default: false, beverage_type: "water", ...payload }),
      });
    },

    deleteHydrationPreset(id: string) {
      return transport.request<{
        readonly deleted: boolean;
        readonly id: string;
        readonly presets: readonly HydrationPresetItem[];
      }>(`/nutrition/hydration/presets/${encodeURIComponent(id)}`, { method: "DELETE" });
    },

    getHydrationReminders(hotClimate = false) {
      return transport.request<HydrationReminderSchedule>(
        `/nutrition/hydration/reminders?hot_climate=${hotClimate}`
      );
    },

    getRecoveryOverview() {
      return transport.request<RecoveryOverviewResponse>("/recovery/overview");
    },

    getSleepLogs(days = 14) {
      return transport.request<SleepLogListResponse>(`/recovery/sleep?days=${days}`);
    },

    logSleep(payload: SleepLogCreateInput) {
      return transport.request<SleepLogItem>("/recovery/sleep", {
        method: "POST",
        body: JSON.stringify({ quality_1_to_5: 3, source: "manual", ...payload }),
      });
    },

    getReadinessCheckins(days = 14) {
      return transport.request<ReadinessCheckinListResponse>(`/recovery/readiness?days=${days}`);
    },

    submitReadiness(payload: ReadinessCheckinInput) {
      return transport.request<RecoveryCheckinResponse>("/recovery/readiness", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    logRecoverySession(payload: RecoverySessionCreateInput) {
      return transport.request<RecoverySessionItem>("/recovery/sessions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    activatePlannedRecoveryDay(note?: string) {
      return transport.request<RecoveryOverviewResponse>("/recovery/planned-day", {
        method: "POST",
        body: JSON.stringify(note ? { note } : {}),
      });
    },

    getExerciseDetail(id: string) {
      return transport.request<ExerciseDetailResponse>(
        `/workouts/exercises/${encodeURIComponent(id)}`
      );
    },

    searchExercises(params?: ExerciseSearchParams) {
      return transport.request<ExerciseListItem[]>(buildExerciseSearchQuery(params));
    },

    getWeeklySessions() {
      return transport.request<WorkoutWeeklySessionsResponse>("/workouts/sessions/week");
    },

    getSessionDetail(sessionId: string) {
      return transport.request<WorkoutSessionDetailResponse>(
        `/workouts/sessions/${encodeURIComponent(sessionId)}`
      );
    },

    getWorkoutAnalytics(days = 30) {
      return transport.request<WorkoutAnalyticsResponse>(`/workouts/analytics?days=${days}`);
    },

    logActivity(payload: ActivityLogInput) {
      return transport.request<ActivitySessionItem>("/workouts/activities", {
        method: "POST",
        body: JSON.stringify({
          duration_minutes: 0,
          distance_km: 0,
          steps: 0,
          hydration_ml: 0,
          gps_summary: {},
          sensor_supported: false,
          ...payload,
        }),
      });
    },

    getActivityHistory(days = 14, activityType?: string) {
      return transport.request<ActivityHistoryResponse>(
        buildActivityHistoryQuery(days, activityType)
      );
    },

    getWearableSyncStatus() {
      return transport.request<WearableSyncStatusResponse>("/fitness/wearable-sync");
    },

    syncWearableEvents(payload: WearableSyncPayload) {
      return transport.request<WearableSyncResult>("/fitness/wearable-sync", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  };
}
