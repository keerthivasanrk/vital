import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import FlowScreen from "@/app/flow";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type HydrationTodayV2, vitalClient } from "@/src/lib/api";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function makeHydrationV2(overrides?: Partial<HydrationTodayV2>): HydrationTodayV2 {
  return {
    date: "2026-12-25",
    target_ml: 2500,
    logged_ml: 500,
    effective_logged_ml: 575,
    remaining_ml: 1925,
    electrolytes_today: { sodium_mg: 490, potassium_mg: 156 },
    basis: "Personalized from body weight and activity.",
    measurement_disclaimer:
      "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing.",
    eah_caution_note:
      "Avoid drinking more than ~800 mL per hour during exercise; steady sipping prevents exercise-associated hyponatremia.",
    hourly_clearance_cap_ml: 800,
    presets: [
      { id: "default_glass_250", label: "Glass 250", volume_ml: 250, beverage_type: "water", is_default: true, is_custom: false },
      { id: "default_bottle_500", label: "Bottle 500", volume_ml: 500, beverage_type: "water", is_default: false, is_custom: false },
    ],
    timeline: [
      {
        id: "hyd-1",
        amount_ml: 500,
        effective_ml: 575,
        beverage_type: "ors_electrolyte",
        hydration_factor: 1.15,
        electrolytes: { sodium_mg: 490, potassium_mg: 156 },
        evidence_id: null,
        verification_label: "Self Reported",
        recorded_at: "2026-12-25T08:00:00Z",
      },
    ],
    ...overrides,
  };
}

function renderFlow() {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>
              <FlowScreen />
            </ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C1 FLOW v2 Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders BHI wave hero, electrolytes, EAH caution, logs beverage, creates bottle preset, undoes entry, and previews reminders", async () => {
    const initialData = makeHydrationV2();
    jest.spyOn(vitalClient, "getHydrationToday").mockResolvedValue(initialData);
    jest.spyOn(vitalClient, "getHydrationHistory").mockResolvedValue({
      days: 7,
      timezone: "Asia/Kolkata",
      history: [{ date: "2026-12-25", logged_ml: 500, effective_ml: 575, entries_count: 1 }],
    });
    const logSpy = jest.spyOn(vitalClient, "logHydration").mockResolvedValue({
      id: "hyd-2",
      amount_ml: 250,
      effective_ml: 288,
      beverage_type: "ors_electrolyte",
    });
    const savePresetSpy = jest.spyOn(vitalClient, "saveHydrationPreset").mockResolvedValue({
      preset: {
        id: "preset-custom-1",
        label: "Copper Flask",
        volume_ml: 950,
        beverage_type: "buttermilk",
        is_default: false,
        is_custom: true,
      },
      presets: [
        ...(initialData.presets ?? []),
        {
          id: "preset-custom-1",
          label: "Copper Flask",
          volume_ml: 950,
          beverage_type: "buttermilk",
          is_default: false,
          is_custom: true,
        },
      ],
    });
    const undoSpy = jest.spyOn(vitalClient, "deleteHydrationLog").mockResolvedValue(
      makeHydrationV2({ logged_ml: 0, effective_logged_ml: 0, remaining_ml: 2500, timeline: [] })
    );
    const remSpy = jest.spyOn(vitalClient, "getHydrationReminders").mockResolvedValue({
      date: "2026-12-25",
      timezone: "Asia/Kolkata",
      logged_ml: 500,
      effective_logged_ml: 575,
      target_ml: 2500,
      enabled: true,
      scheduled_times: ["14:00", "16:30"],
      next_reminder_time: "14:00",
      suppressed: true,
      suppressed_reasons: ["recent_log_cooldown"],
      post_workout_boost: false,
      post_workout_boost_note: null,
      daily_cap: 4,
      quiet_hours: { start: "22:30", end: "07:00" },
      cooldown_minutes: 90,
      remaining_ml: 1925,
    });

    const view = await renderFlow();
    await waitFor(() => expect(view.getByTestId("flow-wave-ring")).toBeTruthy());
    expect(view.getByText("0.57 L")).toBeTruthy();
    expect(view.getByText("490 mg")).toBeTruthy();
    expect(view.getByText("156 mg")).toBeTruthy();
    expect(view.getByTestId("flow-eah-banner")).toBeTruthy();
    expect(view.getByText(/800 mL per hour/)).toBeTruthy();
    expect(view.getByTestId("flow-trend-card")).toBeTruthy();

    await fireEvent.press(view.getByTestId("bev-pill-ors_electrolyte"));
    await fireEvent.press(view.getByTestId("flow-quick-ml-250"));
    await waitFor(() =>
      expect(logSpy).toHaveBeenCalledWith(250, undefined, { beverage_type: "ors_electrolyte" })
    );

    await fireEvent.press(view.getByTestId("flow-manage-bottles-btn"));
    await fireEvent.changeText(view.getByTestId("bottle-label-input"), "Copper Flask");
    await fireEvent.changeText(view.getByTestId("bottle-volume-input"), "950");
    await fireEvent.press(view.getByTestId("save-bottle-btn"));
    await waitFor(() => expect(savePresetSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(view.getByTestId("flow-preset-preset-custom-1")).toBeTruthy());

    await fireEvent.press(view.getByTestId("flow-undo-hyd-1"));
    await waitFor(() => expect(undoSpy).toHaveBeenCalledWith("hyd-1"));

    await fireEvent.press(view.getByTestId("flow-reminders-btn"));
    await waitFor(() => expect(remSpy).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(view.getByText("Paused briefly after your recent sip")).toBeTruthy()
    );
    expect(view.getByText("14:00")).toBeTruthy();
  });
});
