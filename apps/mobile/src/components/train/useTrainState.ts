import { useCallback, useState } from "react";
import type {
  ExerciseLibraryItem,
  PersonalRecordItem,
} from "@/src/components/train/TrainLibraryAndRecords";
import type { TodaySessionData } from "@/src/components/train/TrainSections";
import {
  vitalClient,
  type WorkoutGenerateInput,
  type WorkoutPlanProposalResponse,
} from "@/src/lib/api";
import { formatTrainingStyle } from "@/src/lib/copy";
import { vitalQueryClient } from "@/src/lib/queryClient";

export const TRAIN_STYLES = ["calisthenics", "gym", "home", "cardio", "yoga"] as const;
export type SelectableStyle = (typeof TRAIN_STYLES)[number];

export function useTrainState() {
  const [session, setSession] = useState<TodaySessionData | null>(null);
  const [exercises, setExercises] = useState<ExerciseLibraryItem[]>([]);
  const [prs, setPrs] = useState<PersonalRecordItem[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<SelectableStyle>("calisthenics");
  const [libraryCat, setLibraryCat] = useState<string>("calisthenics");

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
      const [wRes, exRes, prRes] = await Promise.all([
        vitalClient.getTodayWorkout(),
        vitalClient.getExercises(libraryCat),
        vitalClient.getPersonalRecords(),
      ]);
      setSession(wRes.session);
      setExercises(exRes);
      setPrs(prRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load training data.");
    }
  }, [libraryCat]);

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
      });
      setProposal(null);
      setStatusMsg(
        `Applied ${formatTrainingStyle(proposal.proposal.training_style)} plan and refreshed today's session.`
      );
      await Promise.all([
        loadTrain(),
        vitalClient.getDailySchedule(),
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
    exercises,
    prs,
    selectedStyle,
    libraryCat,
    setLibraryCat,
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
