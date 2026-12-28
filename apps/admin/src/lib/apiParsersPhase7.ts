import type {
  FraudSignalFilter,
  FraudSignalTypeFilter,
  NotificationDeliveryBreakdown,
  NotificationKillSwitchResult,
  NotificationMetricsSummary,
  VerificationFraudSignalItem,
  VerificationFraudSignalsResponse,
} from "./phase7AdminTypes";
import { isRecord } from "./problem";

const SEVERITY_RANK: Readonly<Record<string, number>> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function readStr(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key];
  return typeof val === "string" ? val : fallback;
}

function readOptStr(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

function readNonNegInt(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.floor(val) : fallback;
}

function readBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const val = obj[key];
  return typeof val === "boolean" ? val : fallback;
}

function readCountMap(raw: unknown): Readonly<Record<string, number>> {
  if (!isRecord(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function parseTimestampMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function maskRef(value: string | null): string {
  if (!value) {
    return "N/A";
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return "N/A";
  }
  if (trimmed.length <= 4) {
    return "***";
  }
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

export function parseNotificationMetricsSummary(raw: unknown): NotificationMetricsSummary {
  const src = isRecord(raw) ? raw : {};
  const breakdownRaw = isRecord(src.delivery_breakdown) ? src.delivery_breakdown : {};
  const flagsRaw = isRecord(src.flags) ? src.flags : {};

  const delivery_breakdown: NotificationDeliveryBreakdown = {
    delivered: readNonNegInt(breakdownRaw, "delivered"),
    suppressed_quiet: readNonNegInt(breakdownRaw, "suppressed_quiet"),
    suppressed_cap: readNonNegInt(breakdownRaw, "suppressed_cap"),
    suppressed_done: readNonNegInt(breakdownRaw, "suppressed_done"),
    suppressed_ignored: readNonNegInt(breakdownRaw, "suppressed_ignored"),
    suppressed_kill_switch: readNonNegInt(breakdownRaw, "suppressed_kill_switch"),
  };

  const sumBreakdown =
    delivery_breakdown.delivered +
    delivery_breakdown.suppressed_quiet +
    delivery_breakdown.suppressed_cap +
    delivery_breakdown.suppressed_done +
    delivery_breakdown.suppressed_ignored +
    delivery_breakdown.suppressed_kill_switch;

  return {
    total_events: readNonNegInt(src, "total_events", sumBreakdown),
    delivery_breakdown,
    by_category: readCountMap(src.by_category),
    registered_devices_count: readNonNegInt(src, "registered_devices_count"),
    devices_by_platform: readCountMap(src.devices_by_platform),
    push_provider: readStr(src, "push_provider", "unknown") || "unknown",
    daily_cap_hard_limit: readNonNegInt(src, "daily_cap_hard_limit"),
    flags: {
      notifications_global_kill_switch: readBool(flagsRaw, "notifications_global_kill_switch", false),
      notifications_push_enabled: readBool(flagsRaw, "notifications_push_enabled", true),
      smart_hydration_reminders: readBool(flagsRaw, "smart_hydration_reminders", true),
    },
  };
}

export function parseNotificationKillSwitchResult(raw: unknown): NotificationKillSwitchResult {
  const src = isRecord(raw) ? raw : {};
  const enabled = readBool(src, "enabled", false);
  return {
    key: readStr(src, "key", "notifications_global_kill_switch") || "notifications_global_kill_switch",
    enabled,
    db_enabled: readBool(src, "db_enabled", enabled),
    note: readStr(src, "note"),
    updated_at: readOptStr(src, "updated_at"),
  };
}

export function parseFraudSignalItem(raw: unknown): VerificationFraudSignalItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    user_id: readStr(raw, "user_id"),
    evidence_id: readOptStr(raw, "evidence_id"),
    signal_type: readStr(raw, "signal_type", "unknown") || "unknown",
    severity: readStr(raw, "severity", "medium") || "medium",
    details: isRecord(raw.details) ? raw.details : {},
    acknowledged: readBool(raw, "acknowledged", false),
    acknowledged_by: readOptStr(raw, "acknowledged_by"),
    acknowledged_at: readOptStr(raw, "acknowledged_at"),
    acknowledge_note: readOptStr(raw, "acknowledge_note"),
    created_at: readStr(raw, "created_at"),
  };
}

export function compareFraudSignals(
  a: VerificationFraudSignalItem,
  b: VerificationFraudSignalItem
): number {
  const ackDiff = (a.acknowledged ? 1 : 0) - (b.acknowledged ? 1 : 0);
  if (ackDiff !== 0) {
    return ackDiff;
  }
  const sevA = SEVERITY_RANK[a.severity.trim().toLowerCase()] ?? 4;
  const sevB = SEVERITY_RANK[b.severity.trim().toLowerCase()] ?? 4;
  if (sevA !== sevB) {
    return sevA - sevB;
  }
  const timeDiff = parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  const isoDiff = b.created_at.localeCompare(a.created_at);
  if (isoDiff !== 0) {
    return isoDiff;
  }
  return a.id.localeCompare(b.id);
}

export function sortFraudSignals(
  signals: readonly VerificationFraudSignalItem[]
): readonly VerificationFraudSignalItem[] {
  return [...signals].sort(compareFraudSignals);
}

export function filterAndSortFraudSignals(
  signals: readonly VerificationFraudSignalItem[],
  ackFilter: FraudSignalFilter,
  typeFilter: FraudSignalTypeFilter
): readonly VerificationFraudSignalItem[] {
  const filtered = signals.filter((item) => {
    if (ackFilter === "open" && item.acknowledged) {
      return false;
    }
    if (ackFilter === "acknowledged" && !item.acknowledged) {
      return false;
    }
    if (typeFilter !== "all" && item.signal_type !== typeFilter) {
      return false;
    }
    return true;
  });
  return sortFraudSignals(filtered);
}

export function parseVerificationFraudSignals(raw: unknown): VerificationFraudSignalsResponse {
  const rows = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!rows) {
    return { items: [], total: 0 };
  }
  const parsed: VerificationFraudSignalItem[] = [];
  for (const row of rows) {
    const item = parseFraudSignalItem(row);
    if (item) {
      parsed.push(item);
    }
  }
  const items = sortFraudSignals(parsed);
  const rawTotal = isRecord(raw) ? readNonNegInt(raw, "total", items.length) : items.length;
  return {
    items,
    total: Math.max(items.length, rawTotal),
  };
}

export function parseFraudSignalAckResult(
  raw: unknown,
  fallbackId = ""
): VerificationFraudSignalItem {
  const parsed = parseFraudSignalItem(raw);
  if (parsed) {
    return parsed;
  }
  return {
    id: fallbackId,
    user_id: "",
    evidence_id: null,
    signal_type: "unknown",
    severity: "medium",
    details: {},
    acknowledged: true,
    acknowledged_by: null,
    acknowledged_at: null,
    acknowledge_note: null,
    created_at: "",
  };
}
