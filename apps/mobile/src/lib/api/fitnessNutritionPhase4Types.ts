import type { HydrationToday } from "@/src/lib/api/fitnessNutritionTypes";

export * from "@/src/lib/api/fitnessNutritionPhase4WorkoutTypes";
export * from "@/src/lib/api/fitnessNutritionPhase4TrainTypes";

export type HydrationBeverageType =
  | "water"
  | "ors_electrolyte"
  | "coconut_water"
  | "milk"
  | "buttermilk"
  | "tea"
  | "coffee"
  | "custom";

export interface HydrationBeverageOption {
  readonly key: HydrationBeverageType | string;
  readonly label: string;
  readonly factor: number;
  readonly sodium_mg: number;
  readonly potassium_mg: number;
  readonly reference_ml: number;
}

export interface HydrationPresetItem {
  readonly id: string;
  readonly label: string;
  readonly volume_ml: number;
  readonly beverage_type: HydrationBeverageType | string;
  readonly is_default: boolean;
  readonly is_custom?: boolean;
  readonly updated_at?: string | null;
}

export interface HydrationPresetUpsertInput {
  readonly id?: string | null;
  readonly label: string;
  readonly volume_ml: number;
  readonly beverage_type?: HydrationBeverageType;
  readonly is_default?: boolean;
}

export interface HydrationPresetUpsertResponse {
  readonly preset: HydrationPresetItem;
  readonly presets: readonly HydrationPresetItem[];
}

export interface HydrationLogOptions {
  readonly beverage_type?: HydrationBeverageType;
  readonly hydration_factor?: number;
  readonly electrolytes?: Readonly<Record<string, number>>;
  readonly note?: string;
  readonly idempotencyKey?: string;
}

export interface HydrationElectrolytes {
  readonly sodium_mg?: number;
  readonly potassium_mg?: number;
  readonly [key: string]: number | undefined;
}

export interface HydrationTimelineItem {
  readonly id: string;
  readonly amount_ml: number;
  readonly effective_ml?: number;
  readonly beverage_type?: HydrationBeverageType | string;
  readonly hydration_factor?: number;
  readonly electrolytes?: HydrationElectrolytes;
  readonly note?: string | null;
  readonly evidence_id: string | null;
  readonly verification_label: string;
  readonly recorded_at: string;
}

export interface HydrationTodayV2 extends Omit<HydrationToday, "timeline"> {
  readonly effective_logged_ml?: number;
  readonly electrolytes_today?: {
    readonly sodium_mg: number;
    readonly potassium_mg: number;
  };
  readonly eah_caution_note?: string;
  readonly hourly_clearance_cap_ml?: number;
  readonly conservative_mode?: boolean;
  readonly conservative_notes?: readonly string[];
  readonly source_ids?: readonly string[];
  readonly beverage_catalog?: Readonly<Record<string, HydrationBeverageOption>>;
  readonly presets?: readonly HydrationPresetItem[];
  readonly timeline: readonly HydrationTimelineItem[];
}

export interface HydrationHistoryItem {
  readonly date: string;
  readonly logged_ml: number;
  readonly effective_ml: number;
  readonly entries_count: number;
}

export interface HydrationHistoryResponse {
  readonly days: number;
  readonly timezone: string;
  readonly history: readonly HydrationHistoryItem[];
}

export type HydrationReminderSkipReason =
  | "recent_log_cooldown"
  | "quiet_hours_active"
  | "goal_reached"
  | "daily_cap_reached"
  | "smart_reminders_disabled";

export interface HydrationReminderSchedule {
  readonly date: string;
  readonly timezone: string;
  readonly logged_ml: number;
  readonly effective_logged_ml: number;
  readonly target_ml: number;
  readonly enabled: boolean;
  readonly scheduled_times: readonly string[];
  readonly next_reminder_time: string | null;
  readonly suppressed: boolean;
  readonly suppressed_reasons: readonly (HydrationReminderSkipReason | string)[];
  readonly post_workout_boost: boolean;
  readonly post_workout_boost_note: string | null;
  readonly daily_cap: number;
  readonly quiet_hours: {
    readonly start: string;
    readonly end: string;
  };
  readonly cooldown_minutes: number;
  readonly remaining_ml: number;
}

