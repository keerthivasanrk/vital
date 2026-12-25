import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Droplets, RotateCcw } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationHistoryItem, HydrationTimelineItem } from "@/src/lib/api";
import { formatBeverageType } from "@/src/lib/copy";
import { formatHydrationMl, formatHydrationTotal } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatLocalTime } from "@/src/lib/timezone";
import { getAuraDomainTokens, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface FlowTrendAndTimelineProps {
  readonly targetMl: number;
  readonly history: readonly HydrationHistoryItem[];
  readonly timeline: readonly HydrationTimelineItem[];
  readonly deletingEntryId: string | null;
  readonly onUndoEntry: (entryId: string) => void;
  readonly onQuickAdd250: () => void;
}

export function FlowTrendAndTimeline({
  targetMl,
  history,
  timeline,
  deletingEntryId,
  onUndoEntry,
  onQuickAdd250,
}: FlowTrendAndTimelineProps) {
  const { palette } = useTheme();
  const flowTokens = getAuraDomainTokens(palette.mode, "flow");
  const safeTarget = Math.max(1, targetMl);

  return (
    <>
      {history.length > 0 ? (
        <View testID="flow-trend-card">
          <VitalSurface style={styles.card}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
              {i18n.t("flow.trend7dTitle")}
            </Text>
            <View style={styles.chartRow}>
              {history.slice(-7).map((day) => {
                const eff = day.effective_ml || day.logged_ml;
                const ratio = Math.max(0.06, Math.min(1, eff / safeTarget));
                const dayLabel = day.date.slice(5);
                return (
                  <View
                    key={day.date}
                    accessible
                    accessibilityLabel={`${day.date}: ${formatHydrationTotal(eff)}`}
                    style={styles.barCol}
                  >
                    <View style={[styles.barTrack, { backgroundColor: palette.surfaceElevated }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: `${Math.round(ratio * 100)}%`,
                            backgroundColor: flowTokens.accent,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                      {dayLabel}
                    </Text>
                  </View>
                );
              })}
            </View>
          </VitalSurface>
        </View>
      ) : null}

      <VitalSurface style={styles.card}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("flow.timelineTitle")}
        </Text>
        {timeline.length === 0 ? (
          <EmptyState
            title={i18n.t("flow.emptyTimeline")}
            description="Tap +150 ml, +250 ml, or a bottle preset above to log in one tap."
            actionLabel="Quick Add +250 ml"
            onAction={onQuickAdd250}
            accent="cyan"
          />
        ) : (
          timeline.map((entry) => {
            const bevLabel = formatBeverageType(entry.beverage_type ?? "water");
            const effectiveMl = entry.effective_ml ?? entry.amount_ml;
            const showEffective = effectiveMl !== entry.amount_ml;
            const isDeleting = deletingEntryId === entry.id;
            return (
              <View key={entry.id} style={[styles.timelineRow, { borderColor: palette.divider }]}>
                <Droplets size={16} color={flowTokens.accent} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
                    {formatHydrationMl(entry.amount_ml)} · {bevLabel}
                  </Text>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    {formatLocalTime(entry.recorded_at)}
                    {showEffective ? ` · ${formatHydrationMl(effectiveMl)} effective` : ""}
                  </Text>
                </View>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        entry.verification_label === "Photo Captured"
                          ? palette.accentCyanSoft
                          : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {entry.verification_label}
                  </Text>
                </View>
                <Pressable
                  testID={`flow-undo-${entry.id}`}
                  disabled={isDeleting}
                  onPress={() => onUndoEntry(entry.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Undo ${formatHydrationMl(entry.amount_ml)} ${bevLabel}`}
                  style={[
                    styles.undoBtn,
                    {
                      backgroundColor: palette.surfaceElevated,
                      opacity: isDeleting ? 0.5 : 1,
                    },
                  ]}
                >
                  <RotateCcw size={15} color={palette.textPrimary} />
                </Pressable>
              </View>
            );
          })
        )}
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  chartRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm, height: 100 },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: {
    width: "100%",
    maxWidth: 26,
    height: 76,
    borderRadius: RADII.sm,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  barFill: { width: "100%", borderRadius: RADII.sm },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.pill },
  undoBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
