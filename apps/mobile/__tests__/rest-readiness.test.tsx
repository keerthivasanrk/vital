import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import RestScreen from "@/app/rest";
import { TodaySummaryCards } from "@/src/components/today/TodaySummaryCards";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type RecoveryOverviewResponse, vitalClient } from "@/src/lib/api";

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

function makeRecoveryOverview(overrides?: Partial<RecoveryOverviewResponse>): RecoveryOverviewResponse {
  return {
    date: "2026-12-25",
    timezone: "Asia/Kolkata",
    sleep_summary: {
      days: 7,
      count: 2,
      avg_duration_hours: 7.2,
      aasm_min_hours: 7.0,
      aasm_max_hours: 9.0,
      within_target_count: 1,
      bedtime_spread_minutes: 30,
      consistency_label: "consistent",
    },
    recent_sleep_logs: [
      {
        id: "sl-1",
        log_date: "2026-12-25",
        bedtime_utc: "2026-12-24T17:30:00Z",
        wake_time_utc: "2026-12-25T01:30:00Z",
        duration_hours: 8.0,
        within_aasm_target: true,
        quality_1_to_5: 4,
        source: "manual",
        created_at: "2026-12-25T02:00:00Z",
      },
      {
        id: "sl-2",
        log_date: "2026-12-24",
        bedtime_utc: "2026-12-23T18:00:00Z",
        wake_time_utc: "2026-12-24T00:30:00Z",
        duration_hours: 6.4,
        within_aasm_target: false,
        quality_1_to_5: 3,
        source: "manual",
        created_at: "2026-12-24T01:00:00Z",
      },
    ],
    today_readiness: {
      id: "rd-1",
      checkin_date: "2026-12-25",
      score: 38,
      band: "recover",
      weights: { sleep: 0.45, soreness: 0.25, stress: 0.2, resting_hr_delta: 0.1 },
      inputs: { sleep_hours: 5.5, soreness_1_to_5: 4, stress_1_to_5: 4, resting_hr_delta: 6 },
      recommendation: "Prioritize light mobility, hydration, and earlier rest today.",
      suggests_recovery_scale: true,
      source_ids: ["aasm-sleep-2015", "acsm-rt-2026"],
      created_at: "2026-12-25T02:30:00Z",
    },
    recent_recovery_sessions: [],
    recovery_grace_days_remaining: 2,
    is_planned_recovery_day: false,
    protocol_catalog: {
      box_breathing: {
        key: "box_breathing",
        title: "Box Breathing 4-4-4-4",
        category: "breathwork",
        duration_minutes: 5,
        steps: ["Inhale 4s", "Hold 4s", "Exhale 4s", "Hold 4s"],
      },
    },
    source_ids: ["aasm-sleep-2015", "acsm-rt-2026"],
    ...overrides,
  };
}

