import type {
  PlannedExerciseItem,
  WorkoutSessionSummaryItem,
  WorkoutSetDetail,
} from "@/src/lib/api/fitnessNutritionPhase4WorkoutTypes";

export interface TodayWorkoutSessionItem {
  readonly id: string;
  readonly plan_id?: string | null;
  readonly scheduled_date?: string;
  readonly title: string;
  readonly training_style: string;
  readonly status: string;
  readonly is_deload?: boolean;
  readonly readiness_adjusted?: boolean;
  readonly planned_exercises: readonly PlannedExerciseItem[];
  readonly started_at?: string | null;
  readonly completed_at?: string | null;
}

export interface NewPersonalRecordAward {
  readonly exercise_name: string;
  readonly record_type: string;
  readonly value: number;
  readonly previous_value: number | null;
}

export interface WorkoutSessionUpdateResponse
  extends Omit<
    WorkoutSessionSummaryItem,
    | "plan_id"
    | "scheduled_date"
    | "is_deload"
    | "readiness_adjusted"
    | "session_notes"
    | "perceived_rpe"
    | "planned_exercises"
    | "started_at"
    | "completed_at"
  > {
  readonly plan_id?: string | null;
  readonly scheduled_date?: string;
  readonly is_deload?: boolean;
  readonly readiness_adjusted?: boolean;
  readonly session_notes?: string | null;
  readonly perceived_rpe?: number | null;
  readonly planned_exercises?: readonly PlannedExerciseItem[];
  readonly started_at?: string | null;
  readonly completed_at?: string | null;
  readonly sets?: readonly WorkoutSetDetail[];
  readonly new_personal_records?: readonly {
    readonly exercise_name: string;
    readonly value: number;
    readonly previous_value: number | null;
  }[];
  readonly new_prs?: readonly NewPersonalRecordAward[];
  readonly xp_award?: {
    readonly xp_amount?: number;
    readonly verification_tier?: string;
    readonly battle_eligible?: boolean;
  } | null;
}

export interface PersonalRecordItem {
  readonly id: string;
  readonly exercise_name: string;
  readonly record_type: string;
  readonly value: number;
  readonly previous_value?: number | null;
  readonly achieved_at?: string;
}
