import { useCallback, useState } from "react";
import { isNoNumbersActive } from "@/src/components/fuel/fuelTypes";
import {
  type AuraPlanResponse,
  type CleanPlateStatus,
  type MealPlanGenerateInput,
  type MealPlanItem,
  type MealPlanResponse,
  type MealPlanSwapInput,
  type OfflineFoodEntry,
  type SupplementFastingCreateInput,
  type SupplementFastingListResponse,
  type SupplementFastingLogItem,
  vitalClient,
} from "@/src/lib/api";

export function useFuelPlanState() {
  const [plan, setPlan] = useState<MealPlanResponse | null>(null);
  const [cleanPlate, setCleanPlate] = useState<CleanPlateStatus | null>(null);
  const [suppFasting, setSuppFasting] = useState<SupplementFastingListResponse | null>(null);
  const [auraPlan, setAuraPlan] = useState<AuraPlanResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState(0);
  const [showShoppingList, setShowShoppingList] = useState(true);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [loggingCleanPlate, setLoggingCleanPlate] = useState(false);
  const [loggingEntry, setLoggingEntry] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [swapTarget, setSwapTarget] = useState<MealPlanItem | null>(null);
  const [swapResults, setSwapResults] = useState<readonly OfflineFoodEntry[]>([]);
  const [searchingSwap, setSearchingSwap] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [planSettled, cpSettled, sfSettled, auraSettled] = await Promise.all([
        vitalClient.getMealPlan().then(
          (val) => ({ ok: true as const, val }),
          (err) => ({ ok: false as const, err })
        ),
        vitalClient.getCleanPlate().then(
          (val) => ({ ok: true as const, val }),
          () => ({ ok: false as const })
        ),
        vitalClient.getSupplementFasting().then(
          (val) => ({ ok: true as const, val }),
          () => ({ ok: false as const })
        ),
        vitalClient.getAuraPlan().then(
          (val) => ({ ok: true as const, val }),
          () => ({ ok: false as const })
        ),
      ]);
      if (planSettled.ok) {
        setPlan(planSettled.val);
      } else {
        setErrorMsg(
          planSettled.err instanceof Error
            ? planSettled.err.message
            : "Could not load weekly meal plan."
        );
      }
      if (cpSettled.ok) setCleanPlate(cpSettled.val);
      if (sfSettled.ok) setSuppFasting(sfSettled.val);
      if (auraSettled.ok) setAuraPlan(auraSettled.val);
    } finally {
      setLoading(false);
    }
  }, []);

  const generatePlan = useCallback(
    async (input: MealPlanGenerateInput): Promise<boolean> => {
      if (generating) return false;
      setGenerating(true);
      setErrorMsg(null);
      try {
        const next = await vitalClient.generateMealPlan({
          force_regenerate: true,
          ...input,
        });
        setPlan(next);
        setSelectedDay(0);
        setStatusMsg("7-day meal plan updated.");
        return true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not generate meal plan.");
        return false;
      } finally {
        setGenerating(false);
      }
    },
    [generating]
  );

  const searchSwapFoods = useCallback(async (query: string) => {
    setSearchingSwap(true);
    try {
      const res = await vitalClient.searchFoods(query, { limit: 15 });
      setSwapResults(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not search replacement foods.");
    } finally {
      setSearchingSwap(false);
    }
  }, []);

  const performSwap = useCallback(
    async (payload: MealPlanSwapInput): Promise<boolean> => {
      if (swapping) return false;
      setSwapping(true);
      setErrorMsg(null);
      try {
        const updated = await vitalClient.swapMealPlanItem(payload);
        setPlan(updated);
        setSwapTarget(null);
        setStatusMsg("Meal swapped and shopping list updated.");
        return true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not swap meal.");
        return false;
      } finally {
        setSwapping(false);
      }
    },
    [swapping]
  );

  const checkInCleanPlate = useCallback(async () => {
    if (loggingCleanPlate) return;
    setLoggingCleanPlate(true);
    setErrorMsg(null);
    try {
      const updated = await vitalClient.logCleanPlate({ completed: true });
      setCleanPlate(updated);
      setStatusMsg("Clean Plate 30 check-in saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log Clean Plate check-in.");
    } finally {
      setLoggingCleanPlate(false);
    }
  }, [loggingCleanPlate]);

  const logEntry = useCallback(
    async (payload: SupplementFastingCreateInput): Promise<SupplementFastingLogItem | null> => {
      if (loggingEntry) return null;
      setLoggingEntry(true);
      setErrorMsg(null);
      try {
        const created = await vitalClient.logSupplementFasting(payload);
        setSuppFasting((prev) => {
          const prevItems = prev?.items ?? [];
          const nextItems = [created, ...prevItems.filter((it) => it.id !== created.id)];
          return {
            items: nextItems,
            fasting_today: Boolean(prev?.fasting_today || created.entry_kind === "fasting"),
            has_tul_warnings: Boolean(prev?.has_tul_warnings || created.tul_warning),
          };
        });
        setStatusMsg("Entry saved to today's log.");
        return created;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not save entry.");
        return null;
      } finally {
        setLoggingEntry(false);
      }
    },
    [loggingEntry]
  );

  const noNumbersMode = isNoNumbersActive(null, auraPlan) && Boolean(auraPlan);

  return {
    plan,
    cleanPlate,
    suppFasting,
    selectedDay,
    setSelectedDay,
    showShoppingList,
    setShowShoppingList,
    loading,
    generating,
    swapping,
    loggingCleanPlate,
    loggingEntry,
    errorMsg,
    statusMsg,
    noNumbersMode,
    swapTarget,
    setSwapTarget,
    swapResults,
    searchingSwap,
    loadAll,
    generatePlan,
    searchSwapFoods,
    performSwap,
    checkInCleanPlate,
    logEntry,
  };
}
