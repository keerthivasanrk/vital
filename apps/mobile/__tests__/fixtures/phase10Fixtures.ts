import type {
  CoachActionPreview,
  FoodItem,
  RecoveryOverviewResponse,
} from "@/src/lib/api";

export const SAMPLE_FOOD_OATS: FoodItem = {
  id: "f-1",
  canonical_name: "Oats",
  category: "grains",
  default_serving_g: 50,
  calories_per_100g: 380,
  protein_g_per_100g: 13,
  carbs_g_per_100g: 66,
  fat_g_per_100g: 7,
  fibre_g_per_100g: 10,
};

export function makeCoachPreview(status: "pending" | "committed"): CoachActionPreview {
  return {
    id: "prev-1",
    session_id: "sess-1",
    action_type: "switch_workout_to_home",
    title: "Switch to Home",
    summary: "Adapt session",
    payload: {},
    status,
    requires_confirmation: true,
    can_undo: status === "committed",
    idempotency_key: "vita-commit-prev-1",
    created_at: "2026-12-30T00:00:00Z",
    committed_at: status === "committed" ? "2026-12-30T00:01:00Z" : null,
    undone_at: null,
  };
}

export const SAMPLE_RECOVERY_OVERVIEW_EMPTY: RecoveryOverviewResponse = {
  date: "2026-12-30",
  timezone: "Asia/Kolkata",
  sleep_summary: {
    days: 7,
    count: 0,
    avg_duration_hours: null,
    aasm_min_hours: 7,
    aasm_max_hours: 9,
    within_target_count: 0,
    bedtime_spread_minutes: null,
    consistency_label: "building",
  },
  recent_sleep_logs: [],
  today_readiness: null,
  recent_recovery_sessions: [],
  recovery_grace_days_remaining: 2,
  is_planned_recovery_day: false,
  protocol_catalog: {},
  source_ids: [],
};
