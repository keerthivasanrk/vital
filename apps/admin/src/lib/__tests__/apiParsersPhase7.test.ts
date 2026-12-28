import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterAndSortFraudSignals,
  maskRef,
  parseFraudSignalAckResult,
  parseNotificationKillSwitchResult,
  parseNotificationMetricsSummary,
  parseVerificationFraudSignals,
  sortFraudSignals,
} from "../apiParsersPhase7";
import type { VerificationFraudSignalItem } from "../phase7AdminTypes";

describe("apiParsersPhase7", () => {
  it("parses NotificationMetricsSummary including all 6 delivery statuses and flags", () => {
    const parsed = parseNotificationMetricsSummary({
      total_events: 42,
      delivery_breakdown: {
        delivered: 20,
        suppressed_quiet: 6,
        suppressed_cap: 5,
        suppressed_done: 4,
        suppressed_ignored: 3,
        suppressed_kill_switch: 4,
      },
      by_category: { hydration: 18, meals: 14, recovery: 10 },
      registered_devices_count: 15,
      devices_by_platform: { android: 10, ios: 5 },
      push_provider: "fcm",
      daily_cap_hard_limit: 4,
      flags: {
        notifications_global_kill_switch: true,
        notifications_push_enabled: false,
        smart_hydration_reminders: true,
      },
    });

    assert.deepEqual(parsed, {
      total_events: 42,
      delivery_breakdown: {
        delivered: 20,
        suppressed_quiet: 6,
        suppressed_cap: 5,
        suppressed_done: 4,
        suppressed_ignored: 3,
        suppressed_kill_switch: 4,
      },
      by_category: { hydration: 18, meals: 14, recovery: 10 },
      registered_devices_count: 15,
      devices_by_platform: { android: 10, ios: 5 },
      push_provider: "fcm",
      daily_cap_hard_limit: 4,
      flags: {
        notifications_global_kill_switch: true,
        notifications_push_enabled: false,
        smart_hydration_reminders: true,
      },
    });
  });

  it("handles malformed or negative NotificationMetricsSummary payloads safely", () => {
    const fallback = parseNotificationMetricsSummary({
      total_events: -10,
      delivery_breakdown: { delivered: 3, suppressed_cap: -2, suppressed_quiet: Number.NaN },
      by_category: { hydration: -1, meals: 2 },
      registered_devices_count: "bad",
      devices_by_platform: null,
      push_provider: "",
      daily_cap_hard_limit: -5,
      flags: "invalid",
    });

    assert.equal(fallback.total_events, 3);
    assert.equal(fallback.delivery_breakdown.delivered, 3);
    assert.equal(fallback.delivery_breakdown.suppressed_cap, 0);
    assert.equal(fallback.delivery_breakdown.suppressed_quiet, 0);
    assert.deepEqual(fallback.by_category, { meals: 2 });
    assert.equal(fallback.registered_devices_count, 0);
    assert.equal(fallback.push_provider, "unknown");
    assert.deepEqual(fallback.flags, {
      notifications_global_kill_switch: false,
      notifications_push_enabled: true,
      smart_hydration_reminders: true,
    });
    assert.equal(parseNotificationMetricsSummary(null).total_events, 0);
  });

  it("parses NotificationKillSwitchResult for pause and resume toggles", () => {
    const paused = parseNotificationKillSwitchResult({
      key: "notifications_global_kill_switch",
      enabled: true,
      db_enabled: true,
      note: "Incident maintenance window",
      updated_at: "2026-12-28T10:30:00Z",
    });
    assert.deepEqual(paused, {
      key: "notifications_global_kill_switch",
      enabled: true,
      db_enabled: true,
      note: "Incident maintenance window",
      updated_at: "2026-12-28T10:30:00Z",
    });

    const resumed = parseNotificationKillSwitchResult({ enabled: false, note: "Resolved" });
    assert.equal(resumed.key, "notifications_global_kill_switch");
    assert.equal(resumed.enabled, false);
    assert.equal(resumed.db_enabled, false);
    assert.equal(resumed.note, "Resolved");
    assert.equal(resumed.updated_at, null);
  });

  it("parses and sorts all 4 fraud signal types (open & high severity first, newest first)", () => {
    const envelope = {
      total: 4,
      items: [
        {
          id: "sig-ack-high",
          user_id: "user-111122223333",
          evidence_id: "ev-111122223333",
          signal_type: "screenshot_suspected",
          severity: "high",
          details: { matched_markers: ["photoshop"], sources: ["exif:Software"] },
          acknowledged: true,
          acknowledged_by: "mod-99998888",
          acknowledged_at: "2026-12-28T11:00:00Z",
          acknowledge_note: "False positive verified",
          created_at: "2026-12-28T10:55:00Z",
        },
        {
          id: "sig-open-med",
          user_id: "user-aaaa1111bbbb",
          evidence_id: "ev-aaaa1111bbbb",
          signal_type: "implausible_velocity",
          severity: "medium",
          details: { speed_kmh: 96.4, activity_type: "running" },
          acknowledged: false,
          created_at: "2026-12-28T10:50:00Z",
        },
        {
          id: "sig-open-high-older",
          user_id: "user-cccc2222dddd",
          evidence_id: "ev-cccc2222dddd",
          signal_type: "velocity_burst",
          severity: "high",
          details: { window_minutes: 15, max_count: 6, recent_count: 7 },
          acknowledged: false,
          created_at: "2026-12-28T10:40:00Z",
        },
        {
          id: "sig-open-high-newer",
          user_id: "user-eeee3333ffff",
          evidence_id: "ev-eeee3333ffff",
          signal_type: "cross_user_duplicate_hash",
          severity: "high",
          details: { matched_evidence_id: "ev-999900001111", hamming_distance: 1 },
          acknowledged: false,
          created_at: "2026-12-28T10:52:00Z",
        },
        { id: "   ", signal_type: "velocity_burst" },
        null,
      ],
    };

    const parsed = parseVerificationFraudSignals(envelope);
    assert.equal(parsed.total, 4);
    assert.deepEqual(
      parsed.items.map((item) => item.id),
      ["sig-open-high-newer", "sig-open-high-older", "sig-open-med", "sig-ack-high"]
    );
    assert.equal(parsed.items[0]?.acknowledged, false);
    assert.equal(parsed.items[3]?.acknowledged_by, "mod-99998888");
    assert.equal(parsed.items[3]?.acknowledge_note, "False positive verified");

    const openOnly = filterAndSortFraudSignals(parsed.items, "open", "all");
    assert.deepEqual(
      openOnly.map((i) => i.id),
      ["sig-open-high-newer", "sig-open-high-older", "sig-open-med"]
    );

    const dupOnly = filterAndSortFraudSignals(parsed.items, "open", "cross_user_duplicate_hash");
    assert.deepEqual(
      dupOnly.map((i) => i.id),
      ["sig-open-high-newer"]
    );
  });

  it("sorts tie-broken fraud signals deterministically and masks user/evidence refs", () => {
    const items: readonly VerificationFraudSignalItem[] = [
      {
        id: "sig-low",
        user_id: "u-1",
        evidence_id: null,
        signal_type: "implausible_velocity",
        severity: "low",
        details: {},
        acknowledged: false,
        acknowledged_by: null,
        acknowledged_at: null,
        acknowledge_note: null,
        created_at: "2026-12-28T12:00:00Z",
      },
      {
        id: "sig-high",
        user_id: "u-2",
        evidence_id: "ev-2",
        signal_type: "velocity_burst",
        severity: "high",
        details: {},
        acknowledged: false,
        acknowledged_by: null,
        acknowledged_at: null,
        acknowledge_note: null,
        created_at: "2026-12-28T09:00:00Z",
      },
    ];
    assert.deepEqual(
      sortFraudSignals(items).map((s) => s.id),
      ["sig-high", "sig-low"]
    );

    const acked = parseFraudSignalAckResult(
      {
        id: "sig-high",
        user_id: "u-2",
        evidence_id: "ev-2",
        signal_type: "velocity_burst",
        severity: "high",
        acknowledged: true,
        acknowledged_by: "mod-1",
        acknowledged_at: "2026-12-28T12:05:00Z",
        acknowledge_note: "Reviewed",
        created_at: "2026-12-28T09:00:00Z",
      },
      "sig-high"
    );
    assert.equal(acked.acknowledged, true);
    assert.equal(acked.acknowledge_note, "Reviewed");

    assert.equal(maskRef(null), "N/A");
    assert.equal(maskRef("u-1"), "***");
    assert.equal(maskRef("user-123"), "us***23");
    assert.equal(maskRef("12345678-90ab-cdef-1234-567890abcdef"), "123456...cdef");
  });
});
