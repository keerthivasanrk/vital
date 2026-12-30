import React from "react";
import { Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import InboxScreen from "@/app/(tabs)/inbox";
import PulseScreen from "@/app/(tabs)/pulse";
import CoachesDirectoryScreen from "@/app/coaches/index";
import RestScreen from "@/app/rest";
import ExerciseLibraryScreen from "@/app/train/library";
import { AccountLanguageSelector } from "@/src/components/account/AccountLanguageSelector";
import { ToastProvider } from "@/src/components/ui/Toast";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { LocaleProvider, useLocale } from "@/src/context/LocaleContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import {
  isTelemetryConsentGranted,
  setTelemetryConsent,
} from "@/src/lib/telemetry";
import { SAMPLE_RECOVERY_OVERVIEW_EMPTY } from "./fixtures/phase10Fixtures";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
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

function AuthLocaleSyncProbe() {
  const { signIn, signOut, token } = useAuth();
  const { locale } = useLocale();
  return (
    <View>
      <Text testID="auth-token-present">{String(Boolean(token))}</Text>
      <Text testID="hydrated-locale">{locale}</Text>
      <AccountLanguageSelector />
      <Text testID="trigger-signin" onPress={() => void signIn("a@vital.in", "Pass1234!")}>
        SignIn
      </Text>
      <Text testID="trigger-signout" onPress={() => void signOut()}>
        SignOut
      </Text>
    </View>
  );
}

function wrap(ui: React.ReactElement) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <AuthProvider>
            <LocaleProvider>
              <BottomSheetModalProvider>
                <ToastProvider>{ui}</ToastProvider>
              </BottomSheetModalProvider>
            </LocaleProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Phase 10 Stage C2-A Auth Locale/Consent Sync, WellbeingPulse & FlashList Screens", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setTelemetryConsent(false);
    vitalClient.setToken(null);
    await i18n.changeLanguage("en");
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    setTelemetryConsent(false);
    vitalClient.setToken(null);
    jest.restoreAllMocks();
  });

  it("hydrates UserMe.preferred_language + telemetry consent on signIn, persists PUT /users/me, and resets on signOut", async () => {
    jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValue({
      access_token: "acc-p10",
      refresh_token: "ref-p10",
      token_type: "bearer",
      user_id: "u-p10",
      role: "user",
    });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue({
      id: "u-p10",
      email: "a@vital.in",
      phone: null,
      display_name: "Diya",
      username: "diya",
      bio: null,
      fitness_interests: [],
      highlighted_achievements: [],
      profile_theme: "dark",
      height_cm: null,
      biological_sex: null,
      location_city: null,
      preferred_language: "hi",
      onboarding_completed: true,
    });
    jest.spyOn(vitalClient, "getTelemetryConsentStatus").mockResolvedValue({
      analytics_telemetry_granted: true,
      policy_version: "2025.1",
      telemetry_ingestion_enabled: true,
      wellbeing_pulse_enabled: true,
      retention_days: 90,
    });
    const updateProfileSpy = jest
      .spyOn(vitalClient, "updateProfile")
      .mockResolvedValue({ user_id: "u-p10", preferred_language: "ta" });
    jest.spyOn(vitalClient, "logout").mockResolvedValue();

    const view = await render(wrap(<AuthLocaleSyncProbe />));
    await fireEvent.press(view.getByTestId("trigger-signin"));

    await waitFor(() => expect(view.getByTestId("auth-token-present").props.children).toBe("true"));
    await waitFor(() => expect(view.getByTestId("hydrated-locale").props.children).toBe("hi"));
    expect(isTelemetryConsentGranted()).toBe(true);

    await fireEvent.press(view.getByTestId("language-option-ta"));
    await waitFor(() =>
      expect(updateProfileSpy).toHaveBeenCalledWith({ preferred_language: "ta" })
    );

    await fireEvent.press(view.getByTestId("trigger-signout"));
    await waitFor(() =>
      expect(view.getByTestId("auth-token-present").props.children).toBe("false")
    );
    expect(isTelemetryConsentGranted()).toBe(false);
  });

  it("renders calm WellbeingPulseCard on RestScreen and handles accepted, consent-off, and offline responses", async () => {
    jest.spyOn(vitalClient, "getRecoveryOverview").mockResolvedValue(SAMPLE_RECOVERY_OVERVIEW_EMPTY);
    const pulseSpy = jest
      .spyOn(vitalClient, "submitWellbeingPulse")
      .mockResolvedValueOnce({ accepted: true, pulse_id: "wp-1" })
      .mockResolvedValueOnce({ accepted: false, reason: "consent_not_granted" })
      .mockRejectedValueOnce(new Error("Offline"));

    const view = await render(wrap(<RestScreen />));
    await waitFor(() => expect(view.getByTestId("wellbeing-pulse-card")).toBeTruthy());

    expect(view.getByTestId("wellbeing-pulse-submit-btn").props.accessibilityState.disabled).toBe(
      true
    );

    await fireEvent.press(view.getByTestId("wellbeing-energy-4"));
    await fireEvent.press(view.getByTestId("wellbeing-calmness-5"));
    await fireEvent.press(view.getByTestId("wellbeing-pulse-submit-btn"));
    await waitFor(() =>
      expect(pulseSpy).toHaveBeenCalledWith(
        expect.objectContaining({ energy_score: 4, calmness_score: 5, locale: "en" })
      )
    );
    await waitFor(() =>
      expect(view.getByText("Thank you for checking in. Your calm reflection is saved.")).toBeTruthy()
    );

    await fireEvent.press(view.getByTestId("wellbeing-pulse-submit-btn"));
    await waitFor(() =>
      expect(
        view.getByText(
          "Reflected privately for you. Optional analytics sharing is off in your DPDP Privacy Ledger."
        )
      ).toBeTruthy()
    );

    await fireEvent.press(view.getByTestId("wellbeing-pulse-submit-btn"));
    await waitFor(() =>
      expect(
        view.getByText(
          "Could not reach the server right now. Your reflection stays private on this device."
        )
      ).toBeTruthy()
    );
  });

  it("mounts @shopify/flash-list on Pulse, Inbox, ExerciseLibrary, and CoachesDirectory screens", async () => {
    jest.spyOn(vitalClient, "getFeed").mockResolvedValue({ items: [], tab: "for_you" });
    jest.spyOn(vitalClient, "getStories").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getChatConfig").mockResolvedValue({
      provider: "inhouse_ws",
      ws_path: "/ws/chat",
      stream_sdk_enabled: false,
      stream_api_key: null,
      stream_user_token: null,
    });
    jest.spyOn(vitalClient, "getConversations").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "searchExercises").mockResolvedValue([]);
    jest.spyOn(vitalClient, "listCoaches").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "listOffers").mockResolvedValue({ items: [] });

    const pulseView = await render(wrap(<PulseScreen />));
    await waitFor(() => expect(pulseView.getByTestId("pulse-flash-list")).toBeTruthy());
    await pulseView.unmount();

    const inboxView = await render(wrap(<InboxScreen />));
    await waitFor(() => expect(inboxView.getByTestId("inbox-flash-list")).toBeTruthy());
    await inboxView.unmount();

    const libView = await render(wrap(<ExerciseLibraryScreen />));
    await waitFor(() => expect(libView.getByTestId("library-flash-list")).toBeTruthy());
    await libView.unmount();

    const coachView = await render(wrap(<CoachesDirectoryScreen />));
    await waitFor(() => expect(coachView.getByTestId("coaches-flash-list")).toBeTruthy());
  });
});
