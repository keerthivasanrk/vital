import { useCallback, useState } from "react";
import { isNoNumbersActive } from "@/src/components/fuel/fuelTypes";
import {
  type FoodErrorReportInput,
  type MealDetailResponse,
  vitalClient,
} from "@/src/lib/api";
import type { CookingRichness, MealType } from "@/src/lib/copy";

export interface EditableMealItem {
  readonly id: string;
  readonly food_id: string | null;
  readonly display_name: string;
  readonly pot_quantity_g: number;
  readonly pot_added_oil_g: number;
  readonly unit: string | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function useMealDetailState(mealId: string | undefined) {
  const [meal, setMeal] = useState<MealDetailResponse | null>(null);
  const [noNumbersMode, setNoNumbersMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  const [mealType, setMealType] = useState<MealType>("lunch");
  const [richness, setRichness] = useState<CookingRichness>("standard");
  const [sharedServings, setSharedServings] = useState(1);
  const [consumedFraction, setConsumedFraction] = useState(1);
  const [items, setItems] = useState<EditableMealItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);

  const loadMeal = useCallback(async () => {
    if (!mealId) {
      setErrorMsg("Missing meal ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [detail, sumSettled, planSettled] = await Promise.all([
        vitalClient.getMealDetail(mealId),
        vitalClient.getNutritionSummary().then(
          (val) => val,
          () => null
        ),
        vitalClient.getAuraPlan().then(
          (val) => val,
          () => null
        ),
      ]);
      setMeal(detail);
      setNoNumbersMode(isNoNumbersActive(sumSettled, planSettled));

      const mt = detail.meal_type;
      setMealType(
        mt === "breakfast" || mt === "lunch" || mt === "snack" || mt === "dinner" || mt === "other"
          ? mt
          : "lunch"
      );
      const cr = detail.cooking_richness;
      setRichness(
        cr === "home_light" || cr === "standard" || cr === "restaurant_rich" ? cr : "standard"
      );
      const shared = Math.max(1, detail.shared_servings || 1);
      const consumed = Math.min(1, Math.max(0.01, detail.consumed_fraction || 1));
      setSharedServings(shared);
      setConsumedFraction(consumed);

      const prevScale = consumed / shared;
      setItems(
        detail.items.map((it) => ({
          id: it.id,
          food_id: it.food_id,
          display_name: it.display_name,
          pot_quantity_g: round2(Math.max(10, it.quantity_g / prevScale)),
          pot_added_oil_g: round2(Math.max(0, it.added_oil_g / prevScale)),
          unit: it.unit,
        }))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load meal details.");
    } finally {
      setLoading(false);
    }
  }, [mealId]);

  function adjustItemGrams(idx: number, deltaG: number): void {
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, pot_quantity_g: Math.max(10, round2(it.pot_quantity_g + deltaG)) } : it
      )
    );
  }

  function adjustItemOil(idx: number, deltaOil: number): void {
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, pot_added_oil_g: Math.max(0, round2(it.pot_added_oil_g + deltaOil)) } : it
      )
    );
  }

  async function saveChanges(): Promise<void> {
    if (!mealId || saving || items.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await vitalClient.updateMeal(mealId, {
        meal_type: mealType,
        cooking_richness: richness,
        shared_servings: sharedServings,
        consumed_fraction: consumedFraction,
        items: items.map((it) => ({
          food_id: it.food_id,
          display_name: it.display_name,
          quantity_g: it.pot_quantity_g,
          unit: null,
          serving_count: null,
          added_oil_g: it.pot_added_oil_g,
        })),
      });
      setMeal(updated);
      setStatusMsg("Meal updated & daily totals recalculated.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update meal.");
    } finally {
      setSaving(false);
    }
  }

  async function saveAsRecipe(name: string, servings: number): Promise<boolean> {
    if (!mealId || savingRecipe) return false;
    setSavingRecipe(true);
    setErrorMsg(null);
    try {
      await vitalClient.saveMealAsRecipe(mealId, {
        name,
        servings,
        cooking_richness: richness,
      });
      setStatusMsg(`Saved "${name}" to your recipes.`);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save meal as recipe.");
      return false;
    } finally {
      setSavingRecipe(false);
    }
  }

  async function submitErrorReport(payload: FoodErrorReportInput): Promise<boolean> {
    if (!reportTarget || submittingReport) return false;
    setSubmittingReport(true);
    setErrorMsg(null);
    try {
      await vitalClient.reportFoodError(reportTarget.id, payload);
      setReportTarget(null);
      setStatusMsg("Thank you — your catalog error report was submitted.");
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not submit error report.");
      return false;
    } finally {
      setSubmittingReport(false);
    }
  }

  async function confirmDelete(onDeleted: () => void): Promise<void> {
    if (!mealId || deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await vitalClient.deleteMeal(mealId);
      onDeleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete meal.");
      setDeleting(false);
    }
  }

  return {
    meal, noNumbersMode, loading, saving, deleting, savingRecipe, submittingReport,
    mealType, setMealType, richness, setRichness, sharedServings, setSharedServings,
    consumedFraction, setConsumedFraction, items, statusMsg, errorMsg,
    reportTarget, setReportTarget, loadMeal, adjustItemGrams, adjustItemOil,
    saveChanges, saveAsRecipe, submitErrorReport, confirmDelete,
  };
}
