import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { buildSamplePlan } from "@/__tests__/fixtures/onboardingFixtures";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { convertBodyUnits, validateAndBuildBodyMetrics } from "@/src/components/onboarding/onboardingDraft";
import { INITIAL_ONBOARDING_STATE, type OptionalConsentKey } from "@/src/components/onboarding/onboardingTypes";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";

const mockPush = jest.fn();
const mockRefreshMe = jest.fn().mockResolvedValue(undefined);
let mockMe: Record<string, unknown> = {
  id: "u-onb",
  display_name: "Asha",
  onboarding_stage: 1,
  onboarding_completed: false,
  onboarding_draft: {},
};

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({
    me: mockMe,
    refreshMe: mockRefreshMe,
    completeSetup: jest.fn(),
  }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>{ui}</BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("13-step resumable OnboardingFlow and Aura Plan Reveal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMe = {
      id: "u-onb",
      display_name: "Asha",
      onboarding_stage: 1,
      onboarding_completed: false,
      onboarding_draft: {},
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("converts metric and imperial body metrics accurately and validates bounds", () => {
    const imp = convertBodyUnits(INITIAL_ONBOARDING_STATE.body, "imperial");
    expect(imp.unitSystem).toBe("imperial");
    expect(Number(imp.weightLbs)).toBeGreaterThan(150);

    const met = convertBodyUnits(imp, "metric");
    expect(met.unitSystem).toBe("metric");
    expect(validateAndBuildBodyMetrics(met).ok).toBe(true);
    expect(validateAndBuildBodyMetrics({ ...met, heightCm: "40" }).ok).toBe(false);
  });

  it("completes Steps 3..13 with Prefer not to say, PAR-Q+ Conservative Mode, unticked consents, Why sheet, and First Win", async () => {
    const stageSpy = jest.spyOn(vitalClient, "submitOnboardingStage").mockResolvedValue({
      user_id: "u-onb",
      stage_recorded: 3,
      step_key: "goal",
      skipped: false,
      onboarding_stage: 3,
      onboarding_completed: false,
      onboarding_draft: {},
    });
    const screeningSpy = jest.spyOn(vitalClient, "submitScreening").mockResolvedValue(
      buildSamplePlan(false).screening
    );
    const consentSpy = jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({
      consent_type: "photo_analysis",
      policy_version: "2025.1",
      granted: false,
    });
    jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(buildSamplePlan(false));
    const customSpy = jest.spyOn(vitalClient, "customizeTargets").mockResolvedValue({
      calorie_target_kcal: 1950,
      safety_adjustments: ["Conservative Mode held deficit at maintenance."],
    });
    const firstWinSpy = jest.spyOn(vitalClient, "claimFirstWin").mockResolvedValue({
      awarded: true,
      choice: "log_water",
      xp_awarded: 15,
      total_xp: 15,
      level: 1,
      title: "Beginner",
      verification_tier: "self_reported",
      hydration_logged_ml: 250,
      onboarding_completed: true,
      message: "First Win recorded (+15 XP). Welcome to your Aura Rhythm!",
    });
    const onComplete = jest.fn();

    const view = await render(wrap(<OnboardingFlow onComplete={onComplete} />));

    expect(view.getByText("Step 3 of 13")).toBeTruthy();
    await fireEvent.press(view.getByTestId("goal-primary-weight_loss"));
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 4 of 13")).toBeTruthy());

    await fireEvent.press(view.getByTestId("modality-calisthenics"));
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 5 of 13")).toBeTruthy());

    await fireEvent.press(view.getByTestId("onboarding-skip-btn"));
    await waitFor(() => expect(view.getByText("Step 6 of 13")).toBeTruthy());
    expect(stageSpy).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ prefer_not_to_say: true }),
      expect.objectContaining({ stepKey: "body_basics", skipped: true })
    );

    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 7 of 13")).toBeTruthy());

    await fireEvent.press(view.getByTestId("food-pattern-jain"));
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 8 of 13")).toBeTruthy());

    await fireEvent(view.getByTestId("parq-toggle-chest_pain"), "valueChange", true);
    expect(view.getByTestId("screening-conservative-banner")).toBeTruthy();
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 9 of 13")).toBeTruthy());
    expect(screeningSpy).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByTestId("reminders-tone-coach"));
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 10 of 13")).toBeTruthy());

    const consentKeys: readonly OptionalConsentKey[] = [
      "photo_analysis",
      "ai_personalization",
      "sensor_health_sync",
      "analytics_telemetry",
      "marketing_updates",
    ];
    for (const k of consentKeys) {
      expect(view.getByTestId(`consent-toggle-${k}`).props.value).toBe(false);
    }
    await fireEvent.press(view.getByTestId("onboarding-skip-btn"));
    await waitFor(() => expect(view.getByText("Step 11 of 13")).toBeTruthy());
    expect(consentSpy).toHaveBeenCalledTimes(5);

    await waitFor(() => expect(view.getByTestId("plan-bmr-uncertainty-note")).toBeTruthy());
    expect(view.getByText("1,750–2,050 kcal/day")).toBeTruthy();
    expect(view.queryByText(/PENDING/)).toBeNull();

    await fireEvent.press(view.getByTestId("why-btn-calories"));
    await waitFor(() => expect(view.getByTestId("why-this-number-sheet")).toBeTruthy());
    expect(view.getByText("Pending Clinical Review")).toBeTruthy();
    await fireEvent.press(view.getByTestId("open-scientific-refs-btn"));
    expect(mockPush).toHaveBeenCalledWith("/scientific-references");

    await fireEvent.press(view.getByTestId("adjust-targets-btn"));
    await waitFor(() => expect(view.getByTestId("adjust-targets-sheet")).toBeTruthy());
    await fireEvent.press(view.getByTestId("adjust-targets-save-btn"));
    await waitFor(() => expect(customSpy).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("adjust-targets-guardrail-banner")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 12 of 13")).toBeTruthy());

    await fireEvent.press(view.getByTestId("onboarding-skip-btn"));
    await waitFor(() => expect(view.getByText("Step 13 of 13")).toBeTruthy());

    await fireEvent.press(view.getByTestId("first-win-water-btn"));
    await waitFor(() => expect(view.getByTestId("first-win-xp-badge")).toBeTruthy());
    expect(firstWinSpy).toHaveBeenCalledWith("log_water", expect.any(String));
    expect(view.getByText("+15 VITAL XP")).toBeTruthy();
    expect(view.getByTestId("first-win-celebrate-lottie")).toBeTruthy();

    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(mockRefreshMe).toHaveBeenCalledTimes(1));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("resumes from onboarding_draft on Step 10 and renders No-Numbers qualitative plan on Step 11", async () => {
    mockMe = {
      id: "u-resume",
      display_name: "Meera",
      onboarding_stage: 9,
      onboarding_completed: false,
      no_numbers_mode: true,
      onboarding_draft: { last_stage: 9, steps: {} },
    };
    const consentSpy = jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({
      consent_type: "photo_analysis",
      policy_version: "2025.1",
      granted: false,
    });
    jest.spyOn(vitalClient, "submitOnboardingStage").mockResolvedValue({
      user_id: "u-resume",
      stage_recorded: 10,
      step_key: "consents",
      skipped: false,
      onboarding_stage: 10,
      onboarding_completed: false,
      onboarding_draft: {},
    });
    jest.spyOn(vitalClient, "getAuraPlan").mockResolvedValue(buildSamplePlan(true));

    const view = await render(wrap(<OnboardingFlow onComplete={jest.fn()} />));
    expect(view.getByText("Step 10 of 13")).toBeTruthy();
    expect(view.getByTestId("consent-toggle-photo_analysis").props.value).toBe(false);

    await fireEvent(view.getByTestId("consent-toggle-ai_personalization"), "valueChange", true);
    await fireEvent.press(view.getByTestId("onboarding-continue-btn"));
    await waitFor(() => expect(view.getByText("Step 11 of 13")).toBeTruthy());
    expect(consentSpy).toHaveBeenCalledWith("ai_personalization", true);
    expect(consentSpy).toHaveBeenCalledWith("photo_analysis", false);
    await waitFor(() => expect(view.getByTestId("plan-qualitative-banner")).toBeTruthy());
    expect(view.getByTestId("qual-card-calories")).toBeTruthy();
    expect(view.queryByText(/kcal\/day/)).toBeNull();
  });
});
