import { useCallback, useMemo, useState } from "react";
import type { PendingFuelDraft } from "@/src/components/fuel/fuelDraftBridge";
import {
  buildFoodFilterOptions,
  type DietaryFilterId,
  type DraftBuilderItem,
  draftItemToApiMealItem,
  draftItemToNutritionInput,
  findOfflineCatalogMatch,
  foodToDraftItem,
} from "@/src/components/fuel/fuelTypes";
import {
  type FoodDetailResponse,
  type FoodItem,
  type OfflineCatalogPayload,
  type OfflineFoodEntry,
  type UserUtensilsResponse,
  vitalClient,
} from "@/src/lib/api";
import type { CookingRichness, FoodUnit, MealType } from "@/src/lib/copy";
import { computeDraftMealTotals, filterOfflineFoods } from "@/src/lib/mealBuilderMath";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

interface UseFuelBuilderArgs {
  readonly offlineCatalog: OfflineCatalogPayload | null;
  readonly utensils: UserUtensilsResponse | null;
  readonly onSaved: (message: string) => Promise<void>;
  readonly onError: (msg: string | null) => void;
}

export function useFuelBuilderState({
  offlineCatalog,
  utensils,
  onSaved,
  onError,
}: UseFuelBuilderArgs) {
  const [query, setQuery] = useState("");
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilterId>("all");
  const [onlineResults, setOnlineResults] = useState<OfflineFoodEntry[]>([]);
  const [onlineSearching, setOnlineSearching] = useState(false);
  const [onlineExecuted, setOnlineExecuted] = useState(false);

  const [draftItems, setDraftItems] = useState<DraftBuilderItem[]>([]);
  const [mealType, setMealType] = useState<Exclude<MealType, "other">>("lunch");
  const [richness, setRichness] = useState<CookingRichness>("standard");
  const [sharedServings, setSharedServings] = useState(1);
  const [consumedFraction, setConsumedFraction] = useState(1);
  const [isFastingDay, setIsFastingDay] = useState(false);
  const [inputMethod, setInputMethod] = useState<"text" | "camera" | "voice" | "barcode">("text");
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [savingMeal, setSavingMeal] = useState(false);

  const filterOptions = useMemo(() => buildFoodFilterOptions(dietaryFilter), [dietaryFilter]);

  const localResults = useMemo(() => {
    if (!offlineCatalog) return [] as readonly OfflineFoodEntry[];
    return filterOfflineFoods(offlineCatalog, query, filterOptions);
  }, [offlineCatalog, query, filterOptions]);

  const searchResults = useMemo(() => {
    if (onlineExecuted && onlineResults.length > 0) {
      const seen = new Set(localResults.map((f) => f.id));
      const extras = onlineResults.filter((f) => !seen.has(f.id));
      return [...localResults, ...extras];
    }
    return localResults;
  }, [localResults, onlineExecuted, onlineResults]);

  const draftTotals = useMemo(
    () =>
      computeDraftMealTotals(draftItems.map(draftItemToNutritionInput), {
        cooking_richness: richness,
        shared_servings: sharedServings,
        consumed_fraction: consumedFraction,
        custom_utensils: utensils?.volumes_ml ?? null,
        densities: offlineCatalog?.densities ?? null,
      }),
    [draftItems, richness, sharedServings, consumedFraction, utensils, offlineCatalog]
  );

  const runOnlineSearch = useCallback(async () => {
    onError(null);
    setOnlineSearching(true);
    try {
      const res = await vitalClient.searchFoods(query, filterOptions);
      setOnlineResults(res.items);
      setOnlineExecuted(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Food search failed.");
    } finally {
      setOnlineSearching(false);
    }
  }, [filterOptions, onError, query]);

  const addFoodToDraft = useCallback(
    (food: FoodItem | OfflineFoodEntry | FoodDetailResponse, unit: FoodUnit = "grams", count = 1) => {
      setDraftItems((prev) => [...prev, foodToDraftItem(food, unit, count)]);
    },
    []
  );

  const loadPendingDraft = useCallback(
    (pending: PendingFuelDraft) => {
      setMealType(pending.meal_type);
      setRichness(pending.cooking_richness);
      setInputMethod(pending.input_method === "camera" ? "camera" : "text");
      setEvidenceId(pending.evidence_id ?? null);
      setDraftItems(
        pending.items.map((item, idx) => ({
          id: `pending-${idx}-${Date.now()}`,
          food: findOfflineCatalogMatch(offlineCatalog, item.food_id),
          food_id: item.food_id,
          display_name: item.display_name,
          unit: "grams",
          serving_count: 1,
          quantity_g: Math.max(10, item.quantity_g),
          added_oil_g: 0,
          calories_per_100g: item.calories_per_100g,
          protein_g_per_100g: item.protein_g_per_100g,
          carbs_g_per_100g: item.carbs_g_per_100g,
          fat_g_per_100g: item.fat_g_per_100g,
          fibre_g_per_100g: item.fibre_g_per_100g,
          nutrient_basis: "cooked",
        }))
      );
    },
    [offlineCatalog]
  );

  const updateDraftItemUnit = useCallback((idx: number, unit: FoodUnit) => {
    setDraftItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, unit, serving_count: unit === "grams" ? 1 : Math.max(0.5, item.serving_count) } : item
      )
    );
  }, []);

  const adjustDraftItemAmount = useCallback((idx: number, delta: number) => {
    setDraftItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (item.unit === "grams") {
          return { ...item, quantity_g: Math.max(10, Math.round(item.quantity_g + delta)) };
        }
        const step = delta > 0 ? 0.5 : -0.5;
        return { ...item, serving_count: Math.max(0.5, Math.round((item.serving_count + step) * 2) / 2) };
      })
    );
  }, []);

  const adjustDraftItemOil = useCallback((idx: number, deltaOil: number) => {
    setDraftItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, added_oil_g: Math.max(0, Math.round((item.added_oil_g + deltaOil) * 2) / 2) } : item
      )
    );
  }, []);

  const removeDraftItem = useCallback((idx: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const saveDraftMeal = useCallback(async () => {
    if (draftItems.length === 0 || savingMeal) return;
    setSavingMeal(true);
    onError(null);
    try {
      await vitalClient.logMeal({
        meal_type: mealType,
        input_method: inputMethod,
        evidence_id: evidenceId ?? undefined,
        cooking_richness: richness,
        shared_servings: sharedServings,
        consumed_fraction: consumedFraction,
        is_fasting_day: isFastingDay,
        items: draftItems.map((d, idx) =>
          draftItemToApiMealItem(d, draftTotals.items[idx]?.pot_grams ?? d.quantity_g)
        ),
      });
      trackTelemetryEvent("meal_saved", { surface: "fuel_builder", input_method: inputMethod });
      setDraftItems([]);
      setEvidenceId(null);
      setInputMethod("text");
      await onSaved("Meal logged & daily fuel targets updated.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not log meal.");
    } finally {
      setSavingMeal(false);
    }
  }, [
    consumedFraction,
    draftItems,
    draftTotals.items,
    evidenceId,
    inputMethod,
    isFastingDay,
    mealType,
    onError,
    onSaved,
    richness,
    savingMeal,
    sharedServings,
  ]);

  return {
    query, setQuery, dietaryFilter, setDietaryFilter,
    searchResults, onlineSearching, onlineExecuted, setOnlineExecuted, runOnlineSearch,
    draftItems, setDraftItems, mealType, setMealType, richness, setRichness,
    sharedServings, setSharedServings, consumedFraction, setConsumedFraction,
    isFastingDay, setIsFastingDay, savingMeal, draftTotals,
    addFoodToDraft, loadPendingDraft, updateDraftItemUnit,
    adjustDraftItemAmount, adjustDraftItemOil, removeDraftItem, saveDraftMeal,
  };
}
