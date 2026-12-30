import type { PlannedExerciseItem, PreviousWorkoutSetItem, WorkoutSetDetail } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { formatPaceMinPerKm } from "@/src/lib/runCycleMath";

export const BARBELL_PLATE_DENOMINATIONS_KG = [20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateSideStack {
  readonly weightKg: number;
  readonly count: number;
}

export interface BarbellPlateBreakdown {
  readonly targetKg: number;
  readonly barKg: number;
  readonly perSide: readonly PlateSideStack[];
  readonly achievedKg: number;
  readonly remainderKg: number;
}

export function computeBarbellPlatesKg(
  targetKg: number,
  barWeightKg = 20
): BarbellPlateBreakdown {
  const safeBar = Number.isFinite(barWeightKg) && barWeightKg > 0 ? barWeightKg : 20;
  const safeTarget = Number.isFinite(targetKg) && targetKg > 0 ? targetKg : safeBar;
  if (safeTarget <= safeBar) {
    return { targetKg: safeTarget, barKg: safeBar, perSide: [], achievedKg: safeBar, remainderKg: 0 };
  }

  let perSideRemaining = (safeTarget - safeBar) / 2;
  const perSide: PlateSideStack[] = [];
  let loadedPerSide = 0;

  for (const plate of BARBELL_PLATE_DENOMINATIONS_KG) {
    const count = Math.floor((perSideRemaining + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ weightKg: plate, count });
      loadedPerSide += plate * count;
      perSideRemaining -= plate * count;
    }
  }

  const achievedKg = Math.round((safeBar + loadedPerSide * 2) * 100) / 100;
  const remainderKg = Math.round(Math.max(0, safeTarget - achievedKg) * 100) / 100;
  return { targetKg: safeTarget, barKg: safeBar, perSide, achievedKg, remainderKg };
}

export interface SuggestedTarget {
  readonly kind: "reps" | "seconds";
  readonly value: number;
}

export function parseSuggestedTarget(repsText: string | undefined): SuggestedTarget {
  const text = (repsText ?? "").trim().toLowerCase();
  const secRange = text.match(/^(\d+)\s*-\s*(\d+)\s*s\b/);
  if (secRange) return { kind: "seconds", value: parseInt(secRange[1], 10) };
  const secSingle = text.match(/^(\d+)\s*s\b/);
  if (secSingle) return { kind: "seconds", value: parseInt(secSingle[1], 10) };
  const repRange = text.match(/^(\d+)\s*-\s*(\d+)/);
  if (repRange) return { kind: "reps", value: parseInt(repRange[1], 10) };
  const repSingle = text.match(/^(\d+)/);
  if (repSingle) return { kind: "reps", value: parseInt(repSingle[1], 10) };
  return { kind: "reps", value: 10 };
}

export interface ExerciseSetDraft {
  readonly reps: number;
  readonly weightKg: number;
  readonly durationSeconds: number;
  readonly nextSetNumber: number;
}

export function resolveInitialExerciseDraft(
  exercise: PlannedExerciseItem,
  loggedSets: readonly WorkoutSetDetail[],
  previousSets: readonly PreviousWorkoutSetItem[]
): ExerciseSetDraft {
  const matchingLogged = loggedSets.filter(
    (s) => s.exercise_name.trim().toLowerCase() === exercise.name.trim().toLowerCase()
  );
  const nextSetNumber = matchingLogged.length + 1;
  const latestLogged = matchingLogged[matchingLogged.length - 1];
  if (latestLogged) {
    return {
      reps: latestLogged.reps,
      weightKg: latestLogged.weight_kg,
      durationSeconds: latestLogged.duration_seconds,
      nextSetNumber,
    };
  }
  const matchedPrev =
    previousSets.find((p) => p.set_number === nextSetNumber) ?? previousSets[0];
  if (matchedPrev) {
    return {
      reps: matchedPrev.reps,
      weightKg: matchedPrev.weight_kg,
      durationSeconds: matchedPrev.duration_seconds,
      nextSetNumber,
    };
  }
  const parsed = parseSuggestedTarget(exercise.reps);
  return {
    reps: parsed.kind === "reps" ? parsed.value : 0,
    weightKg: 0,
    durationSeconds: parsed.kind === "seconds" ? parsed.value : 0,
    nextSetNumber,
  };
}

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatPersonalRecordMetric(recordType: string, value: number): string {
  switch (recordType) {
    case "weight_kg":
      return `${formatNumber(value, { decimals: 1 })} kg`;
    case "estimated_1rm_kg":
      return `${formatNumber(value, { decimals: 1 })} kg e1RM`;
    case "max_reps":
      return `${formatNumber(value)} reps`;
    case "hold_seconds":
      return `${formatNumber(value)} s`;
    case "fastest_pace_sec_per_km":
      return formatPaceMinPerKm(value);
    case "distance_km":
      return `${formatNumber(value, { decimals: 2 })} km`;
    default:
      return formatNumber(value, { decimals: 1 });
  }
}

export function buildShareFlexPostInput(params: {
  readonly title: string;
  readonly completedCount: number;
  readonly earnedPrsCount: number;
}) {
  return {
    post_type: "flex" as const,
    caption: `Completed ${params.title} (${params.completedCount} sets).`,
    visibility: "friends" as const,
    achievement_card: {
      title: params.title,
      metric: `${params.completedCount} sets · ${params.earnedPrsCount} PR(s)`,
      template: "aura_train",
    },
  };
}

export function buildSetPatchPayload(params: {
  readonly exerciseId?: string | null;
  readonly exerciseName: string;
  readonly draft: ExerciseSetDraft;
  readonly perceivedRpe: number | null;
}) {
  return {
    status: "in_progress" as const,
    sets: [
      {
        exercise_id: params.exerciseId ?? null,
        exercise_name: params.exerciseName,
        set_number: params.draft.nextSetNumber,
        reps: params.draft.reps,
        weight_kg: params.draft.weightKg,
        duration_seconds: params.draft.durationSeconds,
        completed: true,
        ...(params.perceivedRpe !== null ? { rpe: params.perceivedRpe } : {}),
      },
    ],
  };
}
