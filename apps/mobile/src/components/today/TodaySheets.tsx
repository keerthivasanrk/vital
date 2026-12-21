import React from "react";
import { Text } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { TYPE } from "@/src/theme/tokens";

interface TodaySheetsProps {
  readonly showMomentumInfo: boolean;
  readonly onCloseMomentumInfo: () => void;
  readonly rescheduleTarget: ScheduleItem | null;
  readonly onCloseReschedule: () => void;
  readonly onApplyReschedule: (action: "shorter_session" | "recovery_day" | "reschedule") => void;
  readonly showNotifications: boolean;
  readonly onCloseNotifications: () => void;
  readonly notifications: readonly { readonly id: string; readonly title: string; readonly body: string }[];
}

export function TodaySheets({
  showMomentumInfo,
  onCloseMomentumInfo,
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
      <VitalBottomSheet
        visible={showMomentumInfo}
        onClose={onCloseMomentumInfo}
        title="How Today's Momentum Works"
        subtitle="Lifestyle consistency, not a clinical score"
      >
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>
          Today&apos;s Momentum reflects progress across your personalized daily missions: planned
          movement, workouts, meal logging, hydration, and sleep preparation. Planned rest days
          count positively toward sustainable consistency.
        </Text>
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={Boolean(rescheduleTarget)}
        onClose={onCloseReschedule}
        title="Adapt Scheduled Activity"
        subtitle={rescheduleTarget?.title}
      >
        <VitalButton
          label="Switch to 20-Min Express Home Session"
          onPress={() => onApplyReschedule("shorter_session")}
        />
        <VitalButton
          label="Take a Planned Recovery Day"
          variant="secondary"
          onPress={() => onApplyReschedule("recovery_day")}
        />
        <VitalButton
          label="Reschedule to Tomorrow"
          variant="ghost"
          onPress={() => onApplyReschedule("reschedule")}
        />
      </VitalBottomSheet>

      <VitalBottomSheet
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
            <VitalSurface key={n.id} elevated style={{ gap: 4 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{n.title}</Text>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{n.body}</Text>
            </VitalSurface>
          ))
        )}
      </VitalBottomSheet>
    </>
  );
}
