import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeftRight, Check, Minus, Plus, Sparkles, Trophy } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  PlannedExerciseItem,
  PreviousWorkoutSetItem,
  ProgressionRecommendationItem,
  WorkoutSetDetail,
} from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import type { ExerciseSetDraft } from "@/src/lib/trainPlayerMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface WorkoutExerciseCardProps {
  readonly index: number;
  readonly exercise: PlannedExerciseItem;
  readonly draft: ExerciseSetDraft;
  readonly loggedSets: readonly WorkoutSetDetail[];
  readonly previousSets: readonly PreviousWorkoutSetItem[];
  readonly progression?: ProgressionRecommendationItem;
  readonly supersetMode: boolean;
  readonly busy: boolean;
  readonly onOpenExerciseDetail: (exerciseId: string) => void;
  readonly onAdjustDraft: (deltaReps: number, deltaWeightKg: number, deltaDurationSec?: number) => void;
  readonly onCompleteSet: () => void;
  readonly onApplyProgression: (rec: ProgressionRecommendationItem) => void;
  readonly onOpenSwap: () => void;
}

export function WorkoutExerciseCard({
  index,
  exercise,
  draft,
  loggedSets,
  previousSets,
  progression,
  supersetMode,
  busy,
  onOpenExerciseDetail,
  onAdjustDraft,
  onCompleteSet,
  onApplyProgression,
  onOpenSwap,
}: WorkoutExerciseCardProps) {
  const { palette } = useTheme();
  const prevBest = previousSets[0];
  const isTimedHold = draft.durationSeconds > 0 && draft.reps === 0;

  const progressionLabel =
    progression?.recommendation_type === "increase_load" && progression.increment_kg
      ? `Progression Suggestion: +${formatNumber(progression.increment_kg, { decimals: 1 })} kg`
      : progression?.next_exercise_name
        ? `Try next progression: ${progression.next_exercise_name}`
        : null;

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
          <View style={styles.titleRow}>
            {supersetMode ? <Badge tone="ai" label={`Circuit ${index + 1}`} /> : null}
            <Pressable
              disabled={!exercise.exercise_id}
              onPress={() => exercise.exercise_id && onOpenExerciseDetail(exercise.exercise_id)}
              accessibilityRole={exercise.exercise_id ? "button" : "text"}
              style={styles.titlePress}
            >
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{exercise.name}</Text>
            </Pressable>
          </View>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            Target: {formatNumber(exercise.sets)} × {exercise.reps} · Set {formatNumber(draft.nextSetNumber)}
            {prevBest
              ? ` · Last: ${formatNumber(prevBest.weight_kg, { decimals: 1 })} kg × ${formatNumber(prevBest.reps)}`
              : ""}
          </Text>
        </View>
        {(exercise.alternatives?.length ?? 0) > 0 ? (
          <Pressable
            testID={`swap-exercise-${index}`}
            onPress={onOpenSwap}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${exercise.name}`}
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <ArrowLeftRight size={16} color={palette.accentCyan} />
          </Pressable>
        ) : null}
      </View>

      {progression && progressionLabel ? (
        <Pressable
          testID={`progression-chip-${index}`}
          onPress={() => onApplyProgression(progression)}
          accessibilityRole="button"
          accessibilityLabel={progressionLabel}
          style={[
            styles.progBanner,
            { backgroundColor: palette.accentLimeSoft, borderColor: palette.accentLimeText },
          ]}
        >
          <Sparkles size={15} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700", flex: 1 }]}>
            {progressionLabel}
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.stepperGrid}>
        <View style={[styles.stepperBox, { backgroundColor: palette.surfaceElevated }]}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {isTimedHold ? "Hold (s)" : "Reps"}
          </Text>
          <View style={styles.stepperControls}>
            <Pressable
              testID={`dec-reps-${index}`}
              onPress={() => onAdjustDraft(isTimedHold ? 0 : -1, 0, isTimedHold ? -5 : 0)}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${isTimedHold ? "hold seconds" : "reps"} for ${exercise.name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Minus size={15} color={palette.textPrimary} />
            </Pressable>
            <Text testID={`draft-reps-${index}`} style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatNumber(isTimedHold ? draft.durationSeconds : draft.reps)}
            </Text>
            <Pressable
              testID={`inc-reps-${index}`}
              onPress={() => onAdjustDraft(isTimedHold ? 0 : 1, 0, isTimedHold ? 5 : 0)}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${isTimedHold ? "hold seconds" : "reps"} for ${exercise.name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Plus size={15} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.stepperBox, { backgroundColor: palette.surfaceElevated }]}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Load (kg)</Text>
          <View style={styles.stepperControls}>
            <Pressable
              testID={`dec-weight-${index}`}
              onPress={() => onAdjustDraft(0, -2.5)}
              accessibilityRole="button"
              accessibilityLabel={`Decrease weight for ${exercise.name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Minus size={15} color={palette.textPrimary} />
            </Pressable>
            <Text testID={`draft-weight-${index}`} style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatNumber(draft.weightKg, { decimals: 1 })}
            </Text>
            <Pressable
              testID={`inc-weight-${index}`}
              onPress={() => onAdjustDraft(0, 2.5)}
              accessibilityRole="button"
              accessibilityLabel={`Increase weight for ${exercise.name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Plus size={15} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>
      </View>

      {loggedSets.length > 0 ? (
        <View style={styles.loggedWrap}>
          {loggedSets.map((s) => (
            <Badge
              key={s.id}
              tone={s.is_pr ? "lime" : "neutral"}
              icon={s.is_pr ? <Trophy size={12} color={palette.accentLimeText} /> : undefined}
              label={
                s.duration_seconds > 0 && s.reps === 0
                  ? `S${s.set_number}: ${formatNumber(s.duration_seconds)}s`
                  : `S${s.set_number}: ${formatNumber(s.weight_kg, { decimals: 1 })}kg×${formatNumber(s.reps)}`
              }
            />
          ))}
        </View>
      ) : null}

      <VitalButton
        testID={`complete-set-${index}`}
        label={`${i18n.t("train.completeSet")} ${formatNumber(draft.nextSetNumber)}`}
        loading={busy}
        icon={<Check size={16} color={palette.accentLimeInk} />}
        onPress={onCompleteSet}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs },
  titlePress: { minHeight: 44, justifyContent: "center" },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  progBanner: {
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs + 2,
  },
  stepperGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  stepperBox: { flex: 1, minWidth: 145, borderRadius: RADII.md, padding: SPACING.sm, gap: SPACING.xs },
  stepperControls: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  stepBtn: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  loggedWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
});
