import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Clock, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationReminderSchedule, NotificationSchedulePreviewResponse } from "@/src/lib/api";
import {
  formatNotificationCategory,
  formatNotificationSuppressReason,
  formatNotificationTone,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface NotificationScheduleCardProps {
  readonly preview: NotificationSchedulePreviewResponse | null;
  readonly hydrationWindow: HydrationReminderSchedule | null;
  readonly syncSummary: string | null;
}

export function NotificationScheduleCard({
  preview,
  hydrationWindow,
  syncSummary,
}: NotificationScheduleCardProps) {
  const { palette } = useTheme();
  if (!preview) return null;

  return (
    <VitalSurface testID="notification-schedule-card" style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.titleRow}>
          <Clock size={17} color={palette.accentCyan} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Smart Schedule Preview</Text>
        </View>
        <Badge
          tone={preview.quiet_hours_active ? "cyan" : "lime"}
          label={preview.quiet_hours_active ? "Quiet hours active" : `${formatNumber(preview.remaining_today)}/${formatNumber(preview.daily_cap)} left`}
        />
      </View>

      <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
        Local {preview.local_time} ({preview.timezone}) · Quiet {preview.quiet_hours.start} – {preview.quiet_hours.end} · Tone: {formatNotificationTone(preview.preferred_tone)}
      </Text>

      {syncSummary ? (
        <View style={styles.syncRow}>
          <ShieldCheck size={14} color={palette.accentLimeText} />
          <Text testID="schedule-sync-summary" style={[TYPE.caption, { color: palette.accentLimeText, flex: 1 }]}>
            {syncSummary}
          </Text>
        </View>
      ) : null}

      {hydrationWindow && hydrationWindow.scheduled_times.length > 0 ? (
        <View style={styles.timesBlock}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            Upcoming Hydration Windows
          </Text>
          <View style={styles.badgeRow}>
            {hydrationWindow.scheduled_times.map((t) => (
              <Badge key={t} tone="cyan" label={t} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.itemList}>
        {preview.items.map((item) => (
          <View
            key={item.category}
            testID={`schedule-preview-item-${item.category}`}
            style={[styles.previewRow, { borderTopColor: palette.divider }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {formatNotificationCategory(item.category)}
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{item.title}</Text>
            </View>
            {item.would_deliver ? (
              <Badge tone="lime" label="Scheduled" />
            ) : (
              <Badge
                tone="neutral"
                label={formatNotificationSuppressReason(item.suppression_reason ?? "smart_reminders_disabled")}
              />
            )}
          </View>
        ))}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  rowBetween: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACING.xs },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  syncRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  timesBlock: { gap: 6, marginTop: 2 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  itemList: { marginTop: 2 },
  previewRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
