import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import FuelDashboardScreen from "@/app/fuel/index";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type AuraPlanResponse, type NutritionSummary, vitalClient } from "@/src/lib/api";
import { clearOfflineCatalogCache } from "@/src/lib/offlineFoodCache";
import { SAMPLE_CATALOG } from "@/__tests__/fixtures/offlineCatalogFixture";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => cb(), [cb]);
  },
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function makeSummary(noNumbers = false): NutritionSummary {
  return {
    date: "2026-12-25",
    meal_count: 1,
    consumed: { calories: 520, protein_g: 28, carbs_g: 62, fat_g: 16, fibre_g: 8 },
    targets: { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 65, fibre_g: 30 },
    remaining: { calories: 1480, protein_g: 92, carbs_g: 158, fat_g: 49 },
    calorie_range: noNumbers ? null : { min: 1850, max: 2150, unit: "kcal/day" },
    no_numbers_mode: noNumbers,
    meal_breakdown: {
      breakfast: [],
      lunch: [{ id: "meal-1", total_calories: 520, total_protein_g: 28, input_method: "text", logged_at: "2026-12-25T07:30:00Z" }],
      snack: [],
      dinner: [],
    },
    meals: [{ id: "meal-1", meal_type: "lunch", total_calories: 520, total_protein_g: 28 }],
  };
}

function makeAuraPlan(noNumbers = false): AuraPlanResponse {
  return {
    formula_version: "vital-health-v2.0.0",
    engine_version: "vital-health-v2.0.0",
    is_custom_override: false,
    target_mode: "recommended",
    active_target: null,
    calorie_range: noNumbers ? null : { min: 1850, max: 2150, unit: "kcal/day" },
    metrics: null,
    bmr_uncertainty_note: null,
    conservative_mode: false,
    conservative_reasons: [],
    conservative_notices: [],
    needs_clinical_review: false,
    no_numbers_mode: noNumbers,
    hide_weight_trends: false,
    is_qualitative_baseline: noNumbers,
    explanations: {},
    references: [],
    non_diagnostic_notice: "Wellness only.",
    screening: {
      user_id: "u-1", parq_responses: {}, parq_flagged: false, conditions: [],
      medications: [], pregnancy_or_breastfeeding: false, injuries: [],
      ed_safeguard_flag: false, conservative_mode: false, conservative_reasons: [],
      needs_clinical_review: false, block_deficit: false, max_deficit_kcal: 500,
      max_protein_per_kg: null, suggest_no_numbers: false, no_numbers_mode: noNumbers,
      notices: [], source_ids: [], updated_at: null,
    },
  };
}

function stubFuelApis(noNumbers = false) {
  jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue(makeSummary(noNumbers));
  jest.spyOn(vitalClient, "getNutritionHistory").mockResolvedValue({
    days: 7,
    history: [{ date: "2026-12-24", calories: 1920, protein_g: 105 }],
  });
  jest.spyOn(vitalClient, "getMealRecommendations").mockResolvedValue({
    remaining_protein_g: 92,
    remaining_calories: 1480,
    suggestions: [{ title: "Dal Tadka + Roti", protein_g: 22, calories: 410, prep_minutes: 15 }],
  });
  jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(makeAuraPlan(noNumbers));
  jest.spyOn(vitalClient, "getUtensils").mockResolvedValue({
    presets: [],
    volumes_ml: { small_katori: 120, medium_bowl: 220, large_bowl: 350, cup: 240 },
  });
  jest.spyOn(vitalClient, "getOfflineCatalog").mockResolvedValue(SAMPLE_CATALOG);
}

