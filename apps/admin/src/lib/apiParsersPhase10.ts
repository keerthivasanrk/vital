import {
  readBool,
  readNonNegInt,
  readOptStr,
  readStr,
} from "./apiParsersFinancePhase8";
import {
  ROLLOUT_STATUS_VALUES,
  type AdminAnalyticsDashboard,
  type FunnelMetrics,
  type GuardrailMetrics,
  type LaunchBudgetMetrics,
  type NorthStarMetrics,
  type ReleaseRolloutItem,
  type ReleaseRolloutListResponse,
  type RetentionMetrics,
  type RolloutStatus,
} from "./phase10AdminTypes";
import { scrubInlinePii } from "./piiScrubberPhase9";
import { isRecord } from "./problem";

export {
  DEFAULT_LAUNCH_BUDGETS,
  describeRolloutBudgetBreach,
  formatModalityLabel,
  formatRolloutChannelLabel,
  formatRolloutStatusLabel,
  isRolloutBreachingBudget,
  rolloutStatusBadgeClass,
} from "./phase10Labels";

function readNonNegNum(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : fallback;
}

function clampPct(val: number): number {
  return Math.min(100, Math.max(0, val));
}

function parseRolloutStatus(raw: string): RolloutStatus {
  const normalized = raw.trim().toLowerCase();
  if ((ROLLOUT_STATUS_VALUES as readonly string[]).includes(normalized)) {
    return normalized as RolloutStatus;
  }
  return "unknown";
}

function parseModalityMap(raw: unknown): Readonly<Record<string, number>> {
  if (!isRecord(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const cleanKey = k.trim().toLowerCase();
    if (cleanKey && typeof v === "number" && Number.isFinite(v) && v >= 0) {
      out[cleanKey] = Math.trunc(v);
    }
  }
  return out;
}

export function parseLaunchBudgetMetrics(raw: unknown): LaunchBudgetMetrics {
  const src = isRecord(raw) ? raw : {};
  return {
    launch_crash_free_halt_pct: clampPct(readNonNegNum(src, "launch_crash_free_halt_pct", 99.5)),
    api_p95_read_budget_ms: readNonNegInt(src, "api_p95_read_budget_ms", 300),
    api_p95_write_budget_ms: readNonNegInt(src, "api_p95_write_budget_ms", 500),
    telemetry_retention_days: readNonNegInt(src, "telemetry_retention_days", 180),
    staged_rollout_gate_enabled: readBool(src, "staged_rollout_gate_enabled", true),
  };
}

export function parseReleaseRolloutItem(raw: unknown): ReleaseRolloutItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  const version = readStr(raw, "version").trim();
  const channel = readStr(raw, "channel").trim().toLowerCase();
  if (!id || !version || !channel) {
    return null;
  }
  const rawHaltReason = readOptStr(raw, "halt_reason");
  return {
    id,
    version,
    channel,
    rollout_pct: Math.min(100, readNonNegInt(raw, "rollout_pct", 0)),
    crash_free_rate_pct: clampPct(readNonNegNum(raw, "crash_free_rate_pct", 100)),
    p95_read_ms: readNonNegNum(raw, "p95_read_ms", 0),
    p95_write_ms: readNonNegNum(raw, "p95_write_ms", 0),
    status: parseRolloutStatus(readStr(raw, "status", "staged")),
    halt_reason: rawHaltReason ? scrubInlinePii(rawHaltReason) : null,
    updated_by: readOptStr(raw, "updated_by") ?? readOptStr(raw, "evaluated_by_user_id"),
    created_at: readOptStr(raw, "created_at"),
    updated_at: readOptStr(raw, "updated_at"),
  };
}

