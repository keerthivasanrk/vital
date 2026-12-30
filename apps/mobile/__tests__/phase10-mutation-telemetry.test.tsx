import React from "react";
import { Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import PrivacyLedgerScreen from "@/app/privacy-ledger";
import { useFlowState } from "@/src/components/flow/useFlowState";
import { useFuelBuilderState } from "@/src/components/fuel/useFuelBuilderState";
import { OfferPurchaseSheet } from "@/src/components/marketplace/OfferPurchaseSheet";
import { useOnboardingState } from "@/src/components/onboarding/useOnboardingState";
import { useTrainState } from "@/src/components/train/useTrainState";
import { ToastProvider } from "@/src/components/ui/Toast";
import { useVitaPreviewActions } from "@/src/components/vita/useVitaPreviewActions";
import { LocaleProvider } from "@/src/context/LocaleContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { isTelemetryConsentGranted, setTelemetryConsent } from "@/src/lib/telemetry";
import { makeCoachPreview, SAMPLE_FOOD_OATS } from "./fixtures/phase10Fixtures";
import { SAMPLE_COACH_DETAIL, SAMPLE_ENROLLMENT_RESPONSE } from "./fixtures/phase8Fixtures";
import { SAMPLE_7_DPDP_CONSENTS, SAMPLE_DELETION_NONE } from "./fixtures/phase9Fixtures";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => {
  const actual = jest.requireActual<typeof import("@/src/context/AuthContext")>("@/src/context/AuthContext");
  return {
    ...actual,
    useOptionalAuth: () => ({ token: "tok-mut", userId: "u-mut", me: { id: "u-mut" } }),
    useAuth: () => ({
      token: "tok-mut",
      userId: "u-mut",
      me: { id: "u-mut", onboarding_stage: 12, onboarding_completed: false, onboarding_draft: {} },
      refreshMe: jest.fn().mockResolvedValue(undefined),
      signOut: jest.fn().mockResolvedValue(undefined),
    }),
  };
});

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function MutationTelemetryHarness() {
  const flow = useFlowState();
  const builder = useFuelBuilderState({
    offlineCatalog: null,
    utensils: null,
    onSaved: async () => undefined,
    onError: () => undefined,
  });
  const train = useTrainState();
  const onb = useOnboardingState(() => undefined);
  const vita = useVitaPreviewActions({
    setMessages: jest.fn(),
    setOrbState: jest.fn(),
    setErrorMsg: jest.fn(),
    refreshMemories: async () => undefined,
  });

  return (
    <>
      <Text testID="mut-water" onPress={() => void flow.quickLog(250)} />
      <Text testID="mut-add-food" onPress={() => builder.addFoodToDraft(SAMPLE_FOOD_OATS)} />
      <Text testID="mut-meal" onPress={() => void builder.saveDraftMeal()} />
      <Text testID="mut-load-train" onPress={() => void train.loadTrain()} />
      <Text testID="mut-workout" onPress={() => void train.handleMarkCompleted()} />
      <Text testID="mut-vita" onPress={() => void vita.commitPreview("m-1", makeCoachPreview("pending"))} />
      <Text testID="mut-onb" onPress={() => void onb.claimFirstWin("log_water")} />
    </>
  );
}

