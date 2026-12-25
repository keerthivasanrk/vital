import { useCallback, useState } from "react";
import { vitalClient, type ExerciseListItem, type SkillTreeChain } from "@/src/lib/api";

export function useExerciseLibraryState(initialTab?: string) {
  const [activeTab, setActiveTab] = useState<"library" | "skills">(
    initialTab === "skills" ? "skills" : "library"
  );
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<string>("all");
  const [equipment, setEquipment] = useState<string>("all");
  const [exercises, setExercises] = useState<readonly ExerciseListItem[]>([]);
  const [trees, setTrees] = useState<Readonly<Record<string, SkillTreeChain>>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      if (activeTab === "skills") {
        const analytics = await vitalClient.getWorkoutAnalytics(30);
        setTrees(analytics.calisthenics_skill_trees);
      } else {
        const items = await vitalClient.searchExercises({
          ...(query.trim() ? { q: query.trim() } : {}),
          ...(modality !== "all" ? { category: modality } : {}),
          ...(difficulty !== "all" ? { difficulty } : {}),
          ...(equipment !== "all" ? { equipment } : {}),
          limit: 100,
        });
        setExercises(items);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load exercise library.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, difficulty, equipment, modality, query]);

  const resetFilters = useCallback(() => {
    setQuery("");
    setModality("all");
    setDifficulty("all");
    setEquipment("all");
  }, []);

  return {
    activeTab,
    setActiveTab,
    query,
    setQuery,
    modality,
    setModality,
    difficulty,
    setDifficulty,
    equipment,
    setEquipment,
    exercises,
    trees,
    loading,
    errorMsg,
    loadData,
    resetFilters,
  };
}
