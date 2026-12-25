import { useCallback, useState } from "react";
import { consumePendingFuelDraft } from "@/src/components/fuel/fuelDraftBridge";
import {
  type FuelQuickSheetId,
  type FuelTabId,
  findOfflineCatalogMatch,
} from "@/src/components/fuel/fuelTypes";
import { useFuelBuilderState } from "@/src/components/fuel/useFuelBuilderState";
import { useFuelQuickTools } from "@/src/components/fuel/useFuelQuickTools";
import { useFuelSettingsTools } from "@/src/components/fuel/useFuelSettingsTools";
import { useFuelState } from "@/src/components/fuel/useFuelState";
import { type NextMealSuggestion, vitalClient } from "@/src/lib/api";

export function useFuelDashboardController(routeTabParam?: string) {
  const [tab, setTab] = useState<FuelTabId>("overview");
  const [activeSheet, setActiveSheet] = useState<FuelQuickSheetId>(null);

  const fuel = useFuelState();
  const { loadFuel, setStatusMsg, setErrorMsg } = fuel;

  const handleRefreshWithStatus = useCallback(
    async (msg: string) => {
      setStatusMsg(msg);
      await loadFuel();
    },
    [loadFuel, setStatusMsg]
  );

  const builder = useFuelBuilderState({
    offlineCatalog: fuel.offlineCatalog,
    utensils: fuel.utensils,
    onSaved: handleRefreshWithStatus,
    onError: setErrorMsg,
  });

  const handleAddNextMealToBuilder = useCallback(
    async (opt: NextMealSuggestion) => {
      const localMatch = findOfflineCatalogMatch(fuel.offlineCatalog, opt.food_id);
      if (localMatch) {
        builder.addFoodToDraft(localMatch);
      } else if (opt.food_id) {
        try {
          const detail = await vitalClient.getFoodDetail(opt.food_id);
          builder.addFoodToDraft(detail);
        } catch {
          builder.addFoodToDraft({
            id: opt.food_id,
            canonical_name: opt.title,
            category: "composite",
            default_serving_g: 100,
            calories_per_100g: opt.calories,
            protein_g_per_100g: opt.protein_g,
            carbs_g_per_100g: opt.carbs_g,
            fat_g_per_100g: opt.fat_g,
            fibre_g_per_100g: opt.fibre_g,
          });
        }
      } else {
        builder.addFoodToDraft({
          id: opt.recipe_id ?? opt.option_id,
          canonical_name: opt.title,
          category: "composite",
          default_serving_g: 250,
          calories_per_100g: opt.calories / 2.5,
          protein_g_per_100g: opt.protein_g / 2.5,
          carbs_g_per_100g: opt.carbs_g / 2.5,
          fat_g_per_100g: opt.fat_g / 2.5,
          fibre_g_per_100g: opt.fibre_g / 2.5,
        });
      }
      setActiveSheet(null);
      setTab("builder");
      setStatusMsg(`Added "${opt.title}" to Meal Builder.`);
    },
    [builder, fuel.offlineCatalog, setStatusMsg]
  );

  const quickTools = useFuelQuickTools({
    onRefreshFuel: handleRefreshWithStatus,
    onError: setErrorMsg,
    onAddNextMealToBuilder: handleAddNextMealToBuilder,
    onAddBarcodeToBuilder: (food) => {
      builder.addFoodToDraft(food);
      setActiveSheet(null);
      setTab("builder");
      setStatusMsg(`Added "${food.canonical_name}" to Meal Builder.`);
    },
  });

  const settingsTools = useFuelSettingsTools({
    summary: fuel.summary,
    utensils: fuel.utensils,
    onUtensilsUpdated: fuel.setUtensils,
    onRefreshFuel: handleRefreshWithStatus,
    onRefreshCatalog: fuel.refreshCatalog,
    onError: setErrorMsg,
  });

  const { loadPendingDraft } = builder;
  const handleFocus = useCallback(() => {
    void loadFuel();
    const pending = consumePendingFuelDraft();
    if (pending) {
      loadPendingDraft(pending);
      setTab("builder");
    } else if (
      routeTabParam === "overview" ||
      routeTabParam === "builder" ||
      routeTabParam === "micros" ||
      routeTabParam === "history"
    ) {
      setTab(routeTabParam);
    }
  }, [loadFuel, loadPendingDraft, routeTabParam]);

  return {
    tab,
    setTab,
    activeSheet,
    setActiveSheet,
    fuel,
    builder,
    quickTools,
    settingsTools,
    handleFocus,
  };
}