function wrap(ui: React.ReactElement) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <LocaleProvider>
            <BottomSheetModalProvider>
              <ToastProvider>{ui}</ToastProvider>
            </BottomSheetModalProvider>
          </LocaleProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Phase 10 PrivacyLedger Telemetry Sync & Mutation Events", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setTelemetryConsent(false);
    vitalClient.setToken("tok-mut");
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    setTelemetryConsent(false);
    vitalClient.setToken(null);
    jest.restoreAllMocks();
  });

  it("syncs analytics_telemetry toggle in PrivacyLedgerScreen immediately to telemetry gate", async () => {
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([...SAMPLE_7_DPDP_CONSENTS]);
    jest.spyOn(vitalClient, "getAccountDeletionStatus").mockResolvedValue(SAMPLE_DELETION_NONE);
    jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({
      consent_type: "analytics_telemetry",
      policy_version: "2025.1",
      granted: true,
      granted_at: "2026-12-30T01:00:00Z",
    });

    const view = await render(wrap(<PrivacyLedgerScreen />));
    await waitFor(() => expect(view.getByTestId("consent-toggle-analytics_telemetry")).toBeTruthy());
    expect(isTelemetryConsentGranted()).toBe(false);

    await fireEvent(view.getByTestId("consent-toggle-analytics_telemetry"), "valueChange", true);
    await waitFor(() => expect(isTelemetryConsentGranted()).toBe(true));
  });

  it("emits scrubbed object_action events across all 6 core mutations only when consented", async () => {
    const ingestSpy = jest.spyOn(vitalClient, "ingestTelemetryEvent").mockResolvedValue({
      accepted: true,
      event_name: "ok",
    });
    jest.spyOn(vitalClient, "logHydration").mockResolvedValue({});
    jest.spyOn(vitalClient, "getHydrationToday").mockResolvedValue({
      date: "2026-12-30", target_ml: 2500, logged_ml: 250, remaining_ml: 2250,
      basis: "Standard", measurement_disclaimer: "Container only", timeline: [],
    });
    jest.spyOn(vitalClient, "logMeal").mockResolvedValue({ id: "meal-1" });
    jest.spyOn(vitalClient, "getTodayWorkout").mockResolvedValue({
      session: {
        id: "w-1", title: "Calisthenics", training_style: "calisthenics",
        status: "scheduled", planned_exercises: [],
      },
    });
    jest.spyOn(vitalClient, "getPersonalRecords").mockResolvedValue([]);
    jest.spyOn(vitalClient, "updateWorkoutSession").mockResolvedValue({
      id: "w-1", title: "Calisthenics", training_style: "calisthenics", status: "completed",
    });
    jest.spyOn(vitalClient, "commitCoachPreview").mockResolvedValue({
      committed: true, preview: makeCoachPreview("committed"), result: {}, can_undo: true,
    });
    jest.spyOn(vitalClient, "claimFirstWin").mockResolvedValue({
      awarded: true, choice: "log_water", xp_awarded: 15, total_xp: 15, level: 1,
      title: "Beginner", verification_tier: "self_reported", hydration_logged_ml: 250,
      onboarding_completed: true, message: "First win!",
    });
    jest.spyOn(vitalClient, "enrollInOffer").mockResolvedValue(SAMPLE_ENROLLMENT_RESPONSE);

    setTelemetryConsent(true);
    const view = await render(
      wrap(
        <>
          <MutationTelemetryHarness />
          <OfferPurchaseSheet
            visible
            offer={SAMPLE_COACH_DETAIL.offers[0]}
            coachDisplayName={SAMPLE_COACH_DETAIL.display_name}
            onClose={jest.fn()}
            onEnrolled={jest.fn()}
            onOpenConsentGrant={jest.fn()}
          />
        </>
      )
    );

    await fireEvent.press(view.getByTestId("mut-water"));
    await fireEvent.press(view.getByTestId("mut-add-food"));
    await fireEvent.press(view.getByTestId("mut-meal"));
    await fireEvent.press(view.getByTestId("mut-load-train"));
    await waitFor(() => expect(vitalClient.getTodayWorkout).toHaveBeenCalled());
    await fireEvent.press(view.getByTestId("mut-workout"));
    await fireEvent.press(view.getByTestId("mut-vita"));
    await fireEvent.press(view.getByTestId("mut-onb"));
    await fireEvent.press(view.getByTestId("offer-checkout-submit-btn"));

    await waitFor(() => expect(ingestSpy).toHaveBeenCalledTimes(6));
    const emittedNames = ingestSpy.mock.calls.map((c) => c[0].event_name);
    expect(emittedNames).toEqual(
      expect.arrayContaining([
        "water_logged", "meal_saved", "workout_completed",
        "vita_action_committed", "onboarding_completed", "offer_subscribed",
      ])
    );
    for (const [payload] of ingestSpy.mock.calls) {
      const propText = JSON.stringify(payload.properties ?? {});
      expect(propText).not.toMatch(/calories|weight|Oats|user_id|email|250/i);
    }
  });
});
