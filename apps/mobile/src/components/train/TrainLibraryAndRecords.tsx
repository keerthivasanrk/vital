import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Trophy } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatDifficulty, formatExerciseCategory } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface ExerciseLibraryItem {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly muscle_groups: readonly string[];
  readonly difficulty: string;
  readonly suggested_sets: number;
  readonly suggested_reps: string;
  readonly alternatives: readonly string[];
}

export interface PersonalRecordItem {
  readonly id: string;
  readonly exercise_name: string;
  readonly value: number;
}

interface ExerciseLibraryCardProps {
  readonly stylesList: readonly string[];
  readonly libraryCat: string;
  readonly exercises: readonly ExerciseLibraryItem[];
  readonly onSelectCategory: (cat: string) => void;
  readonly onRetry: () => void;
}

export function ExerciseLibraryCard({
  stylesList,
  libraryCat,
  exercises,
  onSelectCategory,
  onRetry,
}: ExerciseLibraryCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
        Exercise Library &amp; Progressions
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {stylesList.map((cat) => {
          const active = libraryCat === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => onSelectCategory(cat)}
              accessibilityRole="button"
              accessibilityLabel={`Filter exercises by ${formatExerciseCategory(cat)}`}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatExerciseCategory(cat)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {exercises.length === 0 ? (
        <>
          <EmptyState
            title="No exercises match this category"
            description="Choose another training category or refresh the exercise library."
            actionLabel="Show Calisthenics"
            onAction={() => onSelectCategory("calisthenics")}
            accent="cyan"
          />
          <VitalButton label="Reload Exercises" variant="secondary" compact onPress={onRetry} />
        </>
      ) : (
        exercises.slice(0, 8).map((e) => (
          <View key={e.id} style={[styles.exRow, { borderColor: palette.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{e.name}</Text>
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                {formatDifficulty(e.difficulty)} ·{" "}
                {e.muscle_groups.map(formatExerciseCategory).join(", ")} ·{" "}
                {formatNumber(e.suggested_sets)}×{e.suggested_reps}
              </Text>
            </View>
          </View>
        ))
      )}
    </VitalSurface>
  );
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
          description="Tap + on any planned exercise above to log sets and track your personal bests."
          actionLabel="Preview a Plan"
          onAction={onFocusSession}
        />
      ) : (
        prs.slice(0, 6).map((p) => (
          <View key={p.id} style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{p.exercise_name}</Text>
            <Text style={[TYPE.bodyStrong, styles.tabular, { color: palette.accentLimeText }]}>
              {formatNumber(p.value, { decimals: 1 })} kg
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
  chipRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
