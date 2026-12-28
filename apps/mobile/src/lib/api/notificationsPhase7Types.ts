export type NotificationTone = "gentle" | "direct" | "quiet";
export type NotificationActionType = "add_water_250ml" | "mark_done" | "snooze_30m" | "dismiss";

export type NotificationCategory =
  | "hydration"
  | "meals"
  | "workouts"
  | "recovery"
  | "weigh_in"
  | "check_ins"
  | "battles"
  | "social"
  | "coach_messages"
  | "system"
  | "daily_drop";

export type NotificationSuppressReason =
  | "global_kill_switch"
  | "category_opted_out"
  | "quiet_hours_active"
  | "ignored_category_backoff"
  | "hydration_logged_recently"
  | "workout_completed_today"
  | "daily_drop_already_claimed"
  | "daily_cap_reached"
  | "smart_reminders_disabled"
  | "goal_reached"
  | "recent_log_cooldown";

export interface NotificationActionButton {
  readonly id: string;
  readonly label: string;
  readonly action: NotificationActionType | string;
}

export interface NotificationItemV2 {
  readonly id: string;
  readonly category: NotificationCategory | string;
  readonly title: string;
  readonly body: string;
  readonly is_read: boolean;
  readonly deep_link?: string | null;
  readonly action_buttons?: readonly NotificationActionButton[];
  readonly delivery_channel?: string;
  readonly push_status?: string;
  readonly tone?: NotificationTone | string;
  readonly delivered_at: string;
  readonly dismissed_at?: string | null;
}

export interface NotificationPreferencesResponse {
  readonly workout_reminders: boolean;
  readonly meal_reminders: boolean;
  readonly hydration_reminders: boolean;
  readonly social_notifications: boolean;
  readonly recovery_reminders: boolean;
  readonly weekly_weighin_reminders: boolean;
  readonly checkin_reminders: boolean;
  readonly battle_notifications: boolean;
  readonly coach_notifications: boolean;
  readonly daily_drop_notifications: boolean;
  readonly push_enabled: boolean;
  readonly daily_cap: number;
  readonly hard_daily_cap_limit: number;
  readonly preferred_tone: NotificationTone | string;
  readonly smart_suppression_enabled: boolean;
  readonly ignored_categories: Readonly<Record<string, number>>;
  readonly prime_prompt_shown: boolean;
  readonly quiet_hours_start: string;
  readonly quiet_hours_end: string;
  readonly updated?: boolean;
}

export interface NotificationPreferencesUpdateInput {
  readonly workout_reminders?: boolean;
  readonly meal_reminders?: boolean;
  readonly hydration_reminders?: boolean;
  readonly social_notifications?: boolean;
  readonly recovery_reminders?: boolean;
  readonly weekly_weighin_reminders?: boolean;
  readonly checkin_reminders?: boolean;
  readonly battle_notifications?: boolean;
  readonly coach_notifications?: boolean;
  readonly daily_drop_notifications?: boolean;
  readonly push_enabled?: boolean;
  readonly daily_cap?: number;
  readonly preferred_tone?: NotificationTone;
  readonly smart_suppression_enabled?: boolean;
  readonly prime_prompt_shown?: boolean;
  readonly quiet_hours_start?: string;
  readonly quiet_hours_end?: string;
}

export interface NotificationActionResponse {
  readonly action: NotificationActionType | string;
  readonly applied: boolean;
  readonly notification: NotificationItemV2;
  readonly hydration_entry?: Readonly<Record<string, unknown>>;
  readonly task_id?: string;
  readonly snoozed_until?: string;
  readonly ignored_count?: number;
}

export interface NotificationPreviewItem {
  readonly category: NotificationCategory | string;
  readonly title: string;
  readonly body: string;
  readonly deep_link: string;
  readonly action_buttons: readonly NotificationActionButton[];
  readonly would_deliver: boolean;
  readonly suppression_status: string | null;
  readonly suppression_reason: NotificationSuppressReason | string | null;
}

export interface NotificationSchedulePreviewResponse {
  readonly timezone: string;
  readonly local_time: string;
  readonly quiet_hours: {
    readonly start: string;
    readonly end: string;
  };
  readonly quiet_hours_active: boolean;
  readonly daily_cap: number;
  readonly delivered_today: number;
  readonly remaining_today: number;
  readonly preferred_tone: NotificationTone | string;
  readonly language: string;
  readonly smart_suppression_enabled: boolean;
  readonly global_kill_switch: boolean;
  readonly push_enabled: boolean;
  readonly items: readonly NotificationPreviewItem[];
}

export interface DeviceRegisterInput {
  readonly platform: "ios" | "android" | "web";
  readonly push_token: string;
  readonly health_provider?: string | null;
  readonly integrity_verified?: boolean;
}

export interface DeviceRegisterResponse {
  readonly device_id: string;
  readonly platform: string;
  readonly push_token_registered: boolean;
  readonly health_provider: string | null;
  readonly integrity_verified: boolean;
  readonly last_seen_at: string;
}
