import { useCallback, useState } from "react";
import { useRestTimer } from "@/src/components/train/useRestTimer";
import {
  vitalClient,
  type NewPersonalRecordAward,
  type ProgressionRecommendationItem,
  type WorkoutSessionDetailResponse,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  type ExerciseSetDraft,
  formatPersonalRecordMetric,
  resolveInitialExerciseDraft,
} from "@/src/lib/trainPlayerMath";

export interface SwapTarget {
  readonly index: number;
  readonly exerciseName: string;
  readonly alternatives: readonly string[];
}

export function useWorkoutPlayer(sessionId: string | undefined) {
  const [detail, setDetail] = useState<WorkoutSessionDetailResponse | null>(null);
  const [drafts, setDrafts] = useState<Readonly<Record<string, ExerciseSetDraft>>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [supersetMode, setSupersetMode] = useState(false);
  const [perceivedRpe, setPerceivedRpe] = useState<number | null>(null);
  const [sessionNotes, setSessionNotes] = useState("");
  const [earnedPrs, setEarnedPrs] = useState<readonly NewPersonalRecordAward[]>([]);
  const [finishSummaryOpen, setFinishSummaryOpen] = useState(false);
  const [sharingFlex, setSharingFlex] = useState(false);
  const rest = useRestTimer();

  const hydrateDrafts = useCallback((res: WorkoutSessionDetailResponse) => {
    const next: Record<string, ExerciseSetDraft> = {};
    for (const ex of res.planned_exercises) {
      const prevSets = res.previous_sets_by_exercise[ex.name] ?? [];
      next[ex.name] = resolveInitialExerciseDraft(ex, res.sets, prevSets);
    }
    setDrafts(next);
    if (res.perceived_rpe !== null && res.perceived_rpe !== undefined) {
      setPerceivedRpe(res.perceived_rpe);
    }
    if (res.session_notes) {
      setSessionNotes(res.session_notes);
    }
  }, []);

  const loadSession = useCallback(async () => {
    if (!sessionId) {
      setLoading(false);
      setErrorMsg("No workout session ID provided.");
      return;
    }
    setErrorMsg(null);
    try {
      const res = await vitalClient.getSessionDetail(sessionId);
      setDetail(res);
      hydrateDrafts(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load workout session.");
    } finally {
      setLoading(false);
    }
  }, [hydrateDrafts, sessionId]);

  function adjustDraft(
    exName: string,
    deltaReps: number,
    deltaWeightKg: number,
    deltaDurationSec = 0
  ): void {
    setDrafts((prev) => {
      const cur = prev[exName] ?? { reps: 10, weightKg: 0, durationSeconds: 0, nextSetNumber: 1 };
      return {
        ...prev,
        [exName]: {
          ...cur,
          reps: Math.max(0, cur.reps + deltaReps),
          weightKg: Math.max(0, Math.round((cur.weightKg + deltaWeightKg) * 4) / 4),
          durationSeconds: Math.max(0, cur.durationSeconds + deltaDurationSec),
        },
      };
    });
  }

  async function completeSet(index: number): Promise<void> {
    if (!detail || busy) return;
    const ex = detail.planned_exercises[index];
    if (!ex) return;
    const draft = drafts[ex.name] ?? { reps: 10, weightKg: 0, durationSeconds: 0, nextSetNumber: 1 };
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.updateWorkoutSession(detail.id, {
        status: "in_progress",
        sets: [
          {
            exercise_id: ex.exercise_id ?? null,
            exercise_name: ex.name,
            set_number: draft.nextSetNumber,
            reps: draft.reps,
            weight_kg: draft.weightKg,
            duration_seconds: draft.durationSeconds,
            completed: true,
            ...(perceivedRpe !== null ? { rpe: perceivedRpe } : {}),
          },
        ],
      });
      const newSetPrs = res.new_prs ?? [];
      if (newSetPrs.length > 0) {
        setEarnedPrs((prev) => [...prev, ...newSetPrs]);
        triggerHaptic("levelUp");
        setStatusMsg(
          `New PR on ${ex.name}: ${formatPersonalRecordMetric(newSetPrs[0].record_type, newSetPrs[0].value)}`
        );
      } else {
        triggerHaptic("light");
        setStatusMsg(`Logged set ${draft.nextSetNumber} for ${ex.name}.`);
      }
      const restSec = supersetMode
        ? Math.max(30, Math.round((ex.rest_seconds ?? 90) * 0.5))
        : (ex.rest_seconds ?? 90);
      rest.startRestTimer(restSec);
      await loadSession();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log workout set.");
    } finally {
      setBusy(false);
    }
  }

  async function swapExercise(index: number, newName: string, newExId?: string): Promise<void> {
    if (!detail || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = detail.planned_exercises.map((item, i) =>
        i === index ? { ...item, name: newName, ...(newExId ? { exercise_id: newExId } : {}) } : item
      );
      await vitalClient.updateWorkoutSession(detail.id, { planned_exercises: next });
      setStatusMsg(`Swapped to ${newName}.`);
      await loadSession();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not swap exercise.");
    } finally {
      setBusy(false);
    }
  }

  async function applyProgression(index: number, rec: ProgressionRecommendationItem): Promise<void> {
    if (!detail || busy) return;
    const ex = detail.planned_exercises[index];
    if (!ex) return;
    if (rec.recommendation_type === "increase_load" && rec.recommended_weight_kg !== undefined) {
      setDrafts((prev) => {
        const cur = prev[ex.name] ?? { reps: 10, weightKg: 0, durationSeconds: 0, nextSetNumber: 1 };
        return { ...prev, [ex.name]: { ...cur, weightKg: rec.recommended_weight_kg ?? cur.weightKg } };
      });
      setStatusMsg(`Prefilled ${rec.recommended_weight_kg} kg for ${ex.name}.`);
      return;
    }
    if (rec.next_exercise_name) {
      await swapExercise(index, rec.next_exercise_name, rec.next_exercise_id);
    }
  }

  async function finishWorkout(): Promise<void> {
    if (!detail || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.updateWorkoutSession(detail.id, {
        status: "completed",
        ...(perceivedRpe !== null ? { perceived_rpe: perceivedRpe } : {}),
        ...(sessionNotes.trim() ? { session_notes: sessionNotes.trim() } : {}),
      });
      const finishPrs = res.new_prs ?? [];
      if (finishPrs.length > 0) setEarnedPrs((prev) => [...prev, ...finishPrs]);
      triggerHaptic(finishPrs.length > 0 || earnedPrs.length > 0 ? "levelUp" : "success");
      rest.setRestRunning(false);
      await loadSession();
      setFinishSummaryOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete workout.");
    } finally {
      setBusy(false);
    }
  }

  async function shareFlexCard(): Promise<void> {
    if (!detail || sharingFlex) return;
    setSharingFlex(true);
    setErrorMsg(null);
    try {
      const completedCount = detail.sets.filter((s) => s.completed).length;
      await vitalClient.createPost({
        post_type: "flex",
        caption: `Completed ${detail.title} (${completedCount} sets).`,
        visibility: "friends",
        achievement_card: {
          title: detail.title,
          metric: `${completedCount} sets · ${earnedPrs.length} PR(s)`,
          template: "aura_train",
        },
      });
      setFinishSummaryOpen(false);
      setStatusMsg("Shared Flex Card with your Chasers on Pulse.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share Flex Card.");
    } finally {
      setSharingFlex(false);
    }
  }

  return {
    detail,
    drafts,
    loading,
    busy,
    errorMsg,
    statusMsg,
    restRemainingSec: rest.restRemainingSec,
    restTotalSec: rest.restTotalSec,
    restRunning: rest.restRunning,
    setRestRunning: rest.setRestRunning,
    addRestSeconds: rest.addRestSeconds,
    skipRestTimer: rest.skipRestTimer,
    supersetMode,
    toggleSupersetMode: () => setSupersetMode((prev) => !prev),
    perceivedRpe,
    setPerceivedRpe,
    sessionNotes,
    setSessionNotes,
    earnedPrs,
    finishSummaryOpen,
    setFinishSummaryOpen,
    sharingFlex,
    loadSession,
    adjustDraft,
    completeSet,
    applyProgression,
    swapExercise,
    finishWorkout,
    shareFlexCard,
  };
}
