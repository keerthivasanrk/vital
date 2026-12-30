import React from "react";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { AccountAppearanceSection } from "@/src/components/account/AccountAppearanceSection";
import { TodayHeader } from "@/src/components/today/TodayHeader";
import { VitalNavBar } from "@/src/components/ui/VitalNavBar";
import { AuthProvider } from "@/src/context/AuthContext";
import { LocaleProvider, useLocale } from "@/src/context/LocaleContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import {
  isTelemetryConsentGranted,
  setTelemetryConsent,
  trackTelemetryEvent,
} from "@/src/lib/telemetry";
import { sanitizeTelemetryProperties } from "@/src/lib/telemetryApi";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: () => undefined,
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function collectLeafKeyPaths(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return prefix ? [prefix] : [];
  }
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      out.push(...collectLeafKeyPaths(v, next));
    } else {
      out.push(next);
    }
  }
  return out.sort();
}

function LocaleShellHarness() {
  const { locale } = useLocale();
  const routes = ["index", "inbox", "pulse", "you"].map((name) => ({ key: name, name }));
  return (
    <View>
      <Text testID="active-locale">{locale}</Text>
      <TodayHeader
        displayName="Aarav"
        primaryStreak={3}
        isRestDay={false}
        unreadCount={0}
        scrollY={{ value: 0 } as never}
        onOpenProfile={jest.fn()}
        onOpenNotifications={jest.fn()}
        onOpenAccountCentre={jest.fn()}
      />
      <AccountAppearanceSection
        themeMode="dark"
        onSelectThemeMode={jest.fn()}
        reducedMotion={false}
        onToggleReducedMotion={jest.fn()}
        hapticsEnabled
        onToggleHaptics={jest.fn()}
      />
      <VitalNavBar state={{ index: 0, routes }} />
    </View>
  );
}

describe("Phase 10 Stage C2-A LocaleContext, Language Switcher & Consent-Gated Telemetry", () => {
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

  it("maintains 100% recursive key parity across en.json, hi.json, and ta.json", () => {
    const enKeys = collectLeafKeyPaths(enLocale);
    const hiKeys = collectLeafKeyPaths(hiLocale);
    const taKeys = collectLeafKeyPaths(taLocale);
    expect(hiKeys).toEqual(enKeys);
    expect(taKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(200);
    expect(enLocale.auth.signIn).toBe("Sign In");
    expect(enLocale.auth.mfaTitle).toBe("Two-Factor Verification");
  });

  it("switches en -> hi -> ta reactively across shell/NavBar, hydrates from UserMe, and survives offline PUT", async () => {
    jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValue({
      access_token: "acc-loc",
      refresh_token: "ref-loc",
      token_type: "bearer",
      user_id: "u-loc",
      role: "user",
    });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue({
      id: "u-loc",
      email: "meera@vital.in",
      phone: null,
      display_name: "Meera",
      username: "meera",
      bio: null,
      fitness_interests: [],
      highlighted_achievements: [],
      profile_theme: "dark",
      height_cm: null,
      biological_sex: null,
      location_city: null,
      preferred_language: "ta",
      onboarding_completed: true,
    });
    jest.spyOn(vitalClient, "getTelemetryConsentStatus").mockResolvedValue({
      analytics_telemetry_granted: false,
      policy_version: "2025.1",
      telemetry_ingestion_enabled: true,
      wellbeing_pulse_enabled: true,
      retention_days: 90,
    });
    const updateProfileSpy = jest
      .spyOn(vitalClient, "updateProfile")
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValue({ user_id: "u-loc", preferred_language: "hi" });

    vitalClient.setToken("tok-loc");
    const view = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <AuthProvider>
            <LocaleProvider>
              <LocaleShellHarness />
            </LocaleProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(view.getByText("Today")).toBeTruthy();
    expect(view.getByText("Inbox")).toBeTruthy();
    expect(view.getByTestId("language-option-hi").props.accessibilityRole).toBe("radio");

    await fireEvent.press(view.getByTestId("language-option-ta"));
    await waitFor(() => expect(view.getByTestId("active-locale").props.children).toBe("ta"));
    expect(
      view.getAllByText(/காலை வணக்கம்|மதிய வணக்கம்|மாலை வணக்கம்/).length
    ).toBeGreaterThanOrEqual(1);
    expect(view.getByText("இன்று")).toBeTruthy();
    expect(view.getByText("இன்பாக்ஸ்")).toBeTruthy();
    expect(view.getByText("பல்ஸ்")).toBeTruthy();
    expect(view.getByText("நீங்கள்")).toBeTruthy();
    expect(view.getByTestId("language-option-ta").props.accessibilityState).toEqual({
      checked: true,
      selected: true,
    });

    await fireEvent.press(view.getByTestId("language-option-hi"));
    await waitFor(() => expect(view.getByTestId("active-locale").props.children).toBe("hi"));
    expect(view.getAllByText(/सुप्रभात|नमस्कार|शुभ संध्या/).length).toBeGreaterThanOrEqual(1);
    expect(view.getByText("आज")).toBeTruthy();
    expect(view.getByText("इनबॉक्स")).toBeTruthy();
    expect(view.getByText("पल्स")).toBeTruthy();
    expect(view.getByText("आप")).toBeTruthy();
    expect(updateProfileSpy).not.toHaveBeenCalled();
  });

  it("blocks telemetry when consent=false or token=null and strips health/PII props when consented", async () => {
    const ingestSpy = jest.spyOn(vitalClient, "ingestTelemetryEvent").mockResolvedValue({
      accepted: true,
      event_name: "meal_saved",
    });

    expect(isTelemetryConsentGranted()).toBe(false);
    vitalClient.setToken("tok-1");
    trackTelemetryEvent("meal_saved", { surface: "fuel_builder", calories: 540 });
    await Promise.resolve();
    expect(ingestSpy).not.toHaveBeenCalled();

    setTelemetryConsent(true);
    vitalClient.setToken(null);
    trackTelemetryEvent("water_logged", { surface: "today" });
    await Promise.resolve();
    expect(ingestSpy).not.toHaveBeenCalled();

    vitalClient.setToken("tok-1");
    const scrubbed = sanitizeTelemetryProperties({
      surface: "fuel_builder",
      modality: "calisthenics",
      calories: 540,
      weight_kg: 72.5,
      bodyFat: 18,
      food_name: "Paneer Bowl",
      notes: "Felt energized",
      email: "user@vital.in",
      user_id: "u-secret",
      nested: { waist: 80, safeTag: "ok", contact: "test@example.com" },
    });
    expect(scrubbed).toEqual({
      surface: "fuel_builder",
      modality: "calisthenics",
      nested: { safeTag: "ok" },
    });

    trackTelemetryEvent("meal_saved", {
      surface: "fuel_builder",
      input_method: "text",
      calories: 650,
      food_name: "Dal",
      user_id: "u-1",
    });
    await waitFor(() =>
      expect(ingestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "meal_saved",
          locale: "en",
          properties: { surface: "fuel_builder", input_method: "text" },
        })
      )
    );
  });
});
