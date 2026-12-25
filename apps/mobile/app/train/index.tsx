import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Dumbbell } from "lucide-react-native";
import { PlanProposalSheet } from "@/src/components/train/PlanProposalSheet";
import { RunCycleTrackerSheet } from "@/src/components/train/RunCycleTrackerSheet";
import { TrainAnalyticsCard } from "@/src/components/train/TrainAnalyticsCard";
import { PersonalRecordsCard } from "@/src/components/train/TrainLibraryAndRecords";
import { TrainQuickLinksBar } from "@/src/components/train/TrainQuickLinksBar";
import { TodaySessionCard } from "@/src/components/train/TrainSections";
import { TrainSensorsSheet } from "@/src/components/train/TrainSensorsSheet";
import { TrainWeeklyScheduleCard } from "@/src/components/train/TrainWeeklyScheduleCard";
import { TRAIN_STYLES, useTrainState } from "@/src/components/train/useTrainState";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatTrainingStyle } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

export function resolveWorkoutVerifyActivityType(trainingStyle: string): string {
  switch (trainingStyle) {
    case "calisthenics":
      return "calisthenics";
    case "home":
    case "general_fitness":
    case "mobility":
      return "home_workout";
    case "yoga":
      return "yoga";
    case "cycling":
      return "cycling";
    case "cardio":
    case "running":
    case "walking":
    case "sports":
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
  const [runCycleOpen, setRunCycleOpen] = useState(false);
  const [sensorsOpen, setSensorsOpen] = useState(false);
  const [sheetStatusMsg, setSheetStatusMsg] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadTrain();
    }, [loadTrain])
  );

  const combinedStatus = sheetStatusMsg ?? state.statusMsg;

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
          Select any modality to preview weekly schedule, deloads, and readiness adjustments.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {TRAIN_STYLES.map((st) => (
            <Chip
              key={st}
              testID={`modality-chip-${st}`}
              domain="train"
              selected={state.selectedStyle === st}
              disabled={state.previewBusy}
              label={formatTrainingStyle(st)}
              accessibilityLabel={`Preview ${formatTrainingStyle(st)} training plan`}
              onPress={() => void state.requestPlanPreview(st)}
            />
          ))}
        </ScrollView>
      </VitalSurface>

      <TrainQuickLinksBar
        onOpenLibrary={() => router.push("/train/library")}
        onOpenRunCycle={() => setRunCycleOpen(true)}
        onOpenSensors={() => setSensorsOpen(true)}
      />

      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadTrain} /> : null}
      {combinedStatus ? (
        <Text style={[TYPE.secondary, { color: palette.successText }]}>{combinedStatus}</Text>
      ) : null}

      <TodaySessionCard
        session={state.session}
        selectedStyle={state.selectedStyle}
        readinessBand={state.recovery?.today_readiness?.band ?? null}
        busy={state.actionBusy}
        onPreviewSelectedStyle={() => void state.requestPlanPreview(state.selectedStyle)}
        onOpenPlayer={() => {
          if (!state.session) return;
          router.push(`/train/workout/${state.session.id}`);
        }}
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
        onOpenRest={() => router.push("/rest")}
      />

      <TrainWeeklyScheduleCard
        sessions={state.weeklySessions}
        onOpenSession={(sessionId) => router.push(`/train/workout/${sessionId}`)}
        onPreviewPlan={() => void state.requestPlanPreview(state.selectedStyle)}
      />

      <TrainAnalyticsCard
        analytics={state.analytics}
        onOpenSkillTrees={(chain) =>
          router.push(
            chain
              ? { pathname: "/train/library", params: { tab: "skills", chain } }
              : { pathname: "/train/library", params: { tab: "skills" } }
          )
        }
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

      <RunCycleTrackerSheet
        visible={runCycleOpen}
        onClose={() => setRunCycleOpen(false)}
        onSaved={(msg) => {
          setSheetStatusMsg(msg);
          void state.loadTrain();
        }}
      />

      <TrainSensorsSheet
        visible={sensorsOpen}
        wearableStatus={state.wearableStatus}
        featureFlags={state.featureFlags}
        onClose={() => setSensorsOpen(false)}
        onSynced={(msg) => {
          setSheetStatusMsg(msg);
          void state.loadTrain();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  chipRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
});
