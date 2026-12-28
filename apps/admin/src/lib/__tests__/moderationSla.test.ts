import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterAndSortAppeals,
  filterAndSortReports,
  formatSlaCountdown,
  priorityTierBadgeLabel,
  priorityTierSortRank,
  sortModerationReports,
  type FilterableAppeal,
  type SlaSortableItem,
} from "../moderationSla";

describe("moderationSla helpers", () => {
  it("formats SLA countdowns deterministically across open, breached, and closed states", () => {
    const cases: ReadonlyArray<{
      readonly minutes: number;
      readonly breached: boolean;
      readonly status: string;
      readonly expected: string;
    }> = [
      { minutes: 0, breached: false, status: "open", expected: "< 1m left" },
      { minutes: -15, breached: false, status: "open", expected: "< 1m left" },
      { minutes: Number.NaN, breached: false, status: "pending", expected: "< 1m left" },
      { minutes: 45, breached: false, status: "open", expected: "45m left" },
      { minutes: 60, breached: false, status: "open", expected: "1h left" },
      { minutes: 95, breached: false, status: "pending", expected: "1h 35m left" },
      { minutes: 1440, breached: false, status: "open", expected: "1d left" },
      { minutes: 21_540, breached: false, status: "open", expected: "14d 23h left" },
      { minutes: 0, breached: true, status: "open", expected: "SLA Breached" },
      { minutes: 25, breached: true, status: "pending", expected: "SLA Breached" },
      { minutes: 0, breached: false, status: "resolved", expected: "Closed within SLA" },
      { minutes: 0, breached: true, status: "dismissed", expected: "Closed · SLA Breached" },
      { minutes: 0, breached: true, status: "overturned", expected: "Closed · SLA Breached" },
    ];

    for (const tc of cases) {
      assert.equal(
        formatSlaCountdown(tc.minutes, tc.breached, tc.status),
        tc.expected,
        `mismatch for (${tc.minutes}, ${tc.breached}, ${tc.status})`
      );
    }
  });

  it("maps all IT Rules 2021 priority tiers to readable badge labels", () => {
    assert.equal(priorityTierBadgeLabel("critical_child_safety"), "Critical · Child Safety (1h)");
    assert.equal(priorityTierBadgeLabel("self_harm_ed"), "Self-Harm / ED (2h)");
    assert.equal(priorityTierBadgeLabel("urgent_24h"), "Urgent (24h)");
    assert.equal(priorityTierBadgeLabel("standard_15d"), "Standard (15d)");
    assert.equal(priorityTierBadgeLabel("custom_escalation"), "Custom Escalation");
    assert.equal(priorityTierBadgeLabel("  "), "Standard (15d)");
  });

  it("orders priority tier sort ranks from critical_child_safety to unknown", () => {
    const ranks = [
      priorityTierSortRank("critical_child_safety"),
      priorityTierSortRank("self_harm_ed"),
      priorityTierSortRank("urgent_24h"),
      priorityTierSortRank("standard_15d"),
      priorityTierSortRank("other_tier"),
    ];
    assert.deepEqual(ranks, [0, 1, 2, 3, 4]);
  });

  it("sorts critical_child_safety and breached open reports ahead of active and closed items", () => {
    interface TaggedItem extends SlaSortableItem {
      readonly id: string;
    }

    const unsorted: readonly TaggedItem[] = [
      {
        id: "closed-critical",
        priority_tier: "critical_child_safety",
        sla_breached: true,
        sla_remaining_minutes: 0,
        status: "resolved",
        created_at: "2026-12-27T01:00:00Z",
      },
      {
        id: "open-standard-active",
        priority_tier: "standard_15d",
        sla_breached: false,
        sla_remaining_minutes: 5000,
        status: "open",
        created_at: "2026-12-27T02:00:00Z",
      },
      {
        id: "open-urgent-breached",
        priority_tier: "urgent_24h",
        sla_breached: true,
        sla_remaining_minutes: 0,
        status: "open",
        created_at: "2026-12-27T03:00:00Z",
      },
      {
        id: "open-self-harm-active",
        priority_tier: "self_harm_ed",
        sla_breached: false,
        sla_remaining_minutes: 90,
        status: "open",
        created_at: "2026-12-27T04:00:00Z",
      },
      {
        id: "open-standard-breached",
        priority_tier: "standard_15d",
        sla_breached: true,
        sla_remaining_minutes: 0,
        status: "open",
        created_at: "2026-12-27T05:00:00Z",
      },
      {
        id: "open-critical-active",
        priority_tier: "critical_child_safety",
        sla_breached: false,
        sla_remaining_minutes: 40,
        status: "open",
        created_at: "2026-12-27T06:00:00Z",
      },
      {
        id: "open-critical-breached",
        priority_tier: "critical_child_safety",
        sla_breached: true,
        sla_remaining_minutes: 0,
        status: "open",
        created_at: "2026-12-27T07:00:00Z",
      },
    ];

    const sorted = sortModerationReports(unsorted);

    assert.deepEqual(
      sorted.map((item) => item.id),
      [
        "open-critical-breached",
        "open-critical-active",
        "open-urgent-breached",
        "open-standard-breached",
        "open-self-harm-active",
        "open-standard-active",
        "closed-critical",
      ]
    );
    assert.equal(unsorted[0]?.id, "closed-critical");
  });

  it("filters and sorts reports by status (including resolved_hidden) and breached priority", () => {
    interface TaggedReport extends SlaSortableItem {
      readonly id: string;
    }
    const items: readonly TaggedReport[] = [
      { id: "r1", priority_tier: "urgent_24h", sla_breached: true, sla_remaining_minutes: 0, status: "open", created_at: "2026-12-27T01:00:00Z" },
      { id: "r2", priority_tier: "standard_15d", sla_breached: false, sla_remaining_minutes: 500, status: "resolved_hidden", created_at: "2026-12-27T02:00:00Z" },
      { id: "r3", priority_tier: "critical_child_safety", sla_breached: false, sla_remaining_minutes: 30, status: "open", created_at: "2026-12-27T03:00:00Z" },
      { id: "r4", priority_tier: "standard_15d", sla_breached: true, sla_remaining_minutes: 0, status: "dismissed", created_at: "2026-12-27T04:00:00Z" },
    ];

    assert.deepEqual(
      filterAndSortReports(items, "all", "breached").map((r) => r.id),
      ["r1", "r4"]
    );
    assert.deepEqual(
      filterAndSortReports(items, "resolved", "all").map((r) => r.id),
      ["r2"]
    );
    assert.deepEqual(
      filterAndSortReports(items, "open", "critical_child_safety").map((r) => r.id),
      ["r3"]
    );
  });

  it("filters and sorts moderation appeals with pending and breached items first", () => {
    interface TaggedAppeal extends FilterableAppeal {
      readonly id: string;
    }
    const appeals: readonly TaggedAppeal[] = [
      { id: "a-upheld", status: "upheld", sla_breached: true, sla_remaining_minutes: 0, created_at: "2026-12-27T01:00:00Z" },
      { id: "a-pending-ok", status: "pending", sla_breached: false, sla_remaining_minutes: 120, created_at: "2026-12-27T02:00:00Z" },
      { id: "a-pending-breached", status: "pending", sla_breached: true, sla_remaining_minutes: 0, created_at: "2026-12-27T03:00:00Z" },
    ];

    assert.deepEqual(
      filterAndSortAppeals(appeals, "all").map((a) => a.id),
      ["a-pending-breached", "a-pending-ok", "a-upheld"]
    );
    assert.deepEqual(
      filterAndSortAppeals(appeals, "pending").map((a) => a.id),
      ["a-pending-breached", "a-pending-ok"]
    );
  });
});
