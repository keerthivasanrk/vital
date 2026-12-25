import type { components } from "@/src/lib/api-generated";

type OpenApiSchemas = components["schemas"];

export type ExerciseListItem = OpenApiSchemas["ExerciseListItem"];
export type ExerciseDetailResponse = OpenApiSchemas["ExerciseDetailResponse"];
export type ProgressionSiblingItem = OpenApiSchemas["ProgressionSiblingItem"];
export type AlternativeExerciseItem = OpenApiSchemas["AlternativeExerciseItem"];
export type WearableSyncItemInput = OpenApiSchemas["WearableSyncItem"];
export interface WearableSyncPayload {
  readonly provider: OpenApiSchemas["WearableSyncRequest"]["provider"];
  readonly items: readonly WearableSyncItemInput[];
}

export interface WorkoutSetPatch {
  readonly exercise_id?: string | null;
  readonly exercise_name: string;
  readonly set_number: number;
  readonly reps?: number;
  readonly weight_kg?: number;
  readonly duration_seconds?: number;
  readonly completed?: boolean;
  readonly rpe?: number;
  readonly rir?: number;
}

export interface WorkoutSessionPatchInput {
  readonly evidence_id?: string | null;
  readonly planned_exercises?: readonly (PlannedExerciseItem | Record<string, unknown>)[] | null;
  readonly sets?: readonly WorkoutSetPatch[] | null;
  readonly status?: OpenApiSchemas["WorkoutSessionUpdateRequest"]["status"];
  readonly switch_to_home?: boolean;
  readonly session_notes?: string | null;
  readonly perceived_rpe?: number | null;
}

export interface ExerciseSearchParams {
  readonly q?: string;
  readonly category?: string;
  readonly equipment?: string;
  readonly difficulty?: string;
  readonly progression_chain?: string;
  readonly limit?: number;
}

export interface PlannedExerciseItem {
  readonly exercise_id?: string;
  readonly name: string;
  readonly sets: number;
  readonly reps: string;
  readonly rest_seconds?: number;
  readonly alternatives?: readonly string[];
  readonly progression_chain?: string | null;
}

export interface WorkoutSessionSummaryItem {
  readonly id: string;
  readonly plan_id: string | null;
  readonly scheduled_date: string;
  readonly title: string;
  readonly training_style: string;
  readonly status: string;
  readonly is_deload: boolean;
  readonly readiness_adjusted: boolean;
  readonly session_notes: string | null;
  readonly perceived_rpe: number | null;
  readonly planned_exercises: readonly PlannedExerciseItem[];
  readonly started_at: string | null;
  readonly completed_at: string | null;
}

export interface WorkoutWeeklySessionsResponse {
  readonly week_start: string;
  readonly active_plan_id: string | null;
  readonly sessions: readonly WorkoutSessionSummaryItem[];
}

export interface WorkoutSetDetail {
  readonly id: string;
  readonly exercise_id: string | null;
  readonly exercise_name: string;
  readonly set_number: number;
  readonly reps: number;
  readonly weight_kg: number;
  readonly duration_seconds: number;
  readonly completed: boolean;
  readonly rpe: number | null;
  readonly rir: number | null;
  readonly is_pr: boolean;
}

export interface PreviousWorkoutSetItem {
  readonly set_number: number;
  readonly reps: number;
  readonly weight_kg: number;
  readonly duration_seconds: number;
  readonly rpe: number | null;
  readonly rir: number | null;
  readonly scheduled_date: string;
}

export interface ProgressionRecommendationItem {
  readonly exercise_id?: string | null;
  readonly exercise_name: string;
  readonly recommendation_type: "increase_load" | "advance_progression" | string;
  readonly body_region?: "upper" | "lower" | string;
  readonly current_weight_kg?: number;
  readonly increment_kg?: number;
  readonly recommended_weight_kg?: number;
  readonly progression_chain?: string;
  readonly current_progression_order?: number;
  readonly next_exercise_id?: string;
  readonly next_exercise_name?: string;
  readonly next_progression_order?: number;
  readonly target_top: number;
  readonly target_unit: "reps" | "seconds" | string;
  readonly sessions_evaluated: number;
  readonly reason: string;
  readonly source_id: string;
}

