import { NativeModules } from "react-native";
import type { HydrationReminderSchedule } from "@/src/lib/api";
import { formatReminderSkipReason } from "@/src/lib/copy";
import { formatHydrationMl } from "@/src/lib/format";
import { isExpoGoRuntime } from "@/src/lib/sensors/healthSyncBridge";

export interface ReminderSummaryView {
  readonly headline: string;
  readonly nextTimeLabel: string;
  readonly skipReasonLabels: readonly string[];
  readonly quietWindowLabel: string;
}

export interface LocalReminderSyncResult {
  readonly scheduledCount: number;
  readonly mode: "suppressed" | "preview_only" | "native";
  readonly summary: string;
}

export function formatReminderSummary(schedule: HydrationReminderSchedule): ReminderSummaryView {
  const skipReasonLabels = schedule.suppressed_reasons.map((reason) =>
    formatReminderSkipReason(reason)
  );
  const quietWindowLabel = `${schedule.quiet_hours.start} – ${schedule.quiet_hours.end}`;

  if (!schedule.enabled) {
    return {
      headline: formatReminderSkipReason("smart_reminders_disabled"),
      nextTimeLabel: "Off",
      skipReasonLabels:
        skipReasonLabels.length > 0
          ? skipReasonLabels
          : [formatReminderSkipReason("smart_reminders_disabled")],
      quietWindowLabel,
    };
  }

  if (schedule.remaining_ml <= 0 || schedule.suppressed_reasons.includes("goal_reached")) {
    return {
      headline: formatReminderSkipReason("goal_reached"),
      nextTimeLabel: "Complete for today",
      skipReasonLabels,
      quietWindowLabel,
    };
  }

  const nextTimeLabel = schedule.next_reminder_time
    ? `Next nudge at ${schedule.next_reminder_time}`
    : "No remaining nudges today";

  const headline =
    schedule.scheduled_times.length > 0
      ? `${schedule.scheduled_times.length} gentle nudge(s) planned · ${formatHydrationMl(schedule.remaining_ml)} left`
      : skipReasonLabels[0] ?? "Reminders quiet for now";

  return {
    headline,
    nextTimeLabel,
    skipReasonLabels,
    quietWindowLabel,
  };
}

export async function scheduleLocalHydrationReminders(
  schedule: HydrationReminderSchedule
): Promise<LocalReminderSyncResult> {
  const summaryView = formatReminderSummary(schedule);
  if (!schedule.enabled || schedule.scheduled_times.length === 0) {
    return {
      scheduledCount: 0,
      mode: "suppressed",
      summary: summaryView.headline,
    };
  }

  const inExpoGo = isExpoGoRuntime();
  let hasNativePresenter = false;
  if (!inExpoGo) {
    try {
      const mods = NativeModules as Record<string, unknown> | undefined;
      hasNativePresenter = Boolean(mods?.ExpoNotificationPresenter);
    } catch {
      hasNativePresenter = false;
    }
  }
  return {
    scheduledCount: schedule.scheduled_times.length,
    mode: hasNativePresenter ? "native" : "preview_only",
    summary: `${summaryView.nextTimeLabel} (${schedule.scheduled_times.join(", ")})`,
  };
}
