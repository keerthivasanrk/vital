import { useCallback, useMemo, useState } from "react";
import {
  type CustomFoodDraft,
  EMPTY_CUSTOM_FOOD_DRAFT,
} from "@/src/components/fuel/fuelTypes";
import {
  type FoodErrorReportInput,
  type LabelOcrParseResponse,
  type NutritionSummary,
  type UserUtensilsResponse,
  vitalClient,
} from "@/src/lib/api";

interface UseFuelSettingsToolsArgs {
  readonly summary: NutritionSummary | null;
  readonly utensils: UserUtensilsResponse | null;
  readonly onUtensilsUpdated: (next: UserUtensilsResponse) => void;
  readonly onRefreshFuel: (statusMessage: string) => Promise<void>;
  readonly onRefreshCatalog: () => Promise<void>;
  readonly onError: (msg: string | null) => void;
}

const CALIBRATABLE_KEYS = ["small_katori", "medium_bowl", "large_bowl", "cup"] as const;
const DEFAULT_VOLUMES: Readonly<Record<string, string>> = {
  small_katori: "120",
  medium_bowl: "220",
  large_bowl: "350",
  cup: "240",
};

export function useFuelSettingsTools({
  summary,
  utensils,
  onUtensilsUpdated,
  onRefreshFuel,
  onRefreshCatalog,
  onError,
}: UseFuelSettingsToolsArgs) {
  const [customKcalOverride, setCustomKcalOverride] = useState<string | null>(null);
  const [customProteinOverride, setCustomProteinOverride] = useState<string | null>(null);
  const [savingTargets, setSavingTargets] = useState(false);

  const [utensilOverrides, setUtensilOverrides] = useState<Record<string, string>>({});
  const [savingUtensils, setSavingUtensils] = useState(false);

  const [customFoodDraft, setCustomFoodDraft] = useState<CustomFoodDraft>(EMPTY_CUSTOM_FOOD_DRAFT);
  const [savingCustomFood, setSavingCustomFood] = useState(false);

  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  const customKcal =
    customKcalOverride ?? String(Math.round(summary?.targets.calories ?? 2000));
  const customProtein =
    customProteinOverride ?? String(Math.round(summary?.targets.protein_g ?? 120));

  const utensilDrafts = useMemo(() => {
    const out: Record<string, string> = { ...DEFAULT_VOLUMES };
    if (utensils?.volumes_ml) {
      for (const k of CALIBRATABLE_KEYS) {
        const val = utensils.volumes_ml[k];
        if (val !== undefined) out[k] = String(Math.round(val));
      }
    }
    return { ...out, ...utensilOverrides };
  }, [utensils, utensilOverrides]);

  const saveCustomTargets = useCallback(async (): Promise<boolean> => {
    if (savingTargets) return false;
    setSavingTargets(true);
    onError(null);
    try {
      const res = await vitalClient.customizeTargets({
        calorie_target_kcal: parseInt(customKcal, 10) || 2000,
        protein_g: parseInt(customProtein, 10) || 120,
      });
      setCustomKcalOverride(null);
      setCustomProteinOverride(null);
      const msg =
        res.safety_adjustments.length > 0
          ? res.safety_adjustments.join(" ")
          : "Custom nutrition targets updated.";
      await onRefreshFuel(msg);
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save custom targets.");
      return false;
    } finally {
      setSavingTargets(false);
    }
  }, [customKcal, customProtein, onError, onRefreshFuel, savingTargets]);

  const resetToRecommendedTargets = useCallback(async (): Promise<boolean> => {
    if (savingTargets) return false;
    setSavingTargets(true);
    onError(null);
    try {
      await vitalClient.resetTargets();
      setCustomKcalOverride(null);
      setCustomProteinOverride(null);
      await onRefreshFuel("Targets reset to deterministic Recommended values.");
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not reset targets.");
      return false;
    } finally {
      setSavingTargets(false);
    }
  }, [onError, onRefreshFuel, savingTargets]);

  const saveUtensils = useCallback(async (): Promise<boolean> => {
    if (savingUtensils) return false;
    setSavingUtensils(true);
    onError(null);
    try {
      const presets = CALIBRATABLE_KEYS.map((key) => ({
        utensil_key: key,
        volume_ml: Math.max(10, Math.min(5000, parseFloat(utensilDrafts[key] || "120") || 120)),
      }));
      const updated = await vitalClient.updateUtensils({ presets });
      onUtensilsUpdated(updated);
      setUtensilOverrides({});
      await onRefreshFuel("My Bowls volumes updated.");
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save utensil volumes.");
      return false;
    } finally {
      setSavingUtensils(false);
    }
  }, [onError, onRefreshFuel, onUtensilsUpdated, savingUtensils, utensilDrafts]);

  const prefillCustomFoodFromOcr = useCallback((ocr: LabelOcrParseResponse) => {
    const p100 = ocr.per_100g;
    setCustomFoodDraft({
      ...EMPTY_CUSTOM_FOOD_DRAFT,
      default_serving_g: String(ocr.serving_size_g ?? 100),
      calories_per_100g: String(Math.round(p100.calories_per_100g ?? ocr.calories ?? 0)),
      protein_g_per_100g: String(p100.protein_g_per_100g ?? ocr.protein_g ?? 0),
      carbs_g_per_100g: String(p100.carbs_g_per_100g ?? ocr.carbs_g ?? 0),
      fat_g_per_100g: String(p100.fat_g_per_100g ?? ocr.fat_g ?? 0),
      fibre_g_per_100g: String(p100.fibre_g_per_100g ?? ocr.fibre_g ?? 0),
    });
  }, []);

  const submitCustomFood = useCallback(async () => {
    if (savingCustomFood) return null;
    if (!customFoodDraft.canonical_name.trim()) {
      onError("Please enter a food name.");
      return null;
    }
    setSavingCustomFood(true);
    onError(null);
    try {
      const tags: string[] = [];
      if (customFoodDraft.vegetarian) tags.push("vegetarian");
      if (customFoodDraft.jainSafe) tags.push("jain_safe");
      const created = await vitalClient.createCustomFood({
        canonical_name: customFoodDraft.canonical_name.trim(),
        category: customFoodDraft.category,
        default_serving_g: parseFloat(customFoodDraft.default_serving_g) || 100,
        calories_per_100g: parseFloat(customFoodDraft.calories_per_100g) || 0,
        protein_g_per_100g: parseFloat(customFoodDraft.protein_g_per_100g) || 0,
        carbs_g_per_100g: parseFloat(customFoodDraft.carbs_g_per_100g) || 0,
        fat_g_per_100g: parseFloat(customFoodDraft.fat_g_per_100g) || 0,
        fibre_g_per_100g: parseFloat(customFoodDraft.fibre_g_per_100g) || 0,
        barcode: customFoodDraft.barcode.trim() || undefined,
        dietary_tags: tags,
      });
      setCustomFoodDraft(EMPTY_CUSTOM_FOOD_DRAFT);
      await onRefreshCatalog();
      await onRefreshFuel(`Saved custom food "${created.canonical_name}" to your private catalog.`);
      return created;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save custom food.");
      return null;
    } finally {
      setSavingCustomFood(false);
    }
  }, [customFoodDraft, onError, onRefreshCatalog, onRefreshFuel, savingCustomFood]);

  const submitFoodErrorReport = useCallback(
    async (foodId: string, payload: FoodErrorReportInput): Promise<boolean> => {
      if (submittingReport) return false;
      setSubmittingReport(true);
      onError(null);
      try {
        await vitalClient.reportFoodError(foodId, payload);
        setReportTarget(null);
        await onRefreshFuel("Thank you — your catalog error report has been queued for review.");
        return true;
      } catch (err) {
        onError(err instanceof Error ? err.message : "Could not submit error report.");
        return false;
      } finally {
        setSubmittingReport(false);
      }
    },
    [onError, onRefreshFuel, submittingReport]
  );

  return {
    customKcal,
    setCustomKcal: setCustomKcalOverride,
    customProtein,
    setCustomProtein: setCustomProteinOverride,
    savingTargets,
    saveCustomTargets,
    resetToRecommendedTargets,
    utensilDrafts,
    setUtensilDraft: (k: string, val: string) =>
      setUtensilOverrides((prev) => ({ ...prev, [k]: val })),
    savingUtensils,
    saveUtensils,
    customFoodDraft,
    setCustomFoodDraft,
    savingCustomFood,
    prefillCustomFoodFromOcr,
    submitCustomFood,
    reportTarget,
    setReportTarget,
    submittingReport,
    submitFoodErrorReport,
  };
}