export interface WorkoutSessionDetailResponse extends WorkoutSessionSummaryItem {
  readonly evidence_id: string | null;
  readonly sets: readonly WorkoutSetDetail[];
  readonly previous_sets_by_exercise: Readonly<Record<string, readonly PreviousWorkoutSetItem[]>>;
  readonly progression_recommendations: readonly ProgressionRecommendationItem[];
}

export interface MuscleVolumeEntry {
  readonly sets: number;
  readonly completed_sets: number;
  readonly recommended_min_sets: number;
  readonly recommended_max_sets: number;
  readonly recommended_range: string;
  readonly status: "building" | "optimal" | "high" | string;
}

export interface EstimatedOneRmEntry {
  readonly exercise_name: string;
  readonly estimated_1rm_kg: number;
  readonly weight_kg: number;
  readonly reps: number;
  readonly formula: string;
}

export interface SkillTreeRungItem {
  readonly exercise_id: string;
  readonly name: string;
  readonly progression_order: number;
  readonly difficulty: string;
  readonly suggested_reps: string;
  readonly unlocked: boolean;
  readonly completed: boolean;
  readonly best_reps: number;
  readonly best_hold_seconds: number;
}

export interface SkillTreeChain {
  readonly chain: string;
  readonly completed_count: number;
  readonly total_rungs: number;
  readonly rungs: readonly SkillTreeRungItem[];
}

export interface WorkoutAnalyticsResponse {
  readonly days: number;
  readonly timezone: string;
  readonly acsm_volume_guidance: string;
  readonly weekly_set_volume: Readonly<Record<string, MuscleVolumeEntry>>;
  readonly estimated_1rms: Readonly<Record<string, EstimatedOneRmEntry>>;
  readonly consistency_calendar: readonly string[];
  readonly calisthenics_skill_trees: Readonly<Record<string, SkillTreeChain>>;
  readonly source_ids: readonly string[];
}

export interface ActivityLogInput {
  readonly activity_type: OpenApiSchemas["ActivityLogRequest"]["activity_type"];
  readonly duration_minutes?: number;
  readonly distance_km?: number;
  readonly steps?: number;
  readonly hydration_ml?: number;
  readonly gps_summary?: Readonly<Record<string, unknown>>;
  readonly sensor_supported?: boolean;
  readonly evidence_id?: string | null;
}

export interface ActivitySessionItem {
  readonly id: string;
  readonly activity_type: string;
  readonly duration_minutes: number;
  readonly distance_km: number;
  readonly steps: number;
  readonly hydration_ml: number;
  readonly gps_summary: Readonly<Record<string, unknown>>;
  readonly pace_sec_per_km: number | null;
  readonly sensor_supported: boolean;
  readonly sync_provider: string | null;
  readonly external_sync_id: string | null;
  readonly evidence_id: string | null;
  readonly note: string | null;
  readonly recorded_at: string;
  readonly local_date?: string | null;
}

export interface ActivityHistoryResponse {
  readonly days: number;
  readonly activity_type: string | null;
  readonly timezone: string;
  readonly summary: {
    readonly count: number;
    readonly total_duration_minutes: number;
    readonly total_distance_km: number;
    readonly total_steps: number;
  };
  readonly items: readonly ActivitySessionItem[];
}

export interface WearableSyncStatusResponse {
  readonly feature_enabled: boolean;
  readonly consent_type: string;
  readonly consent_granted: boolean;
  readonly synced_count: number;
  readonly recent_events: readonly {
    readonly id: string;
    readonly provider: string;
    readonly external_id: string;
    readonly data_kind: string;
    readonly synced_at: string;
  }[];
}

export interface WearableSyncResult {
  readonly provider: string;
  readonly synced_count: number;
  readonly deduped_count: number;
  readonly xp_awarded_total: number;
  readonly verification_tier: string;
  readonly events: readonly {
    readonly sync_event_id: string;
    readonly external_id: string;
    readonly data_kind: string;
    readonly ingested_id: string;
    readonly xp_awarded: number;
  }[];
}
