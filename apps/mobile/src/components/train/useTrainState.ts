import { useCallback, useState } from "react";
import {
  vitalClient,
  type FeatureFlagsResponse,
  type PersonalRecordItem,
  type RecoveryOverviewResponse,
  type TodayWorkoutSessionItem,
  type WearableSyncStatusResponse,
  type WorkoutAnalyticsResponse,
  type WorkoutGenerateInput,
  type WorkoutPlanProposalResponse,
  type WorkoutSessionSummaryItem,
} from "@/src/lib/api";
import { formatTrainingStyle } from "@/src/lib/copy";
import { vitalQueryClient } from "@/src/lib/queryClient";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

export const TRAIN_STYLES = [
  "calisthenics",
  "gym",
  "home",
  "running",
  "cycling",
  "yoga",
  "walking",
  "mobility",
  "sports",
] as const;

export type SelectableStyle = (typeof TRAIN_STYLES)[number];

export function useTrainState() {
  const [session, setSession] = useState<TodayWorkoutSessionItem | null>(null);
  const [weeklySessions, setWeeklySessions] = useState<readonly WorkoutSessionSummaryItem[]>([]);
  const [analytics, setAnalytics] = useState<WorkoutAnalyticsResponse | null>(null);
  const [recovery, setRecovery] = useState<RecoveryOverviewResponse | null>(null);
  const [wearableStatus, setWearableStatus] = useState<WearableSyncStatusResponse | null>(null);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagsResponse | null>(null);
  const [prs, setPrs] = useState<readonly PersonalRecordItem[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<SelectableStyle>("calisthenics");

  const [proposal, setProposal] = useState<WorkoutPlanProposalResponse | null>(null);
  const [pendingStyle, setPendingStyle] = useState<SelectableStyle>("calisthenics");
  const [previewBusy, setPreviewBusy] = useState(false);
  const [confirmingPlan, setConfirmingPlan] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  const [logExName, setLogExName] = useState<string | null>(null);
  const [logReps, setLogReps] = useState("10");
  const [logWeight, setLogWeight] = useState("60");
  const [actionBusy, setActionBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTrain = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [wRes, prRes, weekRes, analyticsRes, recRes, wearRes, flagsRes] = await Promise.all([
        vitalClient.getTodayWorkout(),
        vitalClient.getPersonalRecords(),
        vitalClient.getWeeklySessions().catch(() => null),
        vitalClient.getWorkoutAnalytics(30).catch(() => null),
        vitalClient.getRecoveryOverview().catch(() => null),
        vitalClient.getWearableSyncStatus().catch(() => null),
        vitalClient.getFeatureFlags().catch(() => null),
      ]);
      setSession(wRes.session);
      setPrs(prRes);
      setWeeklySessions(weekRes?.sessions ?? []);
      setAnalytics(analyticsRes);
      setRecovery(recRes);
      setWearableStatus(wearRes);
      setFeatureFlags(flagsRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load training data.");
    }
  }, []);

  async function requestPlanPreview(style: SelectableStyle): Promise<void> {
    if (previewBusy) return;
    setErrorMsg(null);
    setProposalError(null);
    setSelectedStyle(style);
    setPendingStyle(style);
    setPreviewBusy(true);
    try {
      const res = await vitalClient.previewWorkoutPlan({ training_style: style, weekly_days: 4 });
      setProposal(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not preview workout plan.");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function confirmAndApplyProposal(): Promise<void> {
    if (!proposal || confirmingPlan) return;
    setProposalError(null);
    setConfirmingPlan(true);
    try {
      const styleToApply = proposal.proposal.training_style as WorkoutGenerateInput["training_style"];
      await vitalClient.confirmWorkoutPlan({
        training_style: styleToApply ?? pendingStyle,
        weekly_days: proposal.proposal.weekly_days,
        session_minutes: proposal.proposal.session_minutes,
        week_number: proposal.week_number ?? 1,
      });
      setProposal(null);
      setStatusMsg(
        `Applied ${formatTrainingStyle(proposal.proposal.training_style)} plan and refreshed today's session.`
      );
      await Promise.all([
        loadTrain(),
        vitalClient.getDailySchedule().catch(() => null),
        vitalQueryClient.invalidateQueries(),
      ]);
    } catch (err) {
      setProposalError(err instanceof Error ? err.message : "Could not apply workout plan.");
    } finally {
      setConfirmingPlan(false);
    }
  }

  async function replaceExercise(index: number, newName: string): Promise<void> {
    if (!session || actionBusy) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      const next = session.planned_exercises.map((ex, i) =>
        i === index ? { ...ex, name: newName } : ex
      );
      await vitalClient.updateWorkoutSession(session.id, { planned_exercises: next });
      setStatusMsg(`Swapped exercise to ${newName}.`);
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not swap exercise.");
    } finally {
      setActionBusy(false);
    }
  }

  async function logSetForExercise(): Promise<void> {
    if (!session || !logExName || actionBusy) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.updateWorkoutSession(session.id, {
        status: "in_progress",
        sets: [
          {
            exercise_name: logExName,
            set_number: 1,
            reps: parseInt(logReps, 10) || 8,
            weight_kg: parseFloat(logWeight) || 0,
            completed: true,
            duration_seconds: 0,
          },
        ],
      });
      setLogExName(null);
      setStatusMsg(`Logged set for ${logExName}.`);
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log set.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSwitchToHome(): Promise<void> {
    if (!session || actionBusy) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.updateWorkoutSession(session.id, { switch_to_home: true });
      setStatusMsg("Switched today's workout to Home Adaptation.");
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not switch session to home.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleMarkCompleted(): Promise<void> {
    if (!session || actionBusy) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.updateWorkoutSession(session.id, { status: "completed" });
      trackTelemetryEvent("workout_completed", {
        surface: "train_hub",
        modality: session.training_style,
      });
      const xpAwarded = res.xp_award?.xp_amount ?? 0;
      setStatusMsg(
        xpAwarded > 0
          ? `Workout marked completed (+${xpAwarded} T0 self-report progress XP). Tap Verify anytime for T2 Battle/leaderboard proof.`
          : "Workout marked completed (T0 self-report progress saved). Tap Verify for T2 live camera proof toward Battles & leaderboards."
      );
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not mark workout completed.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    session,
    weeklySessions,
    analytics,
    recovery,
    wearableStatus,
    featureFlags,
    prs,
    selectedStyle,
    proposal,
    setProposal,
    previewBusy,
    confirmingPlan,
    proposalError,
    setProposalError,
    logExName,
    setLogExName,
    logReps,
    setLogReps,
    logWeight,
    setLogWeight,
    actionBusy,
    statusMsg,
    errorMsg,
    loadTrain,
    requestPlanPreview,
    confirmAndApplyProposal,
    replaceExercise,
    logSetForExercise,
    handleSwitchToHome,
    handleMarkCompleted,
  };
}
