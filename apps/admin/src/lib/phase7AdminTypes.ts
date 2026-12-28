export const NOTIFICATION_DELIVERY_STATUSES = [
  "delivered",
  "suppressed_quiet",
  "suppressed_cap",
  "suppressed_done",
  "suppressed_ignored",
  "suppressed_kill_switch",
] as const;

export type NotificationDeliveryStatus = (typeof NOTIFICATION_DELIVERY_STATUSES)[number];

export interface NotificationDeliveryBreakdown {
  readonly delivered: number;
  readonly suppressed_quiet: number;
  readonly suppressed_cap: number;
  readonly suppressed_done: number;
  readonly suppressed_ignored: number;
  readonly suppressed_kill_switch: number;
}

export interface NotificationFlagsSummary {
  readonly notifications_global_kill_switch: boolean;
  readonly notifications_push_enabled: boolean;
  readonly smart_hydration_reminders: boolean;
}

export interface NotificationMetricsSummary {
  readonly total_events: number;
  readonly delivery_breakdown: NotificationDeliveryBreakdown;
  readonly by_category: Readonly<Record<string, number>>;
  readonly registered_devices_count: number;
  readonly devices_by_platform: Readonly<Record<string, number>>;
  readonly push_provider: string;
  readonly daily_cap_hard_limit: number;
  readonly flags: NotificationFlagsSummary;
}

export interface NotificationKillSwitchPayload {
  readonly enabled: boolean;
  readonly note: string;
}

export interface NotificationKillSwitchResult {
  readonly key: string;
  readonly enabled: boolean;
  readonly db_enabled: boolean;
  readonly note: string;
  readonly updated_at: string | null;
}

export const FRAUD_SIGNAL_TYPES = [
  "cross_user_duplicate_hash",
  "velocity_burst",
  "implausible_velocity",
  "screenshot_suspected",
] as const;

export type KnownFraudSignalType = (typeof FRAUD_SIGNAL_TYPES)[number];
export type FraudSignalSeverity = "high" | "medium" | "low" | string;
export type FraudSignalFilter = "open" | "acknowledged" | "all";
export type FraudSignalTypeFilter = "all" | KnownFraudSignalType;

export interface VerificationFraudSignalItem {
  readonly id: string;
  readonly user_id: string;
  readonly evidence_id: string | null;
  readonly signal_type: string;
  readonly severity: FraudSignalSeverity;
  readonly details: Readonly<Record<string, unknown>>;
  readonly acknowledged: boolean;
  readonly acknowledged_by: string | null;
  readonly acknowledged_at: string | null;
  readonly acknowledge_note: string | null;
  readonly created_at: string;
}

export interface VerificationFraudSignalsResponse {
  readonly items: readonly VerificationFraudSignalItem[];
  readonly total: number;
}

export interface FraudSignalQuery {
  readonly signal_type?: string;
  readonly severity?: string;
  readonly acknowledged?: boolean;
  readonly limit?: number;
}

export interface FraudSignalAckPayload {
  readonly note?: string;
}
