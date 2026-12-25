import { useCallback, useState } from "react";
import { isNoNumbersActive } from "@/src/components/fuel/fuelTypes";
import type { MealRecommendationItem } from "@/src/components/fuel/FuelOverviewTab";
import {
  type AuraPlanResponse,
  type NutritionSummary,
  type OfflineCatalogPayload,
  type TargetMode,
  type UserUtensilsResponse,
  vitalClient,
} from "@/src/lib/api";
import { getCachedOfflineCatalog, syncOfflineCatalogIfStale } from "@/src/lib/offlineFoodCache";

export function useFuelState() {
  const [summary, setSummary] = useState<NutritionSummary | null>(null);
  const [history, setHistory] = useState<
    { date: string; calories: number; protein_g: number }[]
  >([]);
  const [recs, setRecs] = useState<MealRecommendationItem[]>([]);
  const [auraPlan, setAuraPlan] = useState<AuraPlanResponse | null>(null);
  const [utensils, setUtensils] = useState<UserUtensilsResponse | null>(null);
  const [offlineCatalog, setOfflineCatalog] = useState<OfflineCatalogPayload | null>(() =>
    getCachedOfflineCatalog()
  );
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFuel = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sumRes, histRes, recRes, planSettled, utensilsSettled, catalogSettled] =
        await Promise.all([
          vitalClient.getNutritionSummary(),
          vitalClient.getNutritionHistory(7),
          vitalClient.getMealRecommendations(),
          vitalClient.getAuraPlan().then(
            (val) => ({ ok: true as const, val }),
            () => ({ ok: false as const })
          ),
          vitalClient.getUtensils().then(
            (val) => ({ ok: true as const, val }),
            () => ({ ok: false as const })
          ),
          syncOfflineCatalogIfStale().then(
            (val) => ({ ok: true as const, val }),
            () => ({ ok: false as const })
          ),
        ]);
      setSummary(sumRes);
      setHistory(histRes.history);
      setRecs(recRes.suggestions);
      if (planSettled.ok) setAuraPlan(planSettled.val);
      if (utensilsSettled.ok) setUtensils(utensilsSettled.val);
      if (catalogSettled.ok && catalogSettled.val) setOfflineCatalog(catalogSettled.val);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Fuel dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const synced = await syncOfflineCatalogIfStale();
      if (synced) setOfflineCatalog(synced);
    } catch {
      // Keep cached offline catalog when offline
    }
  }, []);

  const noNumbersMode = isNoNumbersActive(summary, auraPlan);
  const targetMode: TargetMode =
    auraPlan?.target_mode ?? (auraPlan?.is_custom_override ? "custom" : "recommended");

  return {
    summary,
    history,
    recs,
    auraPlan,
    utensils,
    setUtensils,
    offlineCatalog,
    loading,
    noNumbersMode,
    targetMode,
    statusMsg,
    setStatusMsg,
    errorMsg,
    setErrorMsg,
    loadFuel,
    refreshCatalog,
  };
}
