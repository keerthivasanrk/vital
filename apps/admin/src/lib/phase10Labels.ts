import type { LaunchBudgetMetrics, ReleaseRolloutItem } from "./phase10AdminTypes";

export const DEFAULT_LAUNCH_BUDGETS: LaunchBudgetMetrics = {
  launch_crash_free_halt_pct: 99.5,
  api_p95_read_budget_ms: 300,
  api_p95_write_budget_ms: 500,
  telemetry_retention_days: 180,
  staged_rollout_gate_enabled: true,
};

const STATUS_LABELS: Readonly<Record<string, string>> = {
  active: "Active Rollout",
  completed: "Completed (100%)",
  halted: "Halted",
  staged: "Staged",
  unknown: "Pending Review",
};

const CHANNEL_LABELS: Readonly<Record<string, string>> = {
  production: "Production",
  beta: "Beta",
  staging: "Staging",
  internal: "Internal",
};

const MODALITY_LABELS: Readonly<Record<string, string>> = {
  gym: "Gym Strength",
  home: "Home Workouts",
  calisthenics: "Calisthenics",
  running: "Running",
  cycling: "Cycling",
  yoga: "Yoga & Mobility",
  cardio: "Cardio",
  strength: "Strength",
  pilates: "Pilates",
  swimming: "Swimming",
  walking: "Walking",
  mobility: "Mobility",
};

export function toTitleWords(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[_-]+/g, " ");
  if (!cleaned) {
    return fallback;
  }
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatRolloutStatusLabel(status: string): string {
  const key = status.trim().toLowerCase();
  return STATUS_LABELS[key] ?? "Pending Review";
}

export function formatRolloutChannelLabel(channel: string): string {
  const key = channel.trim().toLowerCase();
  return CHANNEL_LABELS[key] ?? toTitleWords(key, "Unknown Channel");
}

export function formatModalityLabel(modality: string): string {
  const key = modality.trim().toLowerCase();
  return MODALITY_LABELS[key] ?? toTitleWords(key, "General Activity");
}

export function rolloutStatusBadgeClass(status: string, breachingBudget = false): string {
  const key = status.trim().toLowerCase();
  if (key === "halted") {
    return "badge badge-danger";
  }
  if (breachingBudget) {
    return "badge badge-warning";
  }
  if (key === "active" || key === "completed") {
    return "badge badge-accent";
  }
  return "badge badge-warning";
}

export function isRolloutBreachingBudget(
  item: ReleaseRolloutItem,
  budgets: LaunchBudgetMetrics
): boolean {
  return (
    item.status === "halted" ||
    item.crash_free_rate_pct < budgets.launch_crash_free_halt_pct ||
    item.p95_read_ms > budgets.api_p95_read_budget_ms ||
    item.p95_write_ms > budgets.api_p95_write_budget_ms
  );
}

export function describeRolloutBudgetBreach(
  item: ReleaseRolloutItem,
  budgets: LaunchBudgetMetrics
): string | null {
  if (item.halt_reason) {
    return item.halt_reason;
  }
  const reasons: string[] = [];
  if (item.crash_free_rate_pct < budgets.launch_crash_free_halt_pct) {
    reasons.push(
      `Crash-free ${item.crash_free_rate_pct.toFixed(2)}% < ${budgets.launch_crash_free_halt_pct.toFixed(1)}%`
    );
  }
  if (item.p95_read_ms > budgets.api_p95_read_budget_ms) {
    reasons.push(
      `p95 read ${item.p95_read_ms.toFixed(1)} ms > ${budgets.api_p95_read_budget_ms} ms`
    );
  }
  if (item.p95_write_ms > budgets.api_p95_write_budget_ms) {
    reasons.push(
      `p95 write ${item.p95_write_ms.toFixed(1)} ms > ${budgets.api_p95_write_budget_ms} ms`
    );
  }
  return reasons.length > 0 ? reasons.join("; ") : null;
}
