import React, { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import AuthAndSetupScreen, { calculateExactAge } from "@/app/auth";
import WelcomeScreen from "@/app/welcome";
import { OFFLINE_SAMPLE_DAY } from "@/src/components/auth/sampleDayFallback";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => true,
  }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function PreAuthHarness() {
  const [showAuth, setShowAuth] = useState(false);
  return showAuth ? (
    <AuthAndSetupScreen onBackToWelcome={() => setShowAuth(false)} />
  ) : (
    <WelcomeScreen onContinueToAuth={() => setShowAuth(true)} />
  );
}

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <AuthProvider>
        <ThemeProvider>{ui}</ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

describe("calculateExactAge and Pre-Auth 18+ Age Gate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("computes exact leap-safe calendar age and rejects malformed or future DOBs", () => {
    const ref = new Date(2026, 2, 1); // 2026-03-01
    expect(calculateExactAge("2008-03-01", ref)).toBe(18);
    expect(calculateExactAge("2008-03-02", ref)).toBe(17);
    expect(calculateExactAge("2008-02-29", new Date(2026, 1, 28))).toBe(17);
    expect(calculateExactAge("2008-02-29", ref)).toBe(18);
    expect(calculateExactAge("2001-02-29", ref)).toBeNull();
    expect(calculateExactAge("2028-01-01", ref)).toBeNull();
    expect(calculateExactAge("1999/05/15", ref)).toBeNull();
  });

  it("flows Welcome -> Try a sample day -> Get started -> Auth -> Back to Sample Day", async () => {
    jest.spyOn(vitalClient, "getSampleDay").mockResolvedValue(OFFLINE_SAMPLE_DAY);
    const view = await render(wrap(<PreAuthHarness />));

    expect(view.getByText("Own Your Daily Rhythm")).toBeTruthy();
    await fireEvent.press(view.getByTestId("welcome-sample-day-btn"));
    await waitFor(() => expect(view.getByText("Sample Day · Demo Preview")).toBeTruthy());
    await fireEvent.press(view.getByText("Close Preview"));

    await fireEvent.press(view.getByTestId("welcome-get-started-btn"));
    await waitFor(() => expect(view.getByText("Begin your personal health journey")).toBeTruthy());

    await fireEvent.press(view.getByTestId("auth-back-to-welcome-btn"));
    await waitFor(() => expect(view.getByText("Own Your Daily Rhythm")).toBeTruthy());
  });

  it("blocks under-18 registration calmly without calling register API and allows editing DOB", async () => {
    const registerSpy = jest.spyOn(vitalClient, "register").mockResolvedValue({
      access_token: "tok",
      refresh_token: "ref",
      token_type: "bearer",
      user_id: "u-1",
      role: "user",
    });

    const view = await render(wrap(<AuthAndSetupScreen onBackToWelcome={jest.fn()} />));

    await fireEvent.changeText(view.getByTestId("auth-display-name-input"), "Riya");
    await fireEvent.changeText(view.getByTestId("auth-dob-input"), "2012-06-15");
    await fireEvent.changeText(view.getByTestId("auth-email-input"), "riya@example.com");
    await fireEvent.changeText(view.getByTestId("auth-password-input"), "StrongPass123");
    await fireEvent(
      view.getByLabelText("DPDP health-data processing consent toggle"),
      "valueChange",
      true
    );

    await fireEvent.press(view.getByText("Continue"));

    await waitFor(() => expect(view.getByTestId("adult-only-notice-card")).toBeTruthy());
    expect(view.getByText("VITAL is designed for adults 18+")).toBeTruthy();
    expect(registerSpy).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId("age-gate-edit-dob-btn"));
    await waitFor(() => expect(view.getByTestId("auth-dob-input")).toBeTruthy());
    expect(view.getByTestId("auth-email-input").props.value).toBe("riya@example.com");
  });

  it("requires unticked DPDP opt-in before adult registration submits", async () => {
    const registerSpy = jest.spyOn(vitalClient, "register").mockResolvedValue({
      access_token: "tok",
      refresh_token: "ref",
      token_type: "bearer",
      user_id: "u-2",
      role: "user",
    });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue({
      id: "u-2",
      email: "aarav@example.com",
      phone: null,
      display_name: "Aarav",
      username: "aarav",
      bio: null,
      fitness_interests: [],
      highlighted_achievements: [],
      profile_theme: "dark",
      height_cm: null,
      biological_sex: null,
      location_city: null,
      onboarding_completed: false,
    });

    const view = await render(wrap(<AuthAndSetupScreen />));
    const consentSwitch = view.getByLabelText("DPDP health-data processing consent toggle");
    expect(consentSwitch.props.value).toBe(false);

    await fireEvent.changeText(view.getByTestId("auth-display-name-input"), "Aarav");
    await fireEvent.changeText(view.getByTestId("auth-dob-input"), "1996-04-12");
    await fireEvent.changeText(view.getByTestId("auth-email-input"), "aarav@example.com");
    await fireEvent.changeText(view.getByTestId("auth-password-input"), "StrongPass123");

    await fireEvent.press(view.getByText("Continue"));
    expect(registerSpy).not.toHaveBeenCalled();
    expect(
      view.getByText("Please review and opt into DPDP health-data processing consent to register.")
    ).toBeTruthy();

    await fireEvent(consentSwitch, "valueChange", true);
    await fireEvent.press(view.getByText("Continue"));

    await waitFor(() => expect(registerSpy).toHaveBeenCalledTimes(1));
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "aarav@example.com",
        date_of_birth: "1996-04-12",
        dpdp_health_consent: true,
      })
    );
  });
});
