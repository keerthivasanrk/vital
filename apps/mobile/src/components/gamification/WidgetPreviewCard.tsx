import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Droplets, Dumbbell, Flame, ShieldCheck, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import type { SanitizedWidgetPayload } from "@/src/lib/sensors/widgetBridge";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface WidgetPreviewCardProps {
  readonly payload: SanitizedWidgetPayload;
  readonly loggingWater: boolean;
  readonly onQuickWater: () => void;
  readonly onOpenWorkout: () => void;
}

export function WidgetPreviewCard({
  payload,
  loggingWater,
  onQuickWater,
  onOpenWorkout,
}: WidgetPreviewCardProps) {
  const { palette, reducedMotion } = useTheme();
  const masked = payload.noNumbersMode;
  const pct = payload.mediumWidget.momentumPct ?? 0;
  const ringProgress = masked ? (payload.isPlannedRecoveryDay ? 1 : 0.72) : Math.max(0, Math.min(1, pct / 100));

  return (
    <View style={styles.stack}>
      <VitalSurface testID="widget-live-activity-card" elevated style={styles.liveCard}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Sparkles size={16} color={palette.accentAIText} />
            <Text style={[TYPE.caption, { color: palette.accentAIText, fontWeight: "700" }]}>
              LOCK-SCREEN LIVE ACTIVITY PREVIEW
            </Text>
          </View>
          <Badge tone={payload.liveActivity.state === "active_workout" ? "lime" : "cyan"} label={payload.liveActivity.statusLabel} />
        </View>

        <View style={styles.liveBodyRow}>
          <Pressable
            testID="live-activity-workout-pill"
            accessibilityRole="button"
            accessibilityLabel={`Active Workout: ${payload.liveActivity.headline}`}
            onPress={onOpenWorkout}
            style={[styles.workoutPill, { backgroundColor: palette.surface, borderColor: palette.borderSubtle }]}
          >
            <Dumbbell size={16} color={palette.accentLimeText} />
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]} numberOfLines={1}>
                {payload.liveActivity.headline}
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                {payload.liveActivity.subheadline}
              </Text>
            </View>
          </Pressable>

          <VitalButton
            testID="live-activity-water-pill"
            label={payload.liveActivity.quickActionLabel}
            compact
            loading={loggingWater}
            icon={<Droplets size={15} color={palette.accentLimeInk} />}
            onPress={onQuickWater}
          />
        </View>
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SMALL HOME WIDGET (2×2)</Text>
      <VitalSurface testID="widget-small-card" style={styles.smallCard}>
        <View style={styles.smallHeader}>
          <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
            {payload.smallWidget.title.toUpperCase()}
          </Text>
          <ShieldCheck size={14} color={palette.accentCyan} />
        </View>
        <View style={styles.smallCenter}>
          <ProgressRing
            testID="widget-small-ring"
            size={84}
            strokeWidth={8}
            progress={ringProgress}
            color={palette.accentLime}
            animate={!reducedMotion}
            label={masked ? "Calm" : `${formatNumber(pct)}%`}
            sublabel={masked ? "Masked" : "Momentum"}
          />
        </View>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, textAlign: "center" }]}>
          {payload.smallWidget.momentumLabel}
        </Text>
        <Text style={[TYPE.caption, { color: palette.textSecondary, textAlign: "center" }]}>
          {payload.smallWidget.rhythmLabel} · {payload.smallWidget.statusSummary}
        </Text>
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>MEDIUM HOME WIDGET (4×2)</Text>
      <VitalSurface testID="widget-medium-card" style={styles.mediumCard}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {payload.mediumWidget.title}
          </Text>
          <Badge tone={masked ? "ai" : "lime"} label={masked ? "No-Numbers Mode" : payload.smallWidget.rhythmLabel} />
        </View>

        <View style={styles.mediumGrid}>
          <View style={[styles.statCell, { backgroundColor: palette.surfaceElevated }]}>
            <Flame size={15} color={palette.accentLimeText} />
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Momentum &amp; Passes</Text>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {masked
                ? "Calm · Numbers hidden"
                : `${formatNumber(pct)}% · ${formatNumber(payload.mediumWidget.recoveryPassesRemaining ?? 0)} passes`}
            </Text>
          </View>
          <View style={[styles.statCell, { backgroundColor: palette.surfaceElevated }]}>
            <Droplets size={15} color={palette.accentCyan} />
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>FLOW Hydration</Text>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {payload.mediumWidget.hydrationLabel}
            </Text>
          </View>
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          TRAIN · {payload.mediumWidget.activeWorkoutLabel}
        </Text>
      </VitalSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  liveCard: { gap: SPACING.md },
  rowBetween: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACING.xs },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveBodyRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
  workoutPill: {
    flex: 1,
    minWidth: 180,
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  smallCard: { width: 210, alignSelf: "center", gap: SPACING.xs + 2, padding: SPACING.lg },
  smallHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  smallCenter: { alignItems: "center", paddingVertical: 4 },
  mediumCard: { gap: SPACING.md },
  mediumGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  statCell: { flex: 1, minWidth: 140, borderRadius: RADII.md, padding: SPACING.md, gap: 4 },
});
