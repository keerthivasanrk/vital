import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Bell, BellOff } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationReminderSchedule } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { formatReminderSummary } from "@/src/lib/sensors/notificationBridge";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface FlowRemindersSheetProps {
  readonly visible: boolean;
  readonly loading: boolean;
  readonly reminders: HydrationReminderSchedule | null;
  readonly onClose: () => void;
}

export function FlowRemindersSheet({
  visible,
  loading,
  reminders,
  onClose,
}: FlowRemindersSheetProps) {
  const { palette } = useTheme();
  const summary = reminders ? formatReminderSummary(reminders) : null;

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("flow.smartRemindersTitle")}
      subtitle="Quiet hours, post-log cooldowns, and daily cap protection"
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={palette.accentCyan} />
        </View>
      ) : reminders && summary ? (
        <View testID="flow-reminders-content" style={styles.stack}>
          <VitalSurface elevated style={styles.box}>
            <View style={styles.row}>
              {reminders.enabled ? (
                <Bell size={18} color={palette.accentCyan} />
              ) : (
                <BellOff size={18} color={palette.textMuted} />
              )}
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {summary.headline}
              </Text>
            </View>
            <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
              {summary.nextTimeLabel} · Quiet hours {summary.quietWindowLabel} · Max{" "}
              {reminders.daily_cap}/day
            </Text>
          </VitalSurface>

          {reminders.post_workout_boost && reminders.post_workout_boost_note ? (
            <Banner
              tone="info"
              title="Post-Workout Rehydration Boost"
              message={reminders.post_workout_boost_note}
            />
          ) : null}

          {summary.skipReasonLabels.length > 0 ? (
            <View style={styles.stack}>
              <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
                Why reminders are paused right now
              </Text>
              <View style={styles.badgeWrap}>
                {summary.skipReasonLabels.map((reasonText) => (
                  <Badge key={reasonText} tone="cyan" label={reasonText} />
                ))}
              </View>
            </View>
          ) : null}

          {reminders.scheduled_times.length > 0 ? (
            <View style={styles.stack}>
              <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
                Remaining Planned Windows
              </Text>
              <View style={styles.badgeWrap}>
                {reminders.scheduled_times.map((timeStr) => (
                  <Badge key={timeStr} tone="neutral" label={timeStr} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Open again when connected to refresh your smart reminder schedule.
        </Text>
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: SPACING.xl, alignItems: "center" },
  stack: { gap: SPACING.md },
  box: { gap: SPACING.xs },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  badgeWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
});
