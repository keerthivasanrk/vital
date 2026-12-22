import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { DomainBreakdownItem } from "@/src/components/today/todayMomentum";
import { Banner } from "@/src/components/ui/Banner";
import { BottomSheet } from "@/src/components/ui/BottomSheet";
import {
  GhostButton,
  PrimaryButton,
  SecondaryButton,
} from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodaySheetsProps {
  readonly showMomentumInfo: boolean;
  readonly onCloseMomentumInfo: () => void;
  readonly domainBreakdown: readonly DomainBreakdownItem[];
  readonly rescheduleTarget: ScheduleItem | null;
  readonly onCloseReschedule: () => void;
  readonly onApplyReschedule: (
    action: "shorter_session" | "recovery_day" | "reschedule"
  ) => void;
  readonly showNotifications: boolean;
  readonly onCloseNotifications: () => void;
  readonly notifications: readonly {
    readonly id: string;
    readonly title: string;
    readonly body: string;
  }[];
}

export function TodaySheets({
  showMomentumInfo,
  onCloseMomentumInfo,
  domainBreakdown,
  rescheduleTarget,
  onCloseReschedule,
  onApplyReschedule,
  showNotifications,
  onCloseNotifications,
  notifications,
}: TodaySheetsProps) {
  const { palette } = useTheme();

  return (
    <>
      <BottomSheet
        testID="momentum-breakdown-sheet"
        visible={showMomentumInfo}
        onClose={onCloseMomentumInfo}
        title="Today's Momentum Breakdown"
        subtitle="Four daily domains · non-diagnostic rhythm"
      >
        <View style={styles.domainList}>
          {domainBreakdown.map((item) => {
            const pct = Math.round(item.progress * 100);
            return (
              <Card key={item.domain} variant="compact" domain={item.domain}>
                <View style={styles.domainHeader}>
                  <View style={styles.domainLabelRow}>
                    <View style={[styles.dot, { backgroundColor: item.accent }]} />
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {item.label}
                    </Text>
                  </View>
                  <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: item.accent }]}>
                    {pct}%
                  </Text>
                </View>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {item.summary}
                </Text>
              </Card>
            );
          })}
        </View>
        <Banner
          tone="info"
          title="Dignified recovery"
          message="Planned recovery days count at 100% Momentum."
        />
      </BottomSheet>

      <BottomSheet
        testID="adapt-activity-sheet"
        visible={Boolean(rescheduleTarget)}
        onClose={onCloseReschedule}
        title="Adapt Scheduled Activity"
        subtitle={rescheduleTarget?.title}
      >
        <PrimaryButton
          label="Switch to 20-Min Express Home Session"
          onPress={() => onApplyReschedule("shorter_session")}
        />
        <SecondaryButton
          label="Take a Planned Recovery Day"
          onPress={() => onApplyReschedule("recovery_day")}
        />
        <GhostButton
          label="Reschedule to Tomorrow"
          onPress={() => onApplyReschedule("reschedule")}
        />
      </BottomSheet>

      <BottomSheet
        testID="notifications-sheet"
        visible={showNotifications}
        onClose={onCloseNotifications}
        title="Notifications"
      >
        {notifications.length === 0 ? (
          <EmptyState
            title="All caught up"
            description="Contextual workout, meal, hydration, and XP updates appear here."
          />
        ) : (
          notifications.map((n) => (
            <Card key={n.id} variant="compact">
              <View style={styles.notifCard}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{n.title}</Text>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{n.body}</Text>
              </View>
            </Card>
          ))
        )}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  domainList: { gap: SPACING.sm },
  domainHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    marginBottom: 2,
  },
  domainLabelRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  notifCard: { gap: 4 },
});