function renderRest() {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>
              <RestScreen />
            </ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C1 REST Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("displays transparent readiness weights, AASM sleep chart, check-in, guided protocol timer, and planned recovery day", async () => {
    const initial = makeRecoveryOverview();
    jest.spyOn(vitalClient, "getRecoveryOverview").mockResolvedValue(initial);
    const readinessSpy = jest.spyOn(vitalClient, "submitReadiness").mockResolvedValue({
      id: "rd-2",
      checkin_date: "2026-12-25",
      score: 84,
      band: "primed",
      weights: { sleep: 0.45, soreness: 0.25, stress: 0.3 },
      inputs: { sleep_hours: 8.0, soreness_1_to_5: 1, stress_1_to_5: 2 },
      recommendation: "Well-recovered for planned progressive training.",
      suggests_recovery_scale: false,
      source_ids: ["aasm-sleep-2015"],
      created_at: "2026-12-25T03:00:00Z",
    });
    const sleepSpy = jest.spyOn(vitalClient, "logSleep").mockResolvedValue({
      id: "sl-3",
      log_date: "2026-12-25",
      bedtime_utc: "2026-12-24T17:30:00Z",
      wake_time_utc: "2026-12-25T01:30:00Z",
      duration_hours: 7.5,
      within_aasm_target: true,
      quality_1_to_5: 4,
      source: "manual",
      created_at: "2026-12-25T03:05:00Z",
    });
    const protocolSpy = jest.spyOn(vitalClient, "logRecoverySession").mockResolvedValue({
      id: "rs-1",
      protocol_key: "box_breathing",
      protocol_title: "Box Breathing 4-4-4-4",
      category: "breathwork",
      duration_minutes: 5,
      note: null,
      completed_at: "2026-12-25T03:15:00Z",
      momentum_counted: true,
    });
    const plannedSpy = jest
      .spyOn(vitalClient, "activatePlannedRecoveryDay")
      .mockResolvedValue(makeRecoveryOverview({ is_planned_recovery_day: true }));

    const view = await renderRest();
    await waitFor(() => expect(view.getByTestId("rest-readiness-ring")).toBeTruthy());

    expect(view.getByTestId("rest-band-badge")).toBeTruthy();
    expect(view.getByText("Recover")).toBeTruthy();
    expect(view.getByTestId("rest-recover-notice")).toBeTruthy();
    expect(view.getByText("Suggests lighter training today")).toBeTruthy();
    expect(view.getByText("45%")).toBeTruthy();
    expect(view.getByText("25%")).toBeTruthy();
    expect(view.getByText("20%")).toBeTruthy();
    expect(view.getByText("10%")).toBeTruthy();
    expect(view.getByTestId("rest-sleep-chart")).toBeTruthy();
    expect(view.getByText("AASM Adult Window: 7.0–9.0 h")).toBeTruthy();
    expect(view.getByText("2 Recovery Passes remaining")).toBeTruthy();

    await fireEvent.press(view.getByTestId("rest-open-readiness-btn"));
    await fireEvent.press(view.getByTestId("readiness-soreness-1"));
    await fireEvent.press(view.getByTestId("readiness-stress-1"));
    await fireEvent.press(view.getByTestId("submit-readiness-btn"));
    await waitFor(() =>
      expect(readinessSpy).toHaveBeenCalledWith({
        sleep_hours: 8,
        soreness_1_to_5: 1,
        stress_1_to_5: 1,
      })
    );

    await fireEvent.press(view.getByTestId("rest-open-sleep-btn"));
    await fireEvent.press(view.getByTestId("sleep-quality-5"));
    await fireEvent.press(view.getByTestId("submit-sleep-btn"));
    await waitFor(() =>
      expect(sleepSpy).toHaveBeenCalledWith({
        duration_hours: 7.5,
        quality_1_to_5: 5,
        source: "manual",
      })
    );

    await fireEvent.press(view.getByTestId("rest-protocol-box_breathing"));
    await fireEvent.press(view.getByTestId("rest-complete-protocol-btn"));
    await waitFor(() =>
      expect(protocolSpy).toHaveBeenCalledWith({
        protocol_key: "box_breathing",
        duration_minutes: 5,
      })
    );

    await fireEvent.press(view.getByTestId("rest-planned-day-btn"));
    await waitFor(() => expect(plannedSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(view.getByText("Planned Recovery Day Active")).toBeTruthy());
  });

  it("renders TodaySummaryCards REST card and navigates to /rest", async () => {
    const overview = makeRecoveryOverview();
    const view = await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <ThemeProvider>
            <TodaySummaryCards
              nutrition={null}
              hydration={null}
              workout={null}
              recovery={overview}
              loggingWaterMl={null}
            />
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
    expect(view.getByTestId("summary-rest-card")).toBeTruthy();
    expect(view.getByText(/38/)).toBeTruthy();
    await fireEvent.press(view.getByText("Open Rest"));
    expect(mockPush).toHaveBeenCalledWith("/rest");
  });
});
