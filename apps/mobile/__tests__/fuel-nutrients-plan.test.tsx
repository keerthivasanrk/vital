import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import FuelNutrientsScreen from "@/app/fuel/nutrients";
import FuelPlanScreen from "@/app/fuel/plan";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  EMPTY_SUPP_FASTING,
  makeNutrientSummary,
  makePlanAuraResponse,
  SAMPLE_CLEAN_PLATE,
  SAMPLE_MEAL_PLAN,
} from "@/__tests__/fixtures/fuelStageC2Fixtures";
import { SAMPLE_CATALOG } from "@/__tests__/fixtures/offlineCatalogFixture";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(node: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider>{node}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("Stage C2 Part 2: 24-Nutrient Breakdown & Weekly Plan / Challenges", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders 24 nutrients with coverage, not-available badge, contributors, TUL warning, disclaimer, and category filters", async () => {
    jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue(makeNutrientSummary(false));
    jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(makePlanAuraResponse(false));

    const view = await render(wrap(<FuelNutrientsScreen />));
    await waitFor(() => expect(view.getByTestId("nutrients-coverage-badge")).toBeTruthy());

    expect(view.getByText(/75%/)).toBeTruthy();
    expect(view.getByText(/6 unmeasured nutrients/)).toBeTruthy();
    expect(view.getByTestId("nutrients-tul-banner")).toBeTruthy();
    expect(view.getByText(/do not diagnose nutrient deficiencies/)).toBeTruthy();

    expect(view.getByTestId("nutrient-na-badge-omega3_g")).toBeTruthy();
    expect(view.getByText("Not available in logged foods")).toBeTruthy();
    expect(view.queryByText(/0 g \/ 1\.6 g/)).toBeNull();

    expect(view.getByText("Spinach Dal")).toBeTruthy();
    expect(view.getByText(/48 \/ 19 mg \(252\.6%\)/)).toBeTruthy();
    expect(view.getByTestId("nutrient-tul-iron_mg")).toBeTruthy();
    expect(view.getAllByText(/ICMR-NIN 2024 \/ USDA/).length).toBeGreaterThanOrEqual(1);

    await fireEvent.press(view.getByTestId("nutrient-cat-vitamins"));
    expect(view.getByTestId("nutrient-row-vitamin_c_mg")).toBeTruthy();
    expect(view.queryByTestId("nutrient-row-iron_mg")).toBeNull();

    await fireEvent.press(view.getByTestId("nutrient-cat-lipids"));
    expect(view.getByTestId("nutrient-row-omega3_g")).toBeTruthy();
    expect(view.queryByTestId("nutrient-row-vitamin_c_mg")).toBeNull();
  });

  it("hides exact intake figures on nutrients screen when No-Numbers Mode is active", async () => {
    jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue(makeNutrientSummary(true));
    jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(makePlanAuraResponse(true));

    const view = await render(wrap(<FuelNutrientsScreen />));
    await waitFor(() => expect(view.getByText("No-Numbers")).toBeTruthy());
    expect(view.queryByText(/48 \/ 19 mg/)).toBeNull();
    expect(view.getByText("Not available in logged foods")).toBeTruthy();
    expect(view.getByText("Spinach Dal")).toBeTruthy();
  });

  it("renders weekly plan, day switcher, shopping list, swap, Clean Plate 30, and Supplement/Fasting/Alcohol logs", async () => {
    jest.spyOn(vitalClient, "getMealPlan").mockResolvedValue(SAMPLE_MEAL_PLAN);
    jest.spyOn(vitalClient, "getCleanPlate").mockResolvedValue(SAMPLE_CLEAN_PLATE);
    jest.spyOn(vitalClient, "getSupplementFasting").mockResolvedValue(EMPTY_SUPP_FASTING);
    jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(makePlanAuraResponse(false));
    const genSpy = jest.spyOn(vitalClient, "generateMealPlan").mockResolvedValue(SAMPLE_MEAL_PLAN);
    const searchSpy = jest.spyOn(vitalClient, "searchFoods").mockResolvedValue({
      items: [...SAMPLE_CATALOG.foods],
    });
    const swapSpy = jest.spyOn(vitalClient, "swapMealPlanItem").mockResolvedValue({
      ...SAMPLE_MEAL_PLAN,
      items: SAMPLE_MEAL_PLAN.items.map((it) =>
        it.id === "mpi-1" ? { ...it, title: "Curd (Dahi)", swapped_from: "Poha with Peanuts" } : it
      ),
    });
    const cpSpy = jest.spyOn(vitalClient, "logCleanPlate").mockResolvedValue({
      ...SAMPLE_CLEAN_PLATE,
      completed_days: 10,
      progress_pct: 33.3,
      logged_today: true,
    });
    const sfSpy = jest
      .spyOn(vitalClient, "logSupplementFasting")
      .mockResolvedValueOnce({
        id: "sf-1", entry_kind: "supplement", name: "Iron", dose_value: 60, dose_unit: "mg",
        nutrients_json: { iron_mg: 60 },
        tul_warning: "Daily Iron total (60 mg) exceeds the adult Tolerable Upper Limit (45 mg).",
        logged_at: "2026-12-25T09:00:00Z",
      })
      .mockResolvedValueOnce({
        id: "sf-2", entry_kind: "fasting", name: "Navratri", dose_value: null, dose_unit: null,
        nutrients_json: {}, tul_warning: null, logged_at: "2026-12-25T09:05:00Z",
        is_fasting_day: true, fasting_note: "Fasting day logged (Navratri).",
      })
      .mockResolvedValueOnce({
        id: "sf-3", entry_kind: "alcohol", name: "Lager Beer", dose_value: 1.3,
        dose_unit: "standard_drinks",
        nutrients_json: { standard_drinks: 1.3, ethanol_g: 13.0, energy_kcal: 91.0 },
        tul_warning: null, logged_at: "2026-12-25T09:10:00Z",
        standard_drinks: 1.3, ethanol_g: 13.0, ethanol_kcal: 91.0,
        hydration_note: "Pair each drink with ~250 mL water to support hydration balance.",
      });

    const view = await render(wrap(<FuelPlanScreen />));
    await waitFor(() => expect(view.getByText("Best-fit plan for today")).toBeTruthy());

    expect(view.getByText("Vegetarian")).toBeTruthy();
    expect(view.getByText("Swapped from Rajma Chawal")).toBeTruthy();
    expect(view.getByTestId("shopping-bucket-Grains & Dals")).toBeTruthy();
    expect(view.getByTestId("shopping-bucket-Dairy & Protein")).toBeTruthy();
    expect(view.getByTestId("shopping-bucket-Produce")).toBeTruthy();
    expect(view.getByTestId("shopping-bucket-Pantry & Fats")).toBeTruthy();
    expect(view.getByText("Toor Dal")).toBeTruthy();

    await fireEvent.press(view.getByTestId("plan-day-2"));
    expect(view.getByText("Idli Sambar")).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-generate-plan-btn"));
    await fireEvent.press(view.getByTestId("confirm-generate-plan-btn"));
    await waitFor(() => expect(genSpy).toHaveBeenCalledTimes(1));

    await fireEvent.press(view.getByTestId("plan-swap-btn-mpi-1"));
    await waitFor(() => expect(searchSpy).toHaveBeenCalled());
    await fireEvent.press(view.getByTestId("swap-select-food-curd"));
    await waitFor(() =>
      expect(swapSpy).toHaveBeenCalledWith({ item_id: "mpi-1", replacement_food_id: "food-curd" })
    );
    expect(view.getByText("Swapped from Poha with Peanuts")).toBeTruthy();

    await fireEvent.press(view.getByTestId("clean-plate-checkin-btn"));
    await waitFor(() => expect(cpSpy).toHaveBeenCalledWith({ completed: true }));
    expect(view.getByText("10 of 30 nourished days")).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-supp-fasting-btn"));
    await fireEvent.press(view.getByTestId("supp-fasting-submit-btn"));
    await waitFor(() => expect(sfSpy).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("supp-tul-warning-banner")).toBeTruthy();

    await fireEvent.press(view.getByText("Fasting"));
    await fireEvent.press(view.getByTestId("fasting-mode-Navratri"));
    await fireEvent.press(view.getByTestId("supp-fasting-submit-btn"));
    await waitFor(() => expect(sfSpy).toHaveBeenCalledTimes(2));
    expect(view.getByText("Navratri Fast")).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-supp-fasting-btn"));
    await fireEvent.press(view.getByText("Alcohol"));
    await fireEvent.changeText(view.getByTestId("alcohol-name-input"), "Lager Beer");
    await fireEvent.press(view.getByTestId("supp-fasting-submit-btn"));
    await waitFor(() => expect(sfSpy).toHaveBeenCalledTimes(3));
    expect(view.getByText(/91 kcal/)).toBeTruthy();
    expect(view.getByText(/~250 mL water/)).toBeTruthy();
  });
});
