import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp, Moon } from "lucide-react-native";
import {
  DAY_WRAP_REFLECTIONS,
  type DayWrapReflectionId,
} from "@/src/components/today/todayHelpers";
import { Badge } from "@/src/components/ui/Badge";
import { Card } from "@/src/components/ui/Card";
import { Chip } from "@/src/components/ui/Chip";
import { useTheme } from "@/src/context/ThemeContext";
import { formatXP, formatXPDelta } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayDayWrapCardProps {
  readonly momentumPercent: number;
  readonly todayXp: number;
  readonly totalXp: number;
  readonly completedCount: number;
  readonly scheduleCount: number;
  readonly isRestDay: boolean;
  readonly workoutTitle?: string | null;
  readonly selectedReflection: DayWrapReflectionId | null;
  readonly onSelectReflection: (reflection: DayWrapReflectionId) => void;
  readonly previewOpen: boolean;
  readonly onTogglePreview: () => void;
  readonly currentHour?: number;
}

export function TodayDayWrapCard({
  momentumPercent,
  todayXp,
  totalXp,
  completedCount,
  scheduleCount,
  isRestDay,
  workoutTitle,
  selectedReflection,
  onSelectReflection,
  previewOpen,
  onTogglePreview,
  currentHour,
}: TodayDayWrapCardProps) {
  const { palette } = useTheme();
  const resolvedHour = currentHour ?? new Date().getHours();
  const isEvening = resolvedHour >= 18;
  const showWrap = isEvening || previewOpen;

  const selectedMeta = DAY_WRAP_REFLECTIONS.find((r) => r.id === selectedReflection) ?? null;

  const tomorrowPreview = isRestDay
    ? "Tomorrow: Ease back into your planned movement rhythm."
    : workoutTitle
      ? `Tomorrow: Fresh schedule & next training block (${completedCount}/${scheduleCount} wrapped today).`
      : "Tomorrow: Your daily schedule refreshes automatically in your local timezone.";

  return (
    <View style={styles.wrap}>
      {!isEvening ? (
        <Card testID="day-wrap-preview-toggle" variant="compact">
          <Pressable
            onPress={() => {
              triggerHaptic("selection");
              onTogglePreview();
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: previewOpen }}
            accessibilityLabel="Evening Day Wrap"
            style={styles.toggleRow}
          >
            <View style={styles.toggleLeft}>
              <Moon size={16} color={palette.accentAI} />
              <Text style={[TYPE.callout, { color: palette.textPrimary, fontWeight: "600" }]}>
                Evening Day Wrap
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {previewOpen ? "Hide preview" : "Preview anytime"}
              </Text>
            </View>
            {previewOpen ? (
              <ChevronUp size={18} color={palette.textSecondary} />
            ) : (
              <ChevronDown size={18} color={palette.textSecondary} />
            )}
          </Pressable>
        </Card>
      ) : null}

      {showWrap ? (
        <Card testID="today-day-wrap-card" variant="standard" domain="rest">
          <View style={styles.cardBody}>
            <View style={styles.headerRow}>
              <View style={styles.titleRow}>
                <Moon size={18} color={palette.accentAI} />
                <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Evening Day Wrap</Text>
              </View>
              <Badge label={isEvening ? "Evening" : "Preview"} tone="ai" />
            </View>

            <View style={styles.metricsRow}>
              <View style={[styles.metricBox, { backgroundColor: palette.surfaceElevated }]}>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Momentum</Text>
                <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
                  {momentumPercent}%
                </Text>
              </View>
              <View style={[styles.metricBox, { backgroundColor: palette.surfaceElevated }]}>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>VITAL XP today</Text>
                <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                  {formatXPDelta(todayXp)}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                  {formatXP(totalXp)} total
                </Text>
              </View>
            </View>

            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {tomorrowPreview}
            </Text>

            <View style={styles.reflectionBlock}>
              <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
                HOW DID TODAY FEEL?
              </Text>
              <View style={styles.chipRow}>
                {DAY_WRAP_REFLECTIONS.map((option) => (
                  <Chip
                    key={option.id}
                    testID={`day-wrap-chip-${option.id}`}
                    domain="rest"
                    label={option.label}
                    selected={selectedReflection === option.id}
                    onPress={() => onSelectReflection(option.id)}
                  />
                ))}
              </View>
              {selectedMeta ? (
                <Text
                  testID="day-wrap-acknowledgment"
                  accessibilityLiveRegion="polite"
                  style={[TYPE.secondary, { color: palette.textPrimary }]}
                >
                  {selectedMeta.acknowledgment}
                </Text>
              ) : null}
            </View>
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.sm },
  toggleRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  toggleLeft: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
  },
  cardBody: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  metricsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  metricBox: {
    flexGrow: 1,
    minWidth: 120,
    borderRadius: 14,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 2,
  },
  reflectionBlock: { gap: SPACING.sm },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
