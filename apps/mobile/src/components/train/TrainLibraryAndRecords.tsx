import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Trophy } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { PersonalRecordItem } from "@/src/lib/api";
import { formatActivityType, formatPersonalRecordType } from "@/src/lib/copy";
import { formatPersonalRecordMetric } from "@/src/lib/trainPlayerMath";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const CARDIO_ACTIVITIES = new Set(["running", "cycling", "walking"]);

function formatRecordExerciseName(name: string): string {
  const clean = name.trim().toLowerCase();
  return CARDIO_ACTIVITIES.has(clean) ? formatActivityType(clean) : name;
}

interface PersonalRecordsCardProps {
  readonly prs: readonly PersonalRecordItem[];
  readonly onFocusSession: () => void;
}

export function PersonalRecordsCard({ prs, onFocusSession }: PersonalRecordsCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.sm }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Personal Records</Text>
        <Trophy size={18} color={palette.accentLimeText} />
      </View>
      {prs.length === 0 ? (
        <EmptyState
          title="No personal records yet"
          description="Log sets in the Workout Player or save a run/cycle split to record your personal bests."
          actionLabel="Preview a Plan"
          onAction={onFocusSession}
        />
      ) : (
        prs.slice(0, 8).map((p) => (
          <View
            key={p.id}
            testID={`pr-row-${p.id}`}
            style={[styles.rowBetween, styles.prRow, { borderBottomColor: palette.divider }]}
          >
            <View style={{ flex: 1, minWidth: 150 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {formatRecordExerciseName(p.exercise_name)}
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {formatPersonalRecordType(p.record_type)}
              </Text>
            </View>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
              {formatPersonalRecordMetric(p.record_type, p.value)}
            </Text>
          </View>
        ))
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  prRow: {
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
