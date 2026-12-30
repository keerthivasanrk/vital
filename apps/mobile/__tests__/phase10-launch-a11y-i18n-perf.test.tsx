import fs from "node:fs";
import path from "node:path";
import React from "react";
import { AppState, type AppStateStatus, PixelRatio, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import appConfig from "@/app.json";
import easConfig from "@/eas.json";
import { AccountLanguageSelector } from "@/src/components/account/AccountLanguageSelector";
import { BiometricLockGate } from "@/src/components/auth/BiometricLockGate";
import { WellbeingPulseCard } from "@/src/components/rest/WellbeingPulseCard";
import { TodayHeader } from "@/src/components/today/TodayHeader";
import { VitalNavBar } from "@/src/components/ui/VitalNavBar";
import { YouProfileHeader } from "@/src/components/you/YouProfileHeader";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { LocaleProvider } from "@/src/context/LocaleContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: () => undefined,
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider>
        <AuthProvider>
          <LocaleProvider>{ui}</LocaleProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function GateProbe() {
  const { token, signIn } = useAuth();
  return token ? (
    <BiometricLockGate>
      <Text testID="protected-dashboard">Protected Dashboard</Text>
    </BiometricLockGate>
  ) : (
    <Text testID="signed-out-state" onPress={() => void signIn("meera@vital.in", "Pass1234!")}>
      Signed Out
    </Text>
  );
}

function readPngHeader(absPath: string) {
  const buf = fs.readFileSync(absPath);
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf.readUInt8(24),
    colorType: buf.readUInt8(25),
  };
}

