import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  normalizeTimelineStatus,
  resolveMissionDomain,
} from "@/src/components/today/todayHelpers";
import {
  TimelineItem,
  type TimelineItemBucket,
} from "@/src/components/ui/TimelineItem";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { isMissionDone, isSelfPacedActivity } from "@/src/lib/schedule";
import {
  getAuraDomainTokens,
  getAuraElevation,
  RADII,
  SPACING,
  TYPE,
} from "@/src/theme/tokens";

export interface MissionRowProps {
  readonly item: ScheduleItem;
  readonly bucket?: TimelineItemBucket;
  readonly busy: boolean;
  readonly onAdapt: (item: ScheduleItem) => void;
  readonly onMarkDone: (item: ScheduleItem) => void;
  readonly onVerify: (item: ScheduleItem) => void;
}

function getMissionXpValue(activityType: string): number {
  switch (activityType) {
    case "workout":
      return 50;
    case "hydration":
      return 15;
    case "meal":
      return 20;
    default:
      return 25;
  }
}

export function MissionRow({
  item,
  bucket = "next",
  busy,
  onAdapt,
  onMarkDone,
  onVerify,
}: MissionRowProps) {
  const { palette } = useTheme();
  const done = isMissionDone(item.status);
  const skipped = item.status === "skipped";
  const isClosed = done || skipped;
  const selfPaced = isSelfPacedActivity(item.activity_type);
  const domain = resolveMissionDomain(item.activity_type);
  const status = normalizeTimelineStatus(item.status);
  const resolvedBucket: TimelineItemBucket = isClosed ? "done" : bucket;

  if (!selfPaced || isClosed) {
    return (
      <TimelineItem
        title={item.title}
        subtitle={selfPaced ? "Self-paced rhythm" : "Live Camera · Verified XP"}
        timeLabel={item.scheduled_time}
        domain={domain}
        bucket={resolvedBucket}
        status={status}
        xp={selfPaced ? undefined : getMissionXpValue(item.activity_type)}
        loading={busy}
        onAdapt={isClosed ? undefined : () => onAdapt(item)}
        actionLabel={isClosed ? undefined : "Verify"}
        onAction={isClosed ? undefined : () => onVerify(item)}
      />
    );
  }

  const domainTokens = getAuraDomainTokens(palette.mode, domain);
  const elevation = getAuraElevation(
    palette.mode,
    resolvedBucket === "now" ? "elevated" : "card"
  );
  const bg = resolvedBucket === "now" ? palette.surfaceElevated : palette.surface;

  return (
    <View
      style={[
        elevation,
        styles.selfPacedCard,
        {
          backgroundColor: bg,
          borderColor: elevation.borderColor,
          borderWidth: elevation.borderWidth ?? 1,
        },
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.domainRail, { backgroundColor: domainTokens.accent }]}
      />
      <TimelineItem
        title={item.title}
        subtitle="Self-paced rhythm"
        timeLabel={item.scheduled_time}
        domain={domain}
        bucket={resolvedBucket}
        status={status}
        loading={busy}
        style={styles.embeddedTimeline}
      />
      <View style={styles.actionsRow}>
        <Pressable
          disabled={busy}
          onPress={() => {
            if (busy) return;
            triggerHaptic("selection");
            onAdapt(item);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Adapt ${item.title}`}
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
              opacity: pressed && !busy ? 0.8 : 1,
            },
          ]}
        >
          <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
            Adapt
          </Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => {
            if (busy) return;
            triggerHaptic("light");
            onMarkDone(item);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${item.title} done`}
          accessibilityState={{ disabled: busy, busy }}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: palette.accentLime,
              opacity: busy ? 0.6 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text style={[TYPE.caption, { color: palette.accentLimeInk, fontWeight: "700" }]}>
            Mark done
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  selfPacedCard: {
    borderRadius: RADII.lg,
    overflow: "hidden",
    position: "relative",
  },
  domainRail: {
    position: "absolute",
    top: 10,
    bottom: 10,
    left: 0,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  embeddedTimeline: {
    backgroundColor: "transparent",
    borderWidth: 0,
    shadowOpacity: 0,
    elevation: 0,
    borderRadius: 0,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
    paddingLeft: SPACING.lg,
    paddingRight: SPACING.md,
    paddingBottom: SPACING.md,
  },
  actionBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
