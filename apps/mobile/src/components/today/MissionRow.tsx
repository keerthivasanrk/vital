import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CheckCircle2, Clock } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScheduleItem } from "@/src/lib/api";
import { formatMissionStatus } from "@/src/lib/copy";
import { formatXPDelta } from "@/src/lib/format";
import { isMissionDone, isSelfPacedActivity } from "@/src/lib/schedule";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface MissionRowProps {
  readonly item: ScheduleItem;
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
  busy,
  onAdapt,
  onMarkDone,
  onVerify,
}: MissionRowProps) {
  const { palette } = useTheme();
  const done = isMissionDone(item.status);
  const skipped = item.status === "skipped";
  const selfPaced = isSelfPacedActivity(item.activity_type);
  const statusLabel = formatMissionStatus(item.status);
  const xpLabel = formatXPDelta(getMissionXpValue(item.activity_type));

  const subtitle = selfPaced
    ? `${statusLabel} · Self-paced rhythm`
    : `${statusLabel} · ${xpLabel} · Live Camera`;

  return (
    <View
      style={[
        styles.missionRow,
        {
          backgroundColor: done || skipped ? palette.surfaceMuted : palette.surface,
          borderColor: palette.borderSubtle,
        },
      ]}
    >
      <View style={styles.missionTimeCol}>
        <Clock size={14} color={done ? palette.success : palette.accentLimeText} />
        <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
          {item.scheduled_time}
        </Text>
      </View>

      <View style={styles.infoCol}>
        <Text
          style={[
            TYPE.bodyStrong,
            {
              color: done || skipped ? palette.textSecondary : palette.textPrimary,
              textDecorationLine: done ? "line-through" : "none",
            },
          ]}
        >
          {item.title}
        </Text>
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>{subtitle}</Text>
      </View>

      {done ? (
        <CheckCircle2 size={22} color={palette.success} accessibilityLabel={`${item.title} done`} />
      ) : skipped ? (
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Skipped</Text>
      ) : (
        <View style={styles.actionsCol}>
          <Pressable
            onPress={() => onAdapt(item)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Adapt ${item.title}`}
            style={[styles.miniBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
              Adapt
            </Text>
          </Pressable>
          {selfPaced ? (
            <Pressable
              onPress={() => onMarkDone(item)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${item.title} done`}
              style={[styles.miniBtn, { backgroundColor: palette.accentLime, opacity: busy ? 0.6 : 1 }]}
            >
              <Text style={[TYPE.caption, { color: palette.accentLimeInk, fontWeight: "700" }]}>
                Mark done
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => onVerify(item)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Verify ${item.title}`}
              style={[styles.miniBtn, { backgroundColor: palette.accentLime }]}
            >
              <Text style={[TYPE.caption, { color: palette.accentLimeInk, fontWeight: "700" }]}>
                Verify
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  missionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  missionTimeCol: { minWidth: 50, alignItems: "center", gap: 3 },
  infoCol: { flex: 1, minWidth: 140, gap: 2 },
  actionsCol: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  miniBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