export type RecoveryProtocolCategory = "breathwork" | "mobility" | "wind_down";
export type ReadinessBand = "recover" | "steady" | "primed";
export type SleepSource = "manual" | "healthkit" | "health_connect" | "wearable";

export interface RecoveryProtocolItem {
  readonly key: string;
  readonly title: string;
  readonly category: RecoveryProtocolCategory | string;
  readonly duration_minutes: number;
  readonly steps: readonly string[];
}

export interface SleepLogItem {
  readonly id: string;
  readonly log_date: string;
  readonly bedtime_utc: string;
  readonly wake_time_utc: string;
  readonly duration_hours: number;
  readonly within_aasm_target: boolean;
  readonly quality_1_to_5: number;
  readonly source: SleepSource | string;
  readonly created_at: string;
  readonly aasm_min_hours?: number;
  readonly aasm_max_hours?: number;
}

export interface SleepSummary {
  readonly days: number;
  readonly count: number;
  readonly avg_duration_hours: number | null;
  readonly aasm_min_hours: number;
  readonly aasm_max_hours: number;
  readonly within_target_count: number;
  readonly bedtime_spread_minutes: number | null;
  readonly consistency_label: "consistent" | "moderate" | "variable" | string | null;
}

export interface SleepLogListResponse {
  readonly days: number;
  readonly summary: SleepSummary;
  readonly items: readonly SleepLogItem[];
}

export interface SleepLogCreateInput {
  readonly log_date?: string | null;
  readonly bedtime_utc?: string | null;
  readonly wake_time_utc?: string | null;
  readonly duration_hours?: number | null;
  readonly quality_1_to_5?: number;
  readonly source?: SleepSource;
}

export interface ReadinessCheckinItem {
  readonly id: string;
  readonly checkin_date: string;
  readonly score: number;
  readonly band: ReadinessBand | string;
  readonly weights: Readonly<Record<string, number>>;
  readonly inputs: Readonly<Record<string, number | null>>;
  readonly recommendation: string;
  readonly suggests_recovery_scale: boolean;
  readonly source_ids: readonly string[];
  readonly formula_version?: string;
  readonly created_at: string;
}

export interface ReadinessCheckinInput {
  readonly sleep_hours: number;
  readonly soreness_1_to_5: number;
  readonly stress_1_to_5: number;
  readonly resting_hr_delta?: number | null;
  readonly checkin_date?: string | null;
}

export type RecoveryCheckinResponse = ReadinessCheckinItem;

export interface ReadinessCheckinListResponse {
  readonly days: number;
  readonly latest: ReadinessCheckinItem | null;
  readonly items: readonly ReadinessCheckinItem[];
}

export interface RecoverySessionItem {
  readonly id: string;
  readonly protocol_key: string;
  readonly protocol_title: string;
  readonly category: RecoveryProtocolCategory | string;
  readonly duration_minutes: number;
  readonly note: string | null;
  readonly completed_at: string;
  readonly momentum_counted?: boolean;
}

export interface RecoverySessionCreateInput {
  readonly protocol_key: string;
  readonly duration_minutes?: number | null;
  readonly note?: string | null;
}

export interface RecoveryOverviewResponse {
  readonly date: string;
  readonly timezone: string;
  readonly sleep_summary: SleepSummary;
  readonly recent_sleep_logs: readonly SleepLogItem[];
  readonly today_readiness: ReadinessCheckinItem | null;
  readonly recent_recovery_sessions: readonly RecoverySessionItem[];
  readonly recovery_grace_days_remaining: number;
  readonly is_planned_recovery_day: boolean;
  readonly protocol_catalog: Readonly<Record<string, RecoveryProtocolItem>>;
  readonly source_ids: readonly string[];
}
