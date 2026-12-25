import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import CameraVerifyScreen from "@/app/camera-verify";
import FuelMealDetailScreen from "@/app/fuel/meal/[id]";
import { consumePendingFuelDraft } from "@/src/components/fuel/fuelDraftBridge";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type MealDetailResponse, vitalClient } from "@/src/lib/api";

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockRouteParams: { id?: string; activityType?: string } = {
  id: "meal-42",
  activityType: "eating_lunch",
};

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: mockReplace }),
  useLocalSearchParams: () => mockRouteParams,
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({ me: { id: "u-1", display_name: "Asha", no_numbers_mode: false } }),
}));

jest.mock("expo-camera", () => {
  const ReactRef = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  const CameraView = ReactRef.forwardRef((_props: Record<string, unknown>, ref: React.Ref<unknown>) => {
    ReactRef.useImperativeHandle(ref, () => ({
      takePictureAsync: jest.fn(async () => ({ base64: "bW9jaw==" })),
    }));
    return ReactRef.createElement(View, { testID: "mock-camera-view" });
  });
  CameraView.displayName = "CameraView";
  return {
    CameraView,
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

const SAMPLE_MEAL_DETAIL: MealDetailResponse = {
  id: "meal-42",
  meal_type: "lunch",
  input_method: "text",
  evidence_id: null,
  cooking_richness: "standard",
  shared_servings: 2,
  consumed_fraction: 0.5,
  is_fasting_day: false,
  entry_metadata: {},
  total_calories: 320,
  total_protein_g: 16,
  total_carbs_g: 42,
  total_fat_g: 9,
  total_fibre_g: 6,
  micronutrients: {},
  logged_at: "2026-12-25T07:30:00Z",
  items: [{
    id: "mi-1",
    food_id: "food-dal",
    display_name: "Dal Tadka",
    quantity_g: 50,
    unit: "small_katori",
    serving_count: 1,
    added_oil_g: 2.5,
    method_tag: null,
    bowl_mode: null,
    confidence_low_g: null,
    confidence_high_g: null,
    calories: 150,
    protein_g: 8,
    carbs_g: 18,
    fat_g: 5,
    fibre_g: 3,
  }],
};

function wrap(node: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider>{node}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("Meal Detail Editor and Photo Assist Camera Verify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    consumePendingFuelDraft();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads meal detail, updates servings/richness/oil, saves as recipe, reports error, and deletes", async () => {
    mockRouteParams = { id: "meal-42" };
    jest.spyOn(vitalClient, "getMealDetail").mockResolvedValue(SAMPLE_MEAL_DETAIL);
    jest.spyOn(vitalClient, "getNutritionSummary").mockRejectedValue(new Error("skip"));
    jest.spyOn(vitalClient, "getAuraPlan").mockRejectedValue(new Error("skip"));
    const updateSpy = jest.spyOn(vitalClient, "updateMeal").mockResolvedValue(SAMPLE_MEAL_DETAIL);
    const recipeSpy = jest.spyOn(vitalClient, "saveMealAsRecipe").mockResolvedValue({
      id: "rec-1", name: "Lunch Recipe", servings: 2, nutrition_summary: {},
    });
    const reportSpy = jest.spyOn(vitalClient, "reportFoodError").mockResolvedValue({
      id: "rep-1", food_id: "food-dal", canonical_name: "Dal Tadka",
      reporter_user_id: "u-1", issue_type: "macro_mismatch", description: "Check protein",
      suggested_correction: {}, status: "open", created_at: "2026-12-25T08:00:00Z",
    });
    const deleteSpy = jest.spyOn(vitalClient, "deleteMeal").mockResolvedValue({ deleted: true, id: "meal-42" });

    const view = await render(wrap(<FuelMealDetailScreen />));
    await waitFor(() => expect(view.getByText("Dal Tadka")).toBeTruthy());

    await fireEvent.press(view.getByLabelText("Set cooking richness Home Light"));
    await fireEvent.press(view.getByLabelText("Increase added oil for Dal Tadka"));
    await fireEvent.press(view.getByTestId("update-meal-btn"));

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy.mock.calls[0][1].cooking_richness).toBe("home_light");
    expect(updateSpy.mock.calls[0][1].items?.[0].quantity_g).toBe(200);
    expect(updateSpy.mock.calls[0][1].items?.[0].added_oil_g).toBe(12.5);

    await fireEvent.press(view.getByTestId("save-as-recipe-btn"));
    await fireEvent.press(view.getByTestId("save-recipe-submit-btn"));
    await waitFor(() => expect(recipeSpy).toHaveBeenCalledTimes(1));

    await fireEvent.press(view.getByTestId("report-ingredient-0"));
    await fireEvent.changeText(view.getByTestId("food-error-description-input"), "Check protein");
    await fireEvent.press(view.getByTestId("food-error-submit-btn"));
    await waitFor(() => expect(reportSpy).toHaveBeenCalledTimes(1));

    await fireEvent.press(view.getByTestId("delete-meal-btn"));
    await fireEvent.press(view.getByTestId("confirm-delete-meal-btn"));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("meal-42"));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("exposes Photo Assist badge, transient toggle, confidence bounds, and Open in Meal Builder", async () => {
    mockRouteParams = { activityType: "eating_lunch" };
    jest.spyOn(vitalClient, "startCaptureSession").mockResolvedValue({
      session_id: "sess-1", nonce: "n-1", activity_type: "eating_lunch",
    });
    jest.spyOn(vitalClient, "submitLiveEvidence").mockResolvedValue({
      evidence_id: "ev-1", status: "evidence_accepted", ai_confidence: 0.91, reason: "",
    });
    jest.spyOn(vitalClient, "awardActivity").mockResolvedValue({});
    const recognizeSpy = jest.spyOn(vitalClient, "recognizeFood").mockResolvedValue({
      evidence_id: null,
      status: "ok",
      mode_badge: "Photo Assist (Manual Confirm)",
      photo_retained: false,
      transient_disposed: true,
      candidates: [{
        food_id: "food-dal",
        canonical_name: "Dal Tadka",
        estimated_quantity_g: 175,
        confidence_low_g: 140,
        confidence_high_g: 210,
        calories: 206,
        protein_g: 11,
        carbs_g: 28,
        fat_g: 5,
        detected_label: "dal",
      }],
    });

    const view = await render(wrap(<CameraVerifyScreen />));
    expect(view.getByTestId("photo-assist-badge")).toBeTruthy();
    expect(view.getByText(/Transient photo — deleted automatically/)).toBeTruthy();

    await fireEvent.press(view.getByText("Capture Live Photo"));
    await waitFor(() => expect(recognizeSpy).toHaveBeenCalledWith(expect.objectContaining({ save_evidence: false })));
    expect(view.getByText(/~140–210 g/)).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-in-meal-builder-btn"));
    expect(mockReplace).toHaveBeenCalledWith("/fuel");
    const handoff = consumePendingFuelDraft();
    expect(handoff?.items[0].display_name).toBe("Dal Tadka");
    expect(handoff?.evidence_id).toBeNull();
  });
});
