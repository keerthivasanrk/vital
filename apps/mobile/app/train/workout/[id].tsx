import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Calculator, CheckCircle2, ListChecks } from "lucide-react-native";
import { type SwapTarget, useWorkoutPlayer } from "@/src/components/train/useWorkoutPlayer";
import { WorkoutExerciseCard } from "@/src/components/train/WorkoutExerciseCard";
import { WorkoutFinishSheet } from "@/src/components/train/WorkoutFinishSheet";
import { WorkoutPlayerHeader } from "@/src/components/train/WorkoutPlayerHeader";
import {
  ExerciseSwapSheet,
  PlateCalculatorSheet,
  WarmupCooldownSheet,
} from "@/src/components/train/WorkoutPlayerTools";
import { Chip } from "@/src/components/ui/Chip";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

const RPE_OPTIONS = [6, 7, 8, 9, 10] as const;

export default function WorkoutPlayerScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const sessionId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const player = useWorkoutPlayer(sessionId);
  const { loadSession } = player;

  const [plateCalcOpen, setPlateCalcOpen] = useState(false);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  if (player.loading && !player.detail) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.accentLimeText} />
      </View>
    );
  }

  const detail = player.detail;
  const firstWeightedKg =
    Object.values(player.drafts).find((d) => d.weightKg > 20)?.weightKg ?? 60;

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom + 140, 160) },
        ]}
      >
        {player.errorMsg ? (
          <ErrorBanner message={player.errorMsg} onRetry={() => void loadSession()} />
        ) : null}
        {player.statusMsg ? (
          <Text style={[TYPE.secondary, { color: palette.successText }]}>{player.statusMsg}</Text>
        ) : null}

        {!detail ? (
          <EmptyState
            title="Workout session unavailable"
            description="Return to TRAIN to choose or generate an active workout session."
            actionLabel="Back to TRAIN"
            onAction={() => router.back()}
          />
        ) : (
          <>
            <WorkoutPlayerHeader
              session={detail}
              restRemainingSec={player.restRemainingSec}
              restTotalSec={player.restTotalSec}
              restRunning={player.restRunning}
              supersetMode={player.supersetMode}
              onToggleSuperset={player.toggleSupersetMode}
              onOpenWarmup={() => setWarmupOpen(true)}
              onToggleRestRunning={() => player.setRestRunning((prev) => !prev)}
              onAddRest15s={() => player.addRestSeconds(15)}
              onSkipRest={player.skipRestTimer}
            />

            {detail.planned_exercises.map((ex, idx) => {
              const draft = player.drafts[ex.name] ?? {
                reps: 10,
                weightKg: 0,
                durationSeconds: 0,
                nextSetNumber: 1,
              };
              const loggedSets = detail.sets.filter(
                (s) => s.exercise_name.trim().toLowerCase() === ex.name.trim().toLowerCase()
              );
              const previousSets = detail.previous_sets_by_exercise[ex.name] ?? [];
              const progression = detail.progression_recommendations.find(
                (rec) => rec.exercise_name.trim().toLowerCase() === ex.name.trim().toLowerCase()
              );

              return (
                <WorkoutExerciseCard
                  key={`${ex.name}-${idx}`}
                  index={idx}
                  exercise={ex}
                  draft={draft}
                  loggedSets={loggedSets}
                  previousSets={previousSets}
                  progression={progression}
                  supersetMode={player.supersetMode}
                  busy={player.busy}
                  onOpenExerciseDetail={(exId) => router.push(`/train/exercise/${exId}`)}
                  onAdjustDraft={(dReps, dKg, dSec) => player.adjustDraft(ex.name, dReps, dKg, dSec)}
                  onCompleteSet={() => void player.completeSet(idx)}
                  onApplyProgression={(rec) => void player.applyProgression(idx, rec)}
                  onOpenSwap={() =>
                    setSwapTarget({
                      index: idx,
                      exerciseName: ex.name,
                      alternatives: ex.alternatives ?? [],
                    })
                  }
                />
              );
            })}

            <VitalSurface style={{ gap: SPACING.md }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {i18n.t("train.rpeLabel")} &amp; {i18n.t("train.sessionNotes")}
              </Text>
              <View style={styles.rpeRow}>
                {RPE_OPTIONS.map((rpe) => (
                  <Chip
                    key={rpe}
                    testID={`rpe-chip-${rpe}`}
                    domain="train"
                    selected={player.perceivedRpe === rpe}
                    label={`RPE ${rpe}`}
                    onPress={() => player.setPerceivedRpe(rpe)}
                  />
                ))}
              </View>
              <VitalInput
                testID="player-session-notes-input"
                label={i18n.t("train.sessionNotes")}
                placeholder="How did sets feel? Any grip or pacing cues..."
                value={player.sessionNotes}
                onChangeText={player.setSessionNotes}
                multiline
              />
            </VitalSurface>
          </>
        )}
      </ScrollView>

      {detail ? (
        <View
          style={[
            styles.thumbZone,
            {
              paddingBottom: Math.max(insets.bottom, SPACING.md),
              backgroundColor: palette.surface,
              borderTopColor: palette.borderSubtle,
            },
          ]}
        >
          <View style={styles.toolButtons}>
            <VitalButton
              testID="open-plate-calc-btn"
              label={i18n.t("train.plateCalculator")}
              variant="secondary"
              compact
              icon={<Calculator size={15} color={palette.accentCyan} />}
              onPress={() => setPlateCalcOpen(true)}
            />
            <VitalButton
              testID="open-warmup-btn"
              label="Checklist"
              variant="secondary"
              compact
              icon={<ListChecks size={15} color={palette.textPrimary} />}
              onPress={() => setWarmupOpen(true)}
            />
            <VitalButton
              testID="finish-workout-btn"
              label={i18n.t("train.finishWorkout")}
              compact
              loading={player.busy}
              icon={<CheckCircle2 size={15} color={palette.accentLimeInk} />}
              style={{ flex: 1, minWidth: 140 }}
              onPress={() => void player.finishWorkout()}
            />
          </View>
        </View>
      ) : null}

      <PlateCalculatorSheet
        visible={plateCalcOpen}
        initialTargetKg={firstWeightedKg}
        onClose={() => setPlateCalcOpen(false)}
      />

      <WarmupCooldownSheet visible={warmupOpen} onClose={() => setWarmupOpen(false)} />

      <ExerciseSwapSheet
        target={swapTarget}
        busy={player.busy}
        onSelectAlternative={(idx, alt) => void player.swapExercise(idx, alt)}
        onClose={() => setSwapTarget(null)}
      />

      <WorkoutFinishSheet
        visible={player.finishSummaryOpen}
        session={detail}
        prs={player.earnedPrs}
        sharing={player.sharingFlex}
        onShareFlexCard={() => void player.shareFlexCard()}
        onClose={() => player.setFinishSummaryOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  rpeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  thumbZone: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  toolButtons: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, alignItems: "center" },
});