describe("Phase 10 Stage C2-B Launch Assets, Biometric Re-Lock & 200% fontScale A11y", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    vitalClient.setToken(null);
    await i18n.changeLanguage("en");
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    vitalClient.setToken(null);
    jest.restoreAllMocks();
  });

  it("re-locks BiometricLockGate on background -> active without infinite-looping on FaceID inactive -> active", async () => {
    let appStateHandler: ((next: AppStateStatus) => void) | null = null;
    jest.spyOn(AppState, "addEventListener").mockImplementation((type, handler) => {
      if (type === "change") appStateHandler = handler as (next: AppStateStatus) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValue({
      access_token: "acc-p10-bio", refresh_token: "ref-p10-bio", token_type: "bearer", user_id: "u-bio", role: "user",
    });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue({
      id: "u-bio", email: "meera@vital.in", phone: null, display_name: "Meera", username: "meera",
      bio: null, fitness_interests: [], highlighted_achievements: [], profile_theme: "dark",
      height_cm: null, biological_sex: null, location_city: null, preferred_language: "en", onboarding_completed: true,
    });
    jest.spyOn(vitalClient, "getTelemetryConsentStatus").mockResolvedValue({
      analytics_telemetry_granted: false, policy_version: "2025.1", telemetry_ingestion_enabled: true,
      wellbeing_pulse_enabled: true, retention_days: 90,
    });
    jest.spyOn(SecureStore, "getItemAsync").mockImplementation(async (k) =>
      k === "vital_biometric_app_lock_enabled" ? "true" : null
    );

    let resolveInFlight: ((val: LocalAuthentication.LocalAuthenticationResult) => void) | null = null;
    const bioSpy = jest
      .spyOn(LocalAuthentication, "authenticateAsync")
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, error: "user_cancel" })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveInFlight = resolve; }));

    const view = await render(wrap(<GateProbe />));
    await fireEvent.press(view.getByTestId("signed-out-state"));
    await waitFor(() => expect(view.getByTestId("protected-dashboard")).toBeTruthy());
    expect(bioSpy).toHaveBeenCalledTimes(1);

    // iOS FaceID modal (inactive -> active) must NOT re-lock or re-prompt.
    await act(async () => { appStateHandler?.("inactive"); appStateHandler?.("active"); });
    expect(view.getByTestId("protected-dashboard")).toBeTruthy();
    expect(bioSpy).toHaveBeenCalledTimes(1);

    // Genuine background -> active must re-lock and trigger biometric prompt.
    await act(async () => { appStateHandler?.("background"); appStateHandler?.("active"); });
    await waitFor(() => expect(view.getByTestId("biometric-lock-gate")).toBeTruthy());
    expect(view.queryByTestId("protected-dashboard")).toBeNull();
    expect(bioSpy).toHaveBeenCalledTimes(2);

    // Unlock again while system dialog emits inactive/background -> active: no infinite loop.
    await fireEvent.press(view.getByTestId("biometric-unlock-btn"));
    await waitFor(() => expect(bioSpy).toHaveBeenCalledTimes(3));
    await act(async () => {
      appStateHandler?.("inactive");
      appStateHandler?.("background");
      appStateHandler?.("active");
      resolveInFlight?.({ success: true });
    });
    await waitFor(() => expect(view.getByTestId("protected-dashboard")).toBeTruthy());
    expect(bioSpy).toHaveBeenCalledTimes(3);
  });

  it("satisfies store-ready app.json privacy manifests, asset PNG headers, and secret-free eas.json", () => {
    const mobileRoot = path.resolve(__dirname, "..");
    const expectedAssets = [
      { rel: appConfig.expo.icon, size: 1024 },
      { rel: appConfig.expo.splash.image, size: 1024 },
      { rel: appConfig.expo.android.adaptiveIcon.foregroundImage, size: 1024 },
      { rel: appConfig.expo.web.favicon, size: 48 },
    ];
    for (const item of expectedAssets) {
      const abs = path.resolve(mobileRoot, item.rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(readPngHeader(abs)).toEqual({ width: item.size, height: item.size, bitDepth: 8, colorType: 6 });
    }

    const { ios, android, splash } = appConfig.expo;
    expect(splash.backgroundColor).toBe("#0A1017");
    expect(ios.supportsTablet).toBe(false);
    expect(ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
    expect(ios.infoPlist.NSFaceIDUsageDescription).toBeTruthy();
    expect(ios.infoPlist.NSCameraUsageDescription).toBeTruthy();
    expect(ios.privacyManifests.NSPrivacyTracking).toBe(false);
    expect(ios.privacyManifests.NSPrivacyTrackingDomains).toEqual([]);
    expect(ios.privacyManifests.NSPrivacyCollectedDataTypes).toEqual([]);
    expect(ios.privacyManifests.NSPrivacyAccessedAPITypes).toEqual([
      { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
      { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp", NSPrivacyAccessedAPITypeReasons: ["C617.1"] },
      { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryDiskSpace", NSPrivacyAccessedAPITypeReasons: ["E174.1"] },
    ]);
    expect(android.adaptiveIcon.backgroundColor).toBe("#0A1017");
    expect(android.permissions).toEqual(expect.arrayContaining(["CAMERA", "USE_BIOMETRIC", "USE_FINGERPRINT"]));

    expect(easConfig.build.development.channel).toBe("development");
    expect(easConfig.build.preview.channel).toBe("preview");
    expect(easConfig.build.production.channel).toBe("production");
    expect(easConfig.submit.production.android).toEqual({ track: "internal", releaseStatus: "draft" });
    expect(easConfig.submit.production.ios).toBeTruthy();
    expect(JSON.stringify(easConfig)).not.toMatch(/sk_|pk_|AKIA|BEGIN PRIVATE KEY/i);
  });

  it("renders VitalNavBar, TodayHeader, YouProfileHeader, WellbeingPulseCard & AccountLanguageSelector at 200% fontScale", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    const routes = ["index", "inbox", "pulse", "you"].map((name) => ({ key: name, name }));

    const view = await render(
      wrap(
        <View>
          <TodayHeader
            displayName="Meera"
            primaryStreak={5}
            isRestDay={false}
            unreadCount={12}
            scrollY={{ value: 0 } as never}
            onOpenProfile={jest.fn()}
            onOpenNotifications={jest.fn()}
            onOpenAccountCentre={jest.fn()}
          />
          <YouProfileHeader
            username="meera"
            displayName="Meera Rao"
            profile={null}
            onOpenAccountCentre={jest.fn()}
            onOpenFollowList={jest.fn()}
            onEditProfile={jest.fn()}
            onShareProfile={jest.fn()}
          />
          <WellbeingPulseCard />
          <AccountLanguageSelector />
          <VitalNavBar state={{ index: 0, routes }} />
        </View>
      )
    );

    const todayTabText = view.getByText("Today");
    expect(todayTabText.props.numberOfLines).toBe(1);
    expect(todayTabText.props.adjustsFontSizeToFit).toBe(true);
    expect(todayTabText.props.maxFontSizeMultiplier).toBe(1.35);

    const orbStyle = StyleSheet.flatten(view.getByLabelText("Open VITA AI Coach").props.style);
    expect(orbStyle.width).toBe(56);
    expect(orbStyle.height).toBe(56);

    const energyChipStyle = StyleSheet.flatten(view.getByTestId("wellbeing-energy-3").props.style);
    expect(energyChipStyle.minWidth).toBeGreaterThanOrEqual(44);
    expect(energyChipStyle.minHeight).toBeGreaterThanOrEqual(44);

    const langChipStyle = StyleSheet.flatten(view.getByTestId("language-option-ta").props.style);
    expect(langChipStyle.minHeight).toBeGreaterThanOrEqual(44);

    await fireEvent.press(view.getByTestId("language-option-ta"));
    await waitFor(() => expect(view.getByText("இன்று")).toBeTruthy());
  });
});
