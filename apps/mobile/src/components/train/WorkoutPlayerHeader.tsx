import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ListChecks, Pause, Play, Repeat, SkipForward, Timer } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { WorkoutSessionDetailResponse } from "@/src/lib/api";
import { formatTrainingStyle, formatWorkoutStatus } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { formatCountdownClock } from "@/src/lib/trainPlayerMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface WorkoutPlayerHeaderProps {
  readonly session: WorkoutSessionDetailResponse;
  readonly restRemainingSec: number;
  readonly restTotalSec: number;
  readonly restRunning: boolean;
  readonly supersetMode: boolean;
  readonly onToggleSuperset: () => void;
  readonly onOpenWarmup: () => void;
  readonly onToggleRestRunning: () => void;
  readonly onAddRest15s: () => void;
  readonly onSkipRest: () => void;
}

export function WorkoutPlayerHeader({
  session,
  restRemainingSec,
  restTotalSec,
  restRunning,
  supersetMode,
  onToggleSuperset,
  onOpenWarmup,
  onToggleRestRunning,
  onAddRest15s,
  onSkipRest,
}: WorkoutPlayerHeaderProps) {
  const { palette, reducedMotion } = useTheme();
  const timerPct =
    restTotalSec > 0 ? Math.min(100, Math.round((restRemainingSec / restTotalSec) * 100)) : 0;

  return (
    <View style={{ gap: SPACING.md }}>
      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
          {formatTrainingStyle(session.training_style)} · {formatWorkoutStatus(session.status)}
        </Text>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{session.title}</Text>
        <View style={styles.rowWrap}>
          {session.is_deload ? <Badge tone="cyan" label={i18n.t("train.deloadBadge")} /> : null}
          {session.readiness_adjusted ? (
            <Badge tone="warning" label={i18n.t("train.readinessAdjusted")} />
          ) : null}
          <Chip
            testID="superset-toggle-chip"
            domain="train"
            selected={supersetMode}
            icon={<Repeat size={14} color={palette.textPrimary} />}
            label={supersetMode ? "Superset / Circuit On" : i18n.t("train.supersetMode")}
            onPress={onToggleSuperset}
          />
          <Chip
            testID="warmup-drawer-chip"
            domain="rest"
            icon={<ListChecks size={14} color={palette.textPrimary} />}
            label={i18n.t("train.warmupCooldown")}
            onPress={onOpenWarmup}
          />
        </View>
      </VitalSurface>

      {restRemainingSec > 0 || restRunning ? (
        <VitalSurface
          style={{
            gap: SPACING.sm,
            borderColor: palette.accentCyan,
            backgroundColor: palette.surfaceElevated,
          }}
        >
          <View testID="rest-timer-bar" style={styles.timerTop}>
            <View style={styles.timerTitle}>
              <Timer size={18} color={palette.accentCyan} />
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {i18n.t("train.restTimer")}
                {reducedMotion ? " · Steady" : ""}
              </Text>
            </View>
            <Text
              testID="rest-timer-clock"
              style={[TYPE.h2, TABULAR_NUMS, { color: palette.accentCyan }]}
            >
              {formatCountdownClock(restRemainingSec)}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: palette.surface }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${timerPct}%`, backgroundColor: palette.accentCyan },
              ]}
            />
          </View>
          <View style={styles.rowWrap}>
            <Pressable
              testID="rest-timer-pause-btn"
              onPress={onToggleRestRunning}
              accessibilityRole="button"
              accessibilityLabel={restRunning ? "Pause rest timer" : "Resume rest timer"}
              style={[styles.timerBtn, { backgroundColor: palette.surface }]}
            >
              {restRunning ? (
                <Pause size={15} color={palette.textPrimary} />
              ) : (
                <Play size={15} color={palette.textPrimary} />
              )}
              <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
                {restRunning ? "Pause" : "Resume"}
              </Text>
            </Pressable>
            <Pressable
              testID="rest-timer-plus15-btn"
              onPress={onAddRest15s}
              accessibilityRole="button"
              accessibilityLabel="Add 15 seconds to rest timer"
              style={[styles.timerBtn, { backgroundColor: palette.surface }]}
            >
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentLimeText, fontWeight: "700" }]}>
                +15s
              </Text>
            </Pressable>
            <Pressable
              testID="rest-timer-skip-btn"
              onPress={onSkipRest}
              accessibilityRole="button"
              accessibilityLabel="Skip rest timer"
              style={[styles.timerBtn, { backgroundColor: palette.surface }]}
            >
              <SkipForward size={15} color={palette.textSecondary} />
              <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
                Skip
              </Text>
            </Pressable>
          </View>
        </VitalSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
  timerTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  timerTitle: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  progressTrack: { height: 6, borderRadius: RADII.pill, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: RADII.pill },
  timerBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