function renderFuel() {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider>
        <FuelDashboardScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("Stage C2 Part 1 FUEL Home & Quick Tools", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await clearOfflineCatalogCache();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("navigates to nutrients, plan, and meal detail, and filters offline Meal Builder locally", async () => {
    stubFuelApis(false);
    const logSpy = jest.spyOn(vitalClient, "logMeal").mockResolvedValue({ id: "m-new" });
    const view = await renderFuel();

    await waitFor(() =>
      expect(view.getAllByText(/Best-fit plan for today/).length).toBeGreaterThanOrEqual(1)
    );
    expect(view.getByText("Recommended")).toBeTruthy();

    await fireEvent.press(view.getByTestId("fuel-quick-action-nutrients"));
    expect(mockPush).toHaveBeenCalledWith("/fuel/nutrients");
    await fireEvent.press(view.getByTestId("fuel-quick-action-plan"));
    expect(mockPush).toHaveBeenCalledWith("/fuel/plan");
    await fireEvent.press(view.getByTestId("meal-card-meal-1"));
    expect(mockPush).toHaveBeenCalledWith("/fuel/meal/meal-1");

    await fireEvent.press(view.getByLabelText("Meal Builder tab"));
    await fireEvent.changeText(view.getByTestId("fuel-search-input"), "thayir");
    expect(view.getByText("Curd (Dahi)")).toBeTruthy();
    await fireEvent.press(view.getAllByText("+ Add")[0]);
    await fireEvent.press(view.getByLabelText("Use Small Katori for Curd (Dahi)"));
    await fireEvent.press(view.getByLabelText("Increase added oil for Curd (Dahi)"));
    await fireEvent.press(view.getByTestId("save-meal-builder-btn"));

    await waitFor(() => expect(logSpy).toHaveBeenCalledTimes(1));
    const payload = logSpy.mock.calls[0][0];
    expect(payload.items[0].unit).toBe("small_katori");
    expect(payload.items[0].added_oil_g).toBe(2.5);
  });

  it("hides exact calorie and weight figures in No-Numbers Mode and resets targets cleanly", async () => {
    stubFuelApis(true);
    const resetSpy = jest.spyOn(vitalClient, "resetTargets").mockResolvedValue({
      formula_version: "vital-health-v2.0.0",
      hydration_ml: 2400,
      daily_steps_target: 8000,
      is_custom_override: false,
      target_mode: "recommended",
      adjustment_reason: "reset_to_recommended",
    });

    const view = await renderFuel();
    await waitFor(() => expect(view.getByText("No-Numbers")).toBeTruthy());
    expect(view.queryByText(/kcal/)).toBeNull();
    expect(view.queryByText(/92 g protein remaining/)).toBeNull();

    await fireEvent.press(view.getByLabelText("Customize nutrition targets"));
    expect(view.getByText("No-Numbers Mode")).toBeTruthy();
    await fireEvent.press(view.getByTestId("reset-targets-btn"));
    await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
  });

  it("supports Voice parse, Barcode ODbL attribution, Next Meal 3 options, and Copy Yesterday", async () => {
    stubFuelApis(false);
    jest.spyOn(vitalClient, "parseVoiceMeal").mockResolvedValue({
      raw_text: "2 katori dal",
      language: "en-IN",
      parsed_items: [{
        food_id: "food-dal", canonical_name: "Dal Tadka", raw_segment: "2 katori dal",
        grams: 196.8, quantity_g: 196.8, confidence_low_g: 167, confidence_high_g: 226,
        unit: "small_katori", quantity: 2, unit_basis: "utensil:small_katori", match_confidence: 0.94,
        added_oil_g: 0, calories: 232, protein_g: 12.2, carbs_g: 32, fat_g: 5.9, fibre_g: 8,
        macros: { protein_g: 12.2, carbs_g: 32, fat_g: 5.9, fibre_g: 8 },
      }],
      unmatched_segments: [],
      needs_confirmation: true,
      attribution: "FAO/INFOODS Density Database Version 2.0",
      source_attributions: [],
      totals: { calories: 232, protein_g: 12.2, carbs_g: 32, fat_g: 5.9, fibre_g: 8 },
    });
    jest.spyOn(vitalClient, "lookupBarcode").mockResolvedValue({
      ...SAMPLE_CATALOG.foods[0],
      id: "off-1",
      canonical_name: "Oat Biscuit Pack",
      aliases: [],
      servings: { serving: 30 },
      source_code: "OPEN_FOOD_FACTS",
      source_attribution: "Contains data from Open Food Facts, available under the Open Database License (ODbL).",
      source: {
        code: "OPEN_FOOD_FACTS", name: "Open Food Facts", license_type: "ODBL_DBCL",
        commercial_allowed: true,
        attribution: "Contains data from Open Food Facts, available under the Open Database License (ODbL).",
      },
      nutrients_per_100g: {},
      nutrients_24: [],
    });
    jest.spyOn(vitalClient, "getNextMeal").mockResolvedValue({
      headline: "Best-fit options for today",
      slot: "lunch",
      no_numbers_mode: false,
      conservative_mode: false,
      remaining: { calories: 1480, protein_g: 92, carbs_g: 158, fat_g: 49 },
      options: [
        { option_id: "opt-1", kind: "food", food_id: "food-dal", recipe_id: null, title: "Dal Tadka", slot: "lunch", serving_label: "1 bowl", calories: 210, protein_g: 11, carbs_g: 28, fat_g: 5, fibre_g: 6, why_this_fits: "Steady protein.", prep_minutes: 15, dietary_tags: [] },
        { option_id: "opt-2", kind: "food", food_id: "food-curd", recipe_id: null, title: "Curd (Dahi)", slot: "lunch", serving_label: "1 katori", calories: 75, protein_g: 4, carbs_g: 6, fat_g: 4, fibre_g: 0, why_this_fits: "Cooling side.", prep_minutes: 2, dietary_tags: [] },
        { option_id: "opt-3", kind: "food", food_id: "food-roti", recipe_id: null, title: "Whole Wheat Roti", slot: "lunch", serving_label: "2 rotis", calories: 212, protein_g: 7, carbs_g: 41, fat_g: 2, fibre_g: 6, why_this_fits: "Balanced carbs.", prep_minutes: 10, dietary_tags: [] },
      ],
    });
    const copySpy = jest.spyOn(vitalClient, "copyYesterdayMeals").mockResolvedValue({
      source_date: "2026-12-24", target_date: "2026-12-25", copied_count: 2, meals: [],
    });

    const view = await renderFuel();
    await waitFor(() => expect(view.getByTestId("fuel-quick-action-voice")).toBeTruthy());

    await fireEvent.press(view.getByTestId("fuel-quick-action-voice"));
    await fireEvent.changeText(view.getByTestId("voice-parse-input"), "2 katori dal");
    await fireEvent.press(view.getByTestId("voice-parse-submit-btn"));
    await waitFor(() => expect(view.getByText("Dal Tadka")).toBeTruthy());
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("fuel-quick-action-barcode"));
    await fireEvent.changeText(view.getByTestId("barcode-input"), "8901234567890");
    await fireEvent.press(view.getByTestId("barcode-lookup-btn"));
    await waitFor(() => expect(view.getByText(/Open Database License \(ODbL\)/)).toBeTruthy());
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("fuel-quick-action-next_meal"));
    await waitFor(() => expect(view.getByText("Best-fit options for today")).toBeTruthy());
    await waitFor(() => expect(view.getAllByText("Add to Meal Builder").length).toBeGreaterThanOrEqual(1));
    await fireEvent.press(view.getAllByText("Add to Meal Builder")[0]);

    await fireEvent.press(view.getByTestId("fuel-quick-action-copy_yesterday"));
    await waitFor(() => expect(copySpy).toHaveBeenCalledTimes(1));
  });
});
