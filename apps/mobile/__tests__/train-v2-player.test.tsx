import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import ExerciseDetailScreen from "@/app/train/exercise/[id]";
import TrainScreen from "@/app/train/index";
import ExerciseLibraryScreen from "@/app/train/library";
import WorkoutPlayerScreen from "@/app/train/workout/[id]";
import { RunCycleTrackerSheet } from "@/src/components/train/RunCycleTrackerSheet";
import { TrainSensorsSheet } from "@/src/components/train/TrainSensorsSheet";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  makeExerciseDetail,
  makeExerciseList,
  makePersonalRecords,
  makeRecoveryOverviewRecover,
  makeSessionDetail,
  makeTodayWorkout,
  makeWearableStatus,
  makeWeeklySessions,
  makeWorkoutAnalytics,
} from "@/__tests__/fixtures/trainV2Fixtures";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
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

function wrapTree(node: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>{node}</ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C2 TRAIN v2 Hub, Player, Library, Pose Detail & Sensors", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders TRAIN Hub with 9 modalities, readiness alert, weekly schedule, skill trees, and multi-type PRs", async () => {
    jest.spyOn(vitalClient, "getTodayWorkout").mockResolvedValue({ session: makeTodayWorkout() });
    jest.spyOn(vitalClient, "getPersonalRecords").mockResolvedValue([...makePersonalRecords()]);
    jest.spyOn(vitalClient, "getWeeklySessions").mockResolvedValue({
      week_start: "2026-12-25", active_plan_id: "plan-1", sessions: [...makeWeeklySessions()],
    });
    jest.spyOn(vitalClient, "getWorkoutAnalytics").mockResolvedValue(makeWorkoutAnalytics());
    jest.spyOn(vitalClient, "getRecoveryOverview").mockResolvedValue(makeRecoveryOverviewRecover());
    jest.spyOn(vitalClient, "getWearableSyncStatus").mockResolvedValue(makeWearableStatus(false));
    jest.spyOn(vitalClient, "getFeatureFlags").mockResolvedValue({
      flags: { form_lens_spike: false }, items: [],
    });

    const view = await wrapTree(<TrainScreen />);
    await waitFor(() => expect(view.getByTestId("train-readiness-alert")).toBeTruthy());

    expect(view.getByTestId("modality-chip-sports")).toBeTruthy();
    expect(view.getByTestId("modality-chip-mobility")).toBeTruthy();
    expect(view.getByTestId("weekly-session-sess-2")).toBeTruthy();
    expect(view.getByText("Deload")).toBeTruthy();
    expect(view.getByTestId("skill-tree-preview-planche_lever")).toBeTruthy();
    expect(view.getByText("101.3 kg e1RM")).toBeTruthy();
    expect(view.getByText("24 reps")).toBeTruthy();
    expect(view.getByText("75 s")).toBeTruthy();
    expect(view.getByText("04:55 /km")).toBeTruthy();
    expect(view.getByText("8.50 km")).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-workout-player-btn"));
    expect(mockPush).toHaveBeenCalledWith("/train/workout/sess-1");
    await fireEvent.press(view.getByTestId("train-link-library"));
    expect(mockPush).toHaveBeenCalledWith("/train/library");
  });

  it("runs Workout Player prefill, 2-for-2 progression, 1-tap set rest timer, plate calc, and PR finish", async () => {
    mockParams = { id: "sess-1" };
    const detail = makeSessionDetail();
    jest.spyOn(vitalClient, "getSessionDetail").mockResolvedValue(detail);
    const updateSpy = jest
      .spyOn(vitalClient, "updateWorkoutSession")
      .mockResolvedValueOnce({
        id: "sess-1", title: "Gym — Upper Push", training_style: "gym", status: "in_progress",
        new_prs: [{ exercise_name: "Barbell Bench Press", record_type: "weight_kg", value: 82.5, previous_value: 80 }],
      })
      .mockResolvedValueOnce({
        id: "sess-1", title: "Gym — Upper Push", training_style: "gym", status: "completed",
        new_prs: [{ exercise_name: "Barbell Bench Press", record_type: "estimated_1rm_kg", value: 115.5, previous_value: 101.3 }],
      });

    const view = await wrapTree(<WorkoutPlayerScreen />);
    await waitFor(() => expect(view.getByTestId("draft-weight-0")).toBeTruthy());
    expect(view.getByTestId("draft-weight-0").props.children).toBe("80.0");
    expect(view.getByTestId("draft-reps-0").props.children).toBe("12");

    await fireEvent.press(view.getByTestId("progression-chip-0"));
    expect(view.getByTestId("draft-weight-0").props.children).toBe("82.5");

    await fireEvent.press(view.getByTestId("complete-set-0"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy.mock.calls[0][1].status).toBe("in_progress");
    await waitFor(() => expect(view.getByTestId("rest-timer-bar")).toBeTruthy());
    await fireEvent.press(view.getByTestId("rest-timer-skip-btn"));

    await fireEvent.press(view.getByTestId("open-plate-calc-btn"));
    await fireEvent.changeText(view.getByTestId("plate-calc-input"), "100");
    expect(view.getByText("20 kg plate")).toBeTruthy();
    expect(view.getByText("2 per side")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("finish-workout-btn"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(view.getByTestId("workout-pr-celebration")).toBeTruthy());
    expect(view.getByTestId("workout-flex-card-preview")).toBeTruthy();
  });

  it("filters 300+ library, displays Skill Trees tab, and renders ExercisePoseDiagram with siblings", async () => {
    const searchSpy = jest.spyOn(vitalClient, "searchExercises").mockResolvedValue(makeExerciseList());
    jest.spyOn(vitalClient, "getWorkoutAnalytics").mockResolvedValue(makeWorkoutAnalytics());

    const libView = await wrapTree(<ExerciseLibraryScreen />);
    await waitFor(() => expect(libView.getByTestId("exercise-row-ex-push-1")).toBeTruthy());

    await fireEvent.changeText(libView.getByTestId("library-search-input"), "incline");
    await fireEvent.press(libView.getByTestId("lib-diff-beginner"));
    await waitFor(() => expect(searchSpy).toHaveBeenLastCalledWith(expect.objectContaining({
      q: "incline", difficulty: "beginner",
    })));

    await fireEvent.press(libView.getByText("Skill Trees"));
    await waitFor(() => expect(libView.getByTestId("skill-chain-pushups")).toBeTruthy());

    mockParams = { id: "ex-push-1" };
    jest.spyOn(vitalClient, "getExerciseDetail").mockResolvedValue(makeExerciseDetail());
    const detailView = await wrapTree(<ExerciseDetailScreen />);
    await waitFor(() => expect(detailView.getByTestId("exercise-pose-diagram")).toBeTruthy());
    expect(detailView.getByTestId("pose-svg-push_plank")).toBeTruthy();
    expect(detailView.getByText("Set hands shoulder-width")).toBeTruthy();
    expect(detailView.getByText("Sagging hips")).toBeTruthy();
    expect(detailView.getByText("Wrist pain")).toBeTruthy();

    await fireEvent.press(detailView.getByTestId("sibling-rung-ex-push-2"));
    expect(mockPush).toHaveBeenCalledWith("/train/exercise/ex-push-2");
  });

  it("simulates GPS splits in RunCycleTrackerSheet and gates wearable sync & Form Lens safely", async () => {
    const logActSpy = jest.spyOn(vitalClient, "logActivity").mockResolvedValue({
      id: "act-1", activity_type: "running", duration_minutes: 11, distance_km: 2.26,
      steps: 0, hydration_ml: 0, gps_summary: {}, pace_sec_per_km: 292,
      sensor_supported: false, sync_provider: null, external_sync_id: null,
      evidence_id: null, note: null, recorded_at: "2026-12-25T08:00:00Z",
    });
    const onSaved = jest.fn();
    const runView = await wrapTree(
      <RunCycleTrackerSheet visible onClose={jest.fn()} onSaved={onSaved} />
    );

    await fireEvent.press(runView.getByTestId("simulate-gps-route-btn"));
    await waitFor(() => expect(runView.getByTestId("cardio-route-svg")).toBeTruthy());
    expect(runView.getByText("Km 1")).toBeTruthy();
    await fireEvent.press(runView.getByTestId("save-cardio-activity-btn"));
    await waitFor(() => expect(logActSpy).toHaveBeenCalledTimes(1));

    const consentSpy = jest.spyOn(vitalClient, "updateConsent").mockResolvedValue({
      consent_type: "sensor_health_sync", policy_version: "v1.0", granted: true,
    });
    const syncSpy = jest.spyOn(vitalClient, "syncWearableEvents").mockResolvedValue({
      provider: "manual_bridge", synced_count: 1, deduped_count: 0,
      xp_awarded_total: 15, verification_tier: "T1_SENSOR", events: [],
    });
    const sensorView = await wrapTree(
      <TrainSensorsSheet
        visible
        wearableStatus={makeWearableStatus(false)}
        featureFlags={{ flags: { form_lens_spike: false }, items: [] }}
        onClose={jest.fn()}
        onSynced={jest.fn()}
      />
    );

    expect(sensorView.getByText(/On-Device Prototype — Zero Camera Upload/)).toBeTruthy();
    await fireEvent.press(sensorView.getByTestId("grant-sensor-consent-btn"));
    await waitFor(() => expect(consentSpy).toHaveBeenCalledWith("sensor_health_sync", true));
    await waitFor(() => expect(sensorView.getByTestId("sync-wearable-bridge-btn")).toBeTruthy());
    await fireEvent.press(sensorView.getByTestId("sync-wearable-bridge-btn"));
    await waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(1));

    await fireEvent.press(sensorView.getByTestId("form-lens-simulate-btn"));
    expect(sensorView.getByText(/Reps: 1/)).toBeTruthy();
  });
});