export function parseReleaseRolloutListResponse(raw: unknown): ReleaseRolloutListResponse | null {
  if (!isRecord(raw) || !Array.isArray(raw.items)) {
    return null;
  }
  const items: ReleaseRolloutItem[] = [];
  for (const row of raw.items) {
    const parsed = parseReleaseRolloutItem(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  const budgets = parseLaunchBudgetMetrics(raw.budgets);
  return {
    items,
    total: Math.max(items.length, readNonNegInt(raw, "total", items.length)),
    gate_enabled: readBool(raw, "gate_enabled", budgets.staged_rollout_gate_enabled),
    budgets,
  };
}

function parseNorthStar(src: Record<string, unknown>): NorthStarMetrics {
  return {
    weekly_healthy_days_avg: readNonNegNum(src, "weekly_healthy_days_avg"),
    active_healthy_users_7d: readNonNegInt(src, "active_healthy_users_7d"),
    total_healthy_days_7d: readNonNegInt(src, "total_healthy_days_7d"),
  };
}

function parseFunnels(src: Record<string, unknown>): FunnelMetrics {
  return {
    registered_users: readNonNegInt(src, "registered_users"),
    onboarded_users: readNonNegInt(src, "onboarded_users"),
    first_meal_users: readNonNegInt(src, "first_meal_users"),
    first_workout_users: readNonNegInt(src, "first_workout_users"),
    coach_enrolled_users: readNonNegInt(src, "coach_enrolled_users"),
    paid_users: readNonNegInt(src, "paid_users"),
    onboarding_pct: clampPct(readNonNegNum(src, "onboarding_pct")),
    activation_meal_pct: clampPct(readNonNegNum(src, "activation_meal_pct")),
    activation_workout_pct: clampPct(readNonNegNum(src, "activation_workout_pct")),
    paid_conversion_pct: clampPct(readNonNegNum(src, "paid_conversion_pct")),
  };
}

function parseRetention(src: Record<string, unknown>): RetentionMetrics {
  return {
    d1_pct: clampPct(readNonNegNum(src, "d1_pct")),
    d1_cohort_size: readNonNegInt(src, "d1_cohort_size"),
    d7_pct: clampPct(readNonNegNum(src, "d7_pct")),
    d7_cohort_size: readNonNegInt(src, "d7_cohort_size"),
    d30_pct: clampPct(readNonNegNum(src, "d30_pct")),
    d30_cohort_size: readNonNegInt(src, "d30_cohort_size"),
    modality_breakdown: parseModalityMap(src.modality_breakdown),
  };
}

function parseGuardrails(src: Record<string, unknown>): GuardrailMetrics {
  return {
    notification_opt_out_rate_pct: clampPct(readNonNegNum(src, "notification_opt_out_rate_pct")),
    moderation_report_rate_pct: clampPct(readNonNegNum(src, "moderation_report_rate_pct")),
    enrollment_refund_rate_pct: clampPct(readNonNegNum(src, "enrollment_refund_rate_pct")),
    safety_escalations_total: readNonNegInt(src, "safety_escalations_total"),
    ai_cost_per_active_user_usd: readNonNegNum(src, "ai_cost_per_active_user_usd"),
    wellbeing_pulse_count: readNonNegInt(src, "wellbeing_pulse_count"),
    wellbeing_avg_energy: readNonNegNum(src, "wellbeing_avg_energy"),
    wellbeing_avg_calmness: readNonNegNum(src, "wellbeing_avg_calmness"),
  };
}

export function parseAdminAnalyticsDashboard(raw: unknown): AdminAnalyticsDashboard | null {
  if (
    !isRecord(raw) ||
    !isRecord(raw.north_star) ||
    !isRecord(raw.funnels) ||
    !isRecord(raw.retention) ||
    !isRecord(raw.guardrails) ||
    !isRecord(raw.budgets) ||
    !Array.isArray(raw.rollouts)
  ) {
    return null;
  }

  const rollouts: ReleaseRolloutItem[] = [];
  for (const row of raw.rollouts) {
    const parsed = parseReleaseRolloutItem(row);
    if (parsed) {
      rollouts.push(parsed);
    }
  }

  return {
    north_star: parseNorthStar(raw.north_star),
    funnels: parseFunnels(raw.funnels),
    retention: parseRetention(raw.retention),
    guardrails: parseGuardrails(raw.guardrails),
    budgets: parseLaunchBudgetMetrics(raw.budgets),
    rollouts,
  };
}
