import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Dumbbell } from "lucide-react-native";
import { PlanProposalSheet } from "@/src/components/train/PlanProposalSheet";
import {
  ExerciseLibraryCard,
  PersonalRecordsCard,
} from "@/src/components/train/TrainLibraryAndRecords";
import { TodaySessionCard } from "@/src/components/train/TrainSections";
import { TRAIN_STYLES, useTrainState } from "@/src/components/train/useTrainState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatTrainingStyle } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export function resolveWorkoutVerifyActivityType(trainingStyle: string): string {
  switch (trainingStyle) {
    case "calisthenics":
      return "calisthenics";
    case "home":
    case "general_fitness":
      return "home_workout";
    case "yoga":
      return "yoga";
    case "cardio":
      return "running";
    case "gym":
    default:
      return "gym";
  }
}

export default function TrainScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useTrainState();
  const { loadTrain } = state;

  useFocusEffect(
    useCallback(() => {
      void loadTrain();
    }, [loadTrain])
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Generate Programme</Text>
          <Dumbbell size={18} color={palette.accentLimeText} />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Select a style to preview changes before updating your active programme.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {TRAIN_STYLES.map((st) => {
            const active = state.selectedStyle === st;
            return (
              <Pressable
                key={st}
                onPress={() => void state.requestPlanPreview(st)}
                disabled={state.previewBusy}
                accessibilityRole="button"
                accessibilityLabel={`Preview ${formatTrainingStyle(st)} training plan`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.accentLime : palette.surface,
                    borderColor: palette.borderSubtle,
                    opacity: state.previewBusy ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    {
                      color: active ? palette.accentLimeInk : palette.textPrimary,
                      fontWeight: "700",
                    },
                  ]}
                >
                  {formatTrainingStyle(st)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </VitalSurface>

      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadTrain} /> : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.success }]}>{state.statusMsg}</Text>
      ) : null}

      <TodaySessionCard
        session={state.session}
        selectedStyle={state.selectedStyle}
        busy={state.actionBusy}
        onPreviewSelectedStyle={() => void state.requestPlanPreview(state.selectedStyle)}
        onVerify={() => {
          if (!state.session) return;
          router.push({
            pathname: "/camera-verify",
            params: { activityType: resolveWorkoutVerifyActivityType(state.session.training_style) },
          });
        }}
        onSwapExercise={(idx, altName) => void state.replaceExercise(idx, altName)}
        onOpenLogSet={state.setLogExName}
        onSwitchToHome={() => void state.handleSwitchToHome()}
        onMarkCompleted={() => void state.handleMarkCompleted()}
      />

      <ExerciseLibraryCard
        stylesList={TRAIN_STYLES}
        libraryCat={state.libraryCat}
        exercises={state.exercises}
        onSelectCategory={state.setLibraryCat}
        onRetry={() => void state.loadTrain()}
      />

      <PersonalRecordsCard
        prs={state.prs}
        onFocusSession={() => void state.requestPlanPreview(state.selectedStyle)}
      />

      <PlanProposalSheet
        proposal={state.proposal}
        confirming={state.confirmingPlan}
        errorMsg={state.proposalError}
        onConfirm={() => void state.confirmAndApplyProposal()}
        onClose={() => {
          if (!state.confirmingPlan) {
            state.setProposal(null);
            state.setProposalError(null);
          }
        }}
      />

      <VitalBottomSheet
        visible={Boolean(state.logExName)}
        onClose={() => state.setLogExName(null)}
        title={`Log Set · ${state.logExName ?? ""}`}
      >
        <VitalInput
          label="Repetitions"
          value={state.logReps}
          onChangeText={state.setLogReps}
          keyboardType="numeric"
        />
        <VitalInput
          label="Weight (kg, 0 for bodyweight)"
          value={state.logWeight}
          onChangeText={state.setLogWeight}
          keyboardType="numeric"
        />
        <VitalButton
          label="Save Set"
          loading={state.actionBusy}
          onPress={() => void state.logSetForExercise()}
        />
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  rowBetween: {
    flexDirection: "row",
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
});
