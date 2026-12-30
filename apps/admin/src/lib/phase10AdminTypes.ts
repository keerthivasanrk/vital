export const ROLLOUT_STATUS_VALUES = ["active", "completed", "halted", "staged"] as const;

export type RolloutStatus = (typeof ROLLOUT_STATUS_VALUES)[number] | "unknown";

export const ROLLOUT_CHANNEL_OPTIONS = ["beta", "staging", "production"] as const;

export type RolloutChannelOption = (typeof ROLLOUT_CHANNEL_OPTIONS)[number];

export interface NorthStarMetrics {
  readonly weekly_healthy_days_avg: number;
  readonly active_healthy_users_7d: number;
  readonly total_healthy_days_7d: number;
}

export interface FunnelMetrics {
  readonly registered_users: number;
  readonly onboarded_users: number;
  readonly first_meal_users: number;
  readonly first_workout_users: number;
  readonly coach_enrolled_users: number;
  readonly paid_users: number;
  readonly onboarding_pct: number;
  readonly activation_meal_pct: number;
  readonly activation_workout_pct: number;
  readonly paid_conversion_pct: number;
}

export interface RetentionMetrics {
  readonly d1_pct: number;
  readonly d1_cohort_size: number;
  readonly d7_pct: number;
  readonly d7_cohort_size: number;
  readonly d30_pct: number;
  readonly d30_cohort_size: number;
  readonly modality_breakdown: Readonly<Record<string, number>>;
}

export interface GuardrailMetrics {
  readonly notification_opt_out_rate_pct: number;
  readonly moderation_report_rate_pct: number;
  readonly enrollment_refund_rate_pct: number;
  readonly safety_escalations_total: number;
  readonly ai_cost_per_active_user_usd: number;
  readonly wellbeing_pulse_count: number;
  readonly wellbeing_avg_energy: number;
  readonly wellbeing_avg_calmness: number;
}

export interface LaunchBudgetMetrics {
  readonly launch_crash_free_halt_pct: number;
  readonly api_p95_read_budget_ms: number;
  readonly api_p95_write_budget_ms: number;
  readonly telemetry_retention_days: number;
  readonly staged_rollout_gate_enabled: boolean;
}

export interface ReleaseRolloutItem {
  readonly id: string;
  readonly version: string;
  readonly channel: string;
  readonly rollout_pct: number;
  readonly crash_free_rate_pct: number;
  readonly p95_read_ms: number;
  readonly p95_write_ms: number;
  readonly status: RolloutStatus;
  readonly halt_reason: string | null;
  readonly updated_by: string | null;
  readonly created_at: string | null;
  readonly updated_at: string | null;
}

export interface ReleaseRolloutListResponse {
  readonly items: readonly ReleaseRolloutItem[];
  readonly total: number;
  readonly gate_enabled: boolean;
  readonly budgets: LaunchBudgetMetrics;
}

export interface RolloutEvaluatePayload {
  readonly version: string;
  readonly channel: string;
  readonly rollout_pct: number;
  readonly crash_free_rate_pct: number;
  readonly p95_read_ms: number;
  readonly p95_write_ms: number;
}

export interface AdminAnalyticsDashboard {
  readonly north_star: NorthStarMetrics;
  readonly funnels: FunnelMetrics;
  readonly retention: RetentionMetrics;
  readonly guardrails: GuardrailMetrics;
  readonly budgets: LaunchBudgetMetrics;
  readonly rollouts: readonly ReleaseRolloutItem[];
}

export type AdminAnalyticsDashboardResponse = AdminAnalyticsDashboard;
