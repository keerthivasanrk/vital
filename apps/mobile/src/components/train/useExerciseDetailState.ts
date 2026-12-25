import { useCallback, useState } from "react";
import { vitalClient, type ExerciseDetailResponse } from "@/src/lib/api";

export function useExerciseDetailState(exerciseId: string | undefined) {
  const [detail, setDetail] = useState<ExerciseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!exerciseId) {
      setLoading(false);
      setErrorMsg("No exercise ID provided.");
      return;
    }
    setErrorMsg(null);
    try {
      const res = await vitalClient.getExerciseDetail(exerciseId);
      setDetail(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load exercise details.");
    } finally {
      setLoading(false);
    }
  }, [exerciseId]);

  return { detail, loading, errorMsg, loadDetail };
}
