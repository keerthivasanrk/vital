import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { MissionRow } from "@/src/components/today/MissionRow";
import { GhostButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import type { TimelineItemBucket } from "@/src/components/ui/TimelineItem";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { groupScheduleMissions } from "@/src/lib/schedule";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface TodayMissionsCardProps {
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
  const missionBuckets: readonly {
    readonly key: TimelineItemBucket;
    readonly title: string;
    readonly items: readonly ScheduleItem[];
  }[] = [
    { key: "now", title: "Now", items: missionSplit.visibleNow },
    { key: "next", title: "Next", items: missionSplit.visibleNext },
    { key: "later", title: "Later", items: missionSplit.visibleLater },
  ];

  return (
    <View testID="today-missions-section" style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Your day</Text>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Daily rhythm &amp; verified XP
        </Text>
      </View>

      {schedule.length === 0 ? (
        <EmptyState
          illustration="workout"
          title="No missions scheduled today"
          description="Refresh your daily schedule or set up your routine in Train and Fuel."
          actionLabel="Open Train"
          onAction={onOpenTrain}
        />
      ) : (
        <>
          {missionBuckets.map((bucket) =>
            bucket.items.length > 0 ? (
              <View key={bucket.title} style={styles.bucket}>
                <Text style={[TYPE.caption, styles.bucketLabel, { color: palette.textSecondary }]}>
                  {bucket.title.toUpperCase()}
                </Text>
                {bucket.items.map((item) => (
                  <MissionRow
                    key={item.id}
                    item={item}
                    bucket={bucket.key}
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
            <GhostButton
              label={
                showAllMissions
                  ? "Show fewer active missions"
                  : `Show all (${missionSplit.grouped.activeCount} active)`
              }
              compact
              onPress={onToggleShowAll}
            />
          ) : null}

          {missionSplit.grouped.done.length > 0 ? (
            <View style={styles.bucket}>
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
                      bucket="done"
                      busy={false}
                      onAdapt={onAdapt}
                      onMarkDone={onMarkDone}
                      onVerify={onVerify}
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
  section: { gap: SPACING.md },
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  bucket: { gap: SPACING.sm },
  bucketLabel: { fontWeight: "700", letterSpacing: 0.6 },
  doneToggle: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
