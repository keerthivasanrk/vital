import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeRolloutBudgetBreach,
  formatModalityLabel,
  formatRolloutChannelLabel,
  formatRolloutStatusLabel,
  isRolloutBreachingBudget,
  parseAdminAnalyticsDashboard,
  parseReleaseRolloutItem,
  parseReleaseRolloutListResponse,
  rolloutStatusBadgeClass,
} from "../apiParsersPhase10";

const SAMPLE_BUDGETS = {
  launch_crash_free_halt_pct: 99.5,
  api_p95_read_budget_ms: 300,
  api_p95_write_budget_ms: 500,
  telemetry_retention_days: 180,
  staged_rollout_gate_enabled: true,
};

describe("apiParsersPhase10", () => {
  it("parses complete Phase 10 AdminAnalyticsDashboard payloads matching backend schemas", () => {
    const parsed = parseAdminAnalyticsDashboard({
      north_star: {
        weekly_healthy_days_avg: 4.25,
        active_healthy_users_7d: 140,
        total_healthy_days_7d: 595,
      },
      funnels: {
        registered_users: 200,
        onboarded_users: 170,
        first_meal_users: 150,
        first_workout_users: 130,
        coach_enrolled_users: 35,
        paid_users: 42,
        onboarding_pct: 85.0,
        activation_meal_pct: 75.0,
        activation_workout_pct: 65.0,
        paid_conversion_pct: 21.0,
      },
      retention: {
        d1_pct: 72.5,
        d1_cohort_size: 160,
        d7_pct: 54.0,
        d7_cohort_size: 120,
        d30_pct: 38.2,
        d30_cohort_size: 80,
        modality_breakdown: { gym: 64, home: 40, yoga: 28, invalid_neg: -3 },
      },
      guardrails: {
        notification_opt_out_rate_pct: 4.5,
        moderation_report_rate_pct: 0.75,
        enrollment_refund_rate_pct: 1.25,
        safety_escalations_total: 2,
        ai_cost_per_active_user_usd: 0.0325,
        wellbeing_pulse_count: 88,
        wellbeing_avg_energy: 3.9,
        wellbeing_avg_calmness: 4.2,
      },
      budgets: SAMPLE_BUDGETS,
      rollouts: [
        {
          id: "rol-1",
          version: "1.0.2",
          channel: "production",
          rollout_pct: 25,
          crash_free_rate_pct: 99.85,
          p95_read_ms: 142.5,
          p95_write_ms: 210.4,
          status: "active",
          halt_reason: null,
          updated_by: "adm-1",
          created_at: "2026-12-30T00:10:00Z",
          updated_at: "2026-12-30T00:20:00Z",
        },
      ],
    });

    assert.ok(parsed);
    assert.equal(parsed.north_star.weekly_healthy_days_avg, 4.25);
    assert.equal(parsed.north_star.active_healthy_users_7d, 140);
    assert.equal(parsed.funnels.paid_conversion_pct, 21.0);
    assert.equal(parsed.retention.d7_pct, 54.0);
    assert.deepEqual(parsed.retention.modality_breakdown, { gym: 64, home: 40, yoga: 28 });
    assert.equal(parsed.guardrails.wellbeing_avg_calmness, 4.2);
    assert.equal(parsed.budgets.api_p95_read_budget_ms, 300);
    assert.equal(parsed.rollouts.length, 1);
    assert.equal(parsed.rollouts[0]?.status, "active");
    assert.equal(parsed.rollouts[0]?.updated_by, "adm-1");
  });

  it("parses halted rollout payloads and detects crash-free and latency budget breaches", () => {
    const listResp = parseReleaseRolloutListResponse({
      items: [
        {
          id: "rol-halt-1",
          version: "1.0.3",
          channel: "BETA",
          rollout_pct: 50,
          crash_free_rate_pct: 99.1,
          p95_read_ms: 340.0,
          p95_write_ms: 520.0,
          status: "halted",
          halt_reason: "crash_free_rate_pct 99.10% < 99.50% threshold; p95_read_ms 340.0ms > 300ms",
          updated_by: "adm-2",
          created_at: "2026-12-30T00:30:00Z",
          updated_at: "2026-12-30T00:31:00Z",
        },
        {
          id: "rol-done-2",
          version: "1.0.1",
          channel: "production",
          rollout_pct: 100,
          crash_free_rate_pct: 99.95,
          p95_read_ms: 140.0,
          p95_write_ms: 210.0,
          status: "completed",
          halt_reason: null,
          evaluated_by_user_id: "adm-3",
        },
      ],
      total: 2,
      gate_enabled: true,
      budgets: SAMPLE_BUDGETS,
    });

    assert.ok(listResp);
    assert.equal(listResp.total, 2);
    assert.equal(listResp.gate_enabled, true);

    const haltedItem = listResp.items[0];
    const doneItem = listResp.items[1];
    assert.ok(haltedItem && doneItem);
    assert.equal(haltedItem.channel, "beta");
    assert.equal(haltedItem.status, "halted");
    assert.equal(isRolloutBreachingBudget(haltedItem, listResp.budgets), true);
    assert.equal(rolloutStatusBadgeClass(haltedItem.status, true), "badge badge-danger");
    assert.equal(doneItem.updated_by, "adm-3");
    assert.equal(isRolloutBreachingBudget(doneItem, listResp.budgets), false);

    const stealthLatencyBreach = parseReleaseRolloutItem({
      id: "rol-lat",
      version: "1.0.4",
      channel: "staging",
      rollout_pct: 10,
      crash_free_rate_pct: 99.9,
      p95_read_ms: 320,
      p95_write_ms: 200,
      status: "active",
    });
    assert.ok(stealthLatencyBreach);
    assert.equal(isRolloutBreachingBudget(stealthLatencyBreach, SAMPLE_BUDGETS), true);
    assert.equal(rolloutStatusBadgeClass(stealthLatencyBreach.status, true), "badge badge-warning");
    assert.equal(
      describeRolloutBudgetBreach(stealthLatencyBreach, SAMPLE_BUDGETS),
      "p95 read 320.0 ms > 300 ms"
    );
    assert.equal(describeRolloutBudgetBreach(doneItem, SAMPLE_BUDGETS), null);
  });

  it("rejects malformed analytics dashboard and rollout payloads", () => {
    assert.equal(parseAdminAnalyticsDashboard(null), null);
    assert.equal(parseAdminAnalyticsDashboard({}), null);
    assert.equal(parseAdminAnalyticsDashboard({ north_star: {}, funnels: {} }), null);
    assert.equal(parseReleaseRolloutListResponse(null), null);
    assert.equal(parseReleaseRolloutListResponse({ items: "not-an-array" }), null);
    assert.equal(parseReleaseRolloutItem(null), null);
    assert.equal(parseReleaseRolloutItem({ id: "   ", version: "1.0.0", channel: "beta" }), null);
    assert.equal(parseReleaseRolloutItem({ id: "rol-1", version: "", channel: "beta" }), null);
    assert.equal(parseReleaseRolloutItem({ id: "rol-1", version: "1.0.0", channel: "  " }), null);
  });

  it("humanizes rollout statuses, channels, and workout modalities without raw enum leaks", () => {
    assert.equal(formatRolloutStatusLabel("active"), "Active Rollout");
    assert.equal(formatRolloutStatusLabel("completed"), "Completed (100%)");
    assert.equal(formatRolloutStatusLabel("halted"), "Halted");
    assert.equal(formatRolloutStatusLabel("staged"), "Staged");
    assert.equal(formatRolloutStatusLabel("weird_unknown_state"), "Pending Review");

    assert.equal(formatRolloutChannelLabel("beta"), "Beta");
    assert.equal(formatRolloutChannelLabel("production"), "Production");
    assert.equal(formatRolloutChannelLabel("partner_preview"), "Partner Preview");

    assert.equal(formatModalityLabel("gym"), "Gym Strength");
    assert.equal(formatModalityLabel("home"), "Home Workouts");
    assert.equal(formatModalityLabel("yoga"), "Yoga & Mobility");
    assert.equal(formatModalityLabel("trail_running"), "Trail Running");
  });
});
