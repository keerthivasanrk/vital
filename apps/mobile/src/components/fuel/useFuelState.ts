import { useCallback, useState } from "react";
import type { DraftMealIngredient } from "@/src/components/fuel/FuelMealEditorTab";
import type { MealRecommendationItem } from "@/src/components/fuel/FuelOverviewTab";
import type { FoodItem, NutritionSummary } from "@/src/lib/api";
import { vitalClient } from "@/src/lib/api";
import type { CookingRichness, MealType } from "@/src/lib/copy";

export function useFuelState() {
  const [summary, setSummary] = useState<NutritionSummary | null>(null);
  const [history, setHistory] = useState<
    { date: string; calories: number; protein_g: number }[]
  >([]);
  const [recs, setRecs] = useState<MealRecommendationItem[]>([]);

  const [query, setQuery] = useState("");
  const [searchExecuted, setSearchExecuted] = useState(false);
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [draftItems, setDraftItems] = useState<DraftMealIngredient[]>([]);
  const [mealType, setMealType] = useState<Exclude<MealType, "other">>("lunch");
  const [richness, setRichness] = useState<CookingRichness>("standard");
  const [savingMeal, setSavingMeal] = useState(false);

  const [showCustomizeTargets, setShowCustomizeTargets] = useState(false);
  const [customKcal, setCustomKcal] = useState("2200");
  const [customProtein, setCustomProtein] = useState("130");
  const [savingTargets, setSavingTargets] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFuel = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [sumRes, histRes, recRes] = await Promise.all([
        vitalClient.getNutritionSummary(),
        vitalClient.getNutritionHistory(7),
        vitalClient.getMealRecommendations(),
      ]);
      setSummary(sumRes);
      setHistory(histRes.history);
      setRecs(recRes.suggestions);
      setCustomKcal(String(sumRes.targets.calories));
      setCustomProtein(String(sumRes.targets.protein_g));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Fuel dashboard.");
    }
  }, []);

  async function runSearch(): Promise<void> {
    setErrorMsg(null);
    try {
      const res = await vitalClient.searchFoods(query);
      setSearchResults(res.items);
      setSearchExecuted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Food search failed.");
    }
  }

  function addIngredientToDraft(food: FoodItem): void {
    setDraftItems((prev) => [
      ...prev,
      {
        food_id: food.id,
        display_name: food.canonical_name,
        quantity_g: food.default_serving_g,
        kcal_per_100g: food.calories_per_100g,
        protein_per_100g: food.protein_g_per_100g,
        fat_per_100g: food.fat_g_per_100g ?? 0,
      },
    ]);
  }

  function adjustDraftWeight(idx: number, delta: number): void {
    setDraftItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, quantity_g: Math.max(10, item.quantity_g + delta) } : item
      )
    );
  }

  async function saveDraftMeal(): Promise<void> {
    if (draftItems.length === 0 || savingMeal) return;
    setSavingMeal(true);
    setErrorMsg(null);
    try {
      await vitalClient.logMeal({
        meal_type: mealType,
        input_method: "text",
        cooking_richness: richness,
        items: draftItems.map((d) => ({
          food_id: d.food_id,
          display_name: d.display_name,
          quantity_g: d.quantity_g,
        })),
      });
      setDraftItems([]);
      setStatusMsg("Meal logged & daily fuel targets updated.");
      await loadFuel();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log meal.");
    } finally {
      setSavingMeal(false);
    }
  }

  async function saveCustomTargets(): Promise<void> {
    if (savingTargets) return;
    setSavingTargets(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.customizeTargets({
        calorie_target_kcal: parseInt(customKcal, 10) || 2000,
        protein_g: parseInt(customProtein, 10) || 120,
      });
      setShowCustomizeTargets(false);
      setStatusMsg(
        res.safety_adjustments.length > 0
          ? res.safety_adjustments.join(" ")
          : "Custom nutrition targets updated."
      );
      await loadFuel();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save custom targets.");
    } finally {
      setSavingTargets(false);
    }
  }

  return {
    summary,
    history,
    recs,
    query,
    setQuery,
    searchExecuted,
    setSearchExecuted,
    searchResults,
    draftItems,
    setDraftItems,
    mealType,
    setMealType,
    richness,
    setRichness,
    savingMeal,
    showCustomizeTargets,
    setShowCustomizeTargets,
    customKcal,
    setCustomKcal,
    customProtein,
    setCustomProtein,
    savingTargets,
    statusMsg,
    errorMsg,
    loadFuel,
    runSearch,
    addIngredientToDraft,
    adjustDraftWeight,
    saveDraftMeal,
    saveCustomTargets,
  };
}
