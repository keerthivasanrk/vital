import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { MissionRow } from "@/src/components/today/MissionRow";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { groupScheduleMissions } from "@/src/lib/schedule";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface TodayMissionsCardProps {
  readonly schedule: readonly ScheduleItem[];
  readonly showAllMissions: boolean;
  readonly onToggleShowAll: () => void;
  readonly showDoneMissions: boolean;
  readonly onToggleShowDone: () => void;
  readonly completingItemId: string | null;
  readonly onAdapt: (item: ScheduleItem) => void;
  readonly onMarkDone: (item: ScheduleItem) => void;
  readonly onVerify: (item: ScheduleItem) => void;
  readonly onOpenTrain: () => void;
}

const DEFAULT_VISIBLE_MISSIONS = 5;

export function TodayMissionsCard({
  schedule,
  showAllMissions,
  onToggleShowAll,
  showDoneMissions,
  onToggleShowDone,
  completingItemId,
  onAdapt,
  onMarkDone,
  onVerify,
  onOpenTrain,
}: TodayMissionsCardProps) {
  const { palette } = useTheme();
  const missionSplit = groupScheduleMissions(
    schedule,
    showAllMissions ? schedule.length : DEFAULT_VISIBLE_MISSIONS
  );
  const missionBuckets: readonly { readonly title: string; readonly items: readonly ScheduleItem[] }[] = [
    { title: "Now", items: missionSplit.visibleNow },
    { title: "Next", items: missionSplit.visibleNext },
    { title: "Later", items: missionSplit.visibleLater },
  ];

  return (
    <View style={{ gap: SPACING.md }}>
      <View style={styles.sectionHeader}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Today&apos;s Missions</Text>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Daily rhythm &amp; verified XP</Text>
      </View>

      {schedule.length === 0 ? (
        <EmptyState
          title="No missions scheduled today"
          description="Refresh your daily schedule or set up your routine in Train and Fuel."
          actionLabel="Open Train"
          onAction={onOpenTrain}
        />
      ) : (
        <>
          {missionBuckets.map((bucket) =>
            bucket.items.length > 0 ? (
              <View key={bucket.title} style={{ gap: SPACING.sm }}>
                <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
                  {bucket.title.toUpperCase()}
                </Text>
                {bucket.items.map((item) => (
                  <MissionRow
                    key={item.id}
                    item={item}
                    busy={completingItemId === item.id}
                    onAdapt={onAdapt}
                    onMarkDone={onMarkDone}
                    onVerify={onVerify}
                  />
                ))}
              </View>
            ) : null
          )}

          {missionSplit.hasHiddenActive ||
          (showAllMissions && missionSplit.grouped.activeCount > DEFAULT_VISIBLE_MISSIONS) ? (
            <VitalButton
              label={
                showAllMissions
                  ? "Show fewer active missions"
                  : `Show all (${missionSplit.grouped.activeCount} active)`
              }
              variant="ghost"
              compact
              onPress={onToggleShowAll}
            />
          ) : null}

          {missionSplit.grouped.done.length > 0 ? (
            <View style={{ gap: SPACING.sm }}>
              <Pressable
                onPress={onToggleShowDone}
                accessibilityRole="button"
                accessibilityState={{ expanded: showDoneMissions }}
                style={[styles.doneToggle, { backgroundColor: palette.surfaceElevated }]}
              >
                <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
                  Done ({missionSplit.grouped.done.length})
                </Text>
                {showDoneMissions ? (
                  <ChevronUp size={18} color={palette.textSecondary} />
                ) : (
                  <ChevronDown size={18} color={palette.textSecondary} />
                )}
              </Pressable>
              {showDoneMissions
                ? missionSplit.grouped.done.map((item) => (
                    <MissionRow
                      key={item.id}
                      item={item}
                      busy={false}
                      onAdapt={onAdapt}
                      onMarkDone={onMarkDone}
                      onVerify={() => {}}
                    />
                  ))
                : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  doneToggle: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
