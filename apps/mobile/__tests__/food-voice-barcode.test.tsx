import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import FuelDashboardScreen from "@/app/fuel/index";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type NutritionSummary, vitalClient } from "@/src/lib/api";
import { clearOfflineCatalogCache } from "@/src/lib/offlineFoodCache";
import { makePlanAuraResponse } from "@/__tests__/fixtures/fuelStageC2Fixtures";
import { SAMPLE_CATALOG } from "@/__tests__/fixtures/offlineCatalogFixture";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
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

function makeSummary(): NutritionSummary {
  return {
    date: "2026-12-25",
    meal_count: 1,
    consumed: { calories: 520, protein_g: 28, carbs_g: 62, fat_g: 16, fibre_g: 8 },
    targets: { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 65, fibre_g: 30 },
    remaining: { calories: 1480, protein_g: 92, carbs_g: 158, fat_g: 49 },
    calorie_range: { min: 1850, max: 2150, unit: "kcal/day" },
    no_numbers_mode: false,
    meal_breakdown: { breakfast: [], lunch: [], snack: [], dinner: [] },
    meals: [],
  };
}

function stubFuelDashboard() {
  jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue(makeSummary());
  jest.spyOn(vitalClient, "getNutritionHistory").mockResolvedValue({ days: 7, history: [] });
  jest.spyOn(vitalClient, "getMealRecommendations").mockResolvedValue({
    remaining_protein_g: 92,
    remaining_calories: 1480,
    suggestions: [],
  });
  jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(makePlanAuraResponse(false));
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

describe("Stage C2 Part 2: Voice/NL, Barcode/OCR, Next Meal, and Targets flows", () => {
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

  it("parses voice/NL meal, edits parsed grams, and confirms voice meal log", async () => {
    stubFuelDashboard();
    const parseSpy = jest.spyOn(vitalClient, "parseVoiceMeal").mockResolvedValue({
      raw_text: "2 katori dal",
      language: "en-IN",
      parsed_items: [{
        food_id: "food-dal", canonical_name: "Dal Tadka", raw_segment: "2 katori dal",
        grams: 200, quantity_g: 200, confidence_low_g: 170, confidence_high_g: 230,
        unit: "small_katori", quantity: 2, unit_basis: "utensil:small_katori",
        match_confidence: 0.94, added_oil_g: 0, calories: 236, protein_g: 12.4,
        carbs_g: 32.8, fat_g: 6, fibre_g: 8.2,
        macros: { protein_g: 12.4, carbs_g: 32.8, fat_g: 6, fibre_g: 8.2 },
      }],
      unmatched_segments: [],
      needs_confirmation: true,
      attribution: "FAO/INFOODS Density Database Version 2.0",
      source_attributions: [],
      totals: { calories: 236, protein_g: 12.4, carbs_g: 32.8, fat_g: 6, fibre_g: 8.2 },
    });
    const logSpy = jest.spyOn(vitalClient, "logMeal").mockResolvedValue({ id: "m-voice" });

    const view = await renderFuel();
    await waitFor(() => expect(view.getByTestId("fuel-quick-action-voice")).toBeTruthy());

    await fireEvent.press(view.getByTestId("fuel-quick-action-voice"));
    await fireEvent.changeText(view.getByTestId("voice-parse-input"), "2 katori dal");
    await fireEvent.press(view.getByTestId("voice-parse-submit-btn"));
    await waitFor(() => expect(parseSpy).toHaveBeenCalledWith("2 katori dal"));

    expect(view.getByText("Dal Tadka")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Increase Dal Tadka by 25 grams"));
    await fireEvent.press(view.getByTestId("voice-parse-confirm-btn"));

    await waitFor(() => expect(logSpy).toHaveBeenCalledTimes(1));
    expect(logSpy.mock.calls[0][0].input_method).toBe("voice");
    expect(logSpy.mock.calls[0][0].items[0].quantity_g).toBe(225);
  });

  it("looks up Open Food Facts barcode with ODbL attribution and prefills custom food from Label OCR", async () => {
    stubFuelDashboard();
    const barcodeSpy = jest.spyOn(vitalClient, "lookupBarcode").mockResolvedValue({
      ...SAMPLE_CATALOG.foods[0],
      id: "off-bar-1",
      canonical_name: "Roasted Chickpea Snack",
      aliases: [],
      servings: { serving: 30 },
      source_code: "OPEN_FOOD_FACTS",
      source_attribution:
        "Contains data from Open Food Facts, available under the Open Database License (ODbL).",
      source: {
        code: "OPEN_FOOD_FACTS", name: "Open Food Facts", license_type: "ODBL_DBCL",
        commercial_allowed: true,
        attribution:
          "Contains data from Open Food Facts, available under the Open Database License (ODbL).",
      },
      nutrients_per_100g: {},
      nutrients_24: [],
    });
    const ocrSpy = jest.spyOn(vitalClient, "parseLabelOcr").mockResolvedValue({
      serving_size_g: 50,
      basis: "per_100g",
      calories: 410,
      protein_g: 18,
      carbs_g: 54,
      sugar_g: 4,
      saturated_fat_g: 2,
      fat_g: 11,
      fibre_g: 9,
      sodium_mg: 220,
      iron_mg: 4.5,
      calcium_mg: 80,
      per_100g: {
        calories_per_100g: 410,
        protein_g_per_100g: 18,
        carbs_g_per_100g: 54,
        fat_g_per_100g: 11,
        fibre_g_per_100g: 9,
      },
      extracted_fields_count: 5,
      needs_confirmation: true,
      confidence_flags: {
        has_basis: true,
        has_serving_size: true,
        calories_kcal_consistency: true,
        overall_confidence: "high",
        warnings: [],
      },
    });

    const view = await renderFuel();
    await waitFor(() => expect(view.getByTestId("fuel-quick-action-barcode")).toBeTruthy());

    await fireEvent.press(view.getByTestId("fuel-quick-action-barcode"));
    await fireEvent.changeText(view.getByTestId("barcode-input"), "8901234567890");
    await fireEvent.press(view.getByTestId("barcode-lookup-btn"));
    await waitFor(() => expect(barcodeSpy).toHaveBeenCalledWith("8901234567890"));
    expect(view.getByText("Roasted Chickpea Snack")).toBeTruthy();
    expect(view.getByText(/Open Database License \(ODbL\)/)).toBeTruthy();

    await fireEvent.press(view.getByText("Label OCR"));
    await fireEvent.changeText(
      view.getByTestId("ocr-raw-input"),
      "Per 100g: Energy 410 kcal, Protein 18g, Carbs 54g, Fat 11g"
    );
    await fireEvent.press(view.getByTestId("ocr-parse-btn"));
    await waitFor(() => expect(ocrSpy).toHaveBeenCalledTimes(1));

    await fireEvent.press(view.getByTestId("ocr-prefill-custom-btn"));
    await waitFor(() => expect(view.getByTestId("custom-food-kcal-input")).toBeTruthy());
    expect(view.getByTestId("custom-food-kcal-input").props.value).toBe("410");
    expect(view.getByTestId("custom-food-protein-input").props.value).toBe("18");
  });

  it("loads Next-Meal 3 options and handles Recommended vs Custom target reset", async () => {
    stubFuelDashboard();
    const nextMealSpy = jest.spyOn(vitalClient, "getNextMeal").mockResolvedValue({
      headline: "Best-fit options for today",
      slot: "lunch",
      no_numbers_mode: false,
      conservative_mode: false,
      remaining: { calories: 1480, protein_g: 92, carbs_g: 158, fat_g: 49 },
      options: [
        { option_id: "o1", kind: "food", food_id: "food-dal", recipe_id: null, title: "Dal Tadka", slot: "lunch", serving_label: "1 bowl", calories: 210, protein_g: 11, carbs_g: 28, fat_g: 5, fibre_g: 6, why_this_fits: "Steady protein.", prep_minutes: 15, dietary_tags: [] },
        { option_id: "o2", kind: "food", food_id: "food-curd", recipe_id: null, title: "Curd (Dahi)", slot: "lunch", serving_label: "1 katori", calories: 75, protein_g: 4, carbs_g: 6, fat_g: 4, fibre_g: 0, why_this_fits: "Probiotic side.", prep_minutes: 2, dietary_tags: [] },
        { option_id: "o3", kind: "food", food_id: "food-roti", recipe_id: null, title: "Whole Wheat Roti", slot: "lunch", serving_label: "2 rotis", calories: 212, protein_g: 7, carbs_g: 41, fat_g: 2, fibre_g: 6, why_this_fits: "Whole grain staple.", prep_minutes: 10, dietary_tags: [] },
      ],
    });
    const resetSpy = jest.spyOn(vitalClient, "resetTargets").mockResolvedValue({
      formula_version: "vital-health-v2.0.0",
      hydration_ml: 2500,
      daily_steps_target: 8000,
      is_custom_override: false,
      target_mode: "recommended",
      adjustment_reason: "reset_to_recommended",
    });

    const view = await renderFuel();
    await waitFor(() => expect(view.getByTestId("fuel-quick-action-next_meal")).toBeTruthy());

    await fireEvent.press(view.getByTestId("fuel-quick-action-next_meal"));
    await waitFor(() => expect(nextMealSpy).toHaveBeenCalledTimes(1));
    expect(view.getByText("Best-fit options for today")).toBeTruthy();
    expect(view.getAllByText("Add to Meal Builder")).toHaveLength(3);
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByLabelText("Customize nutrition targets"));
    expect(view.getByTestId("target-mode-badge")).toBeTruthy();
    expect(view.getAllByText("Recommended").length).toBeGreaterThanOrEqual(1);
    await fireEvent.press(view.getByTestId("reset-targets-btn"));
    await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
  });
});
