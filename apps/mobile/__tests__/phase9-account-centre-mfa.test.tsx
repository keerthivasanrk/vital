import React from "react";
import { Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import AccountCentreScreen from "@/app/account-centre";
import AuthAndSetupScreen from "@/app/auth";
import { BiometricLockGate } from "@/src/components/auth/BiometricLockGate";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { ToastProvider } from "@/src/components/ui/Toast";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import { DARK_PALETTE, LIGHT_PALETTE } from "@/src/theme/tokens";
import { SAMPLE_ACCOUNT_CENTRE } from "./fixtures/phase9Fixtures";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => true }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

const SAFE_METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
const SAMPLE_ME = {
  id: "u-mfa", email: "meera@vital.in", phone: "+919876543210", display_name: "Meera Rao",
  username: "meera", bio: null, fitness_interests: [], highlighted_achievements: [],
  profile_theme: "dark", height_cm: null, biological_sex: null, location_city: null, onboarding_completed: true,
};
const MFA_TOKENS = {
  access_token: "acc-mfa", refresh_token: "ref-mfa", token_type: "bearer", user_id: "u-mfa", role: "user",
};

function wrap(ui: React.ReactElement) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <AuthProvider>
          <ThemeProvider>
            <BottomSheetModalProvider>
              <ToastProvider>{ui}</ToastProvider>
            </BottomSheetModalProvider>
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function GateProbe() {
  const { token, signIn } = useAuth();
  return token ? (
    <BiometricLockGate><Text testID="protected-dashboard">Protected Dashboard</Text></BiometricLockGate>
  ) : (
    <Text testID="signed-out-state" onPress={() => void signIn("meera@vital.in", "Pass1234!")}>Signed Out</Text>
  );
}

describe("Phase 9 Stage C2-B Auth MFA/OTP, BiometricLockGate & AccountCentre", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());

  it("handles MFA challenge sign-in (cancel + verify) without setting tokens prematurely", async () => {
    const loginSpy = jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValue({
      mfa_required: true, mfa_challenge_token: "mfa-tok-9", factors: ["totp", "backup_code"], user_id: "u-mfa", role: "user",
    });
    const verifyMfaSpy = jest.spyOn(vitalClient, "verifyMfaLogin").mockResolvedValue(MFA_TOKENS);
    jest.spyOn(vitalClient, "getMe").mockResolvedValue(SAMPLE_ME);

    const view = await render(wrap(<AuthAndSetupScreen />));
    await fireEvent.press(view.getByText("Sign In"));
    expect(view.queryByText(/Continue with Google|Continue with Apple/i)).toBeNull();

    await fireEvent.changeText(view.getByTestId("auth-email-input"), "meera@vital.in");
    await fireEvent.changeText(view.getByTestId("auth-password-input"), "StrongPass123!");
    await fireEvent.press(view.getByTestId("auth-submit-btn"));

    await waitFor(() => expect(view.getByTestId("auth-mfa-challenge-panel")).toBeTruthy());
    expect(loginSpy).toHaveBeenCalledWith({ email: "meera@vital.in", password: "StrongPass123!" });
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith("vital_refresh_token", "ref-mfa");

    await fireEvent.press(view.getByTestId("auth-mfa-cancel-btn"));
    expect(view.queryByTestId("auth-mfa-challenge-panel")).toBeNull();

    await fireEvent.press(view.getByTestId("auth-submit-btn"));
    await waitFor(() => expect(view.getByTestId("auth-mfa-code-input")).toBeTruthy());
    await fireEvent.changeText(view.getByTestId("auth-mfa-code-input"), "654321");
    await fireEvent.press(view.getByTestId("auth-mfa-submit-btn"));

    await waitFor(() => expect(verifyMfaSpy).toHaveBeenCalledWith({ mfa_challenge_token: "mfa-tok-9", code: "654321" }));
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith("vital_refresh_token", "ref-mfa"));
  });

  it("supports OTP request/verify and renders sandbox preview badge only when provided", async () => {
    const reqOtpSpy = jest
      .spyOn(vitalClient, "requestOtpChallenge")
      .mockResolvedValueOnce({ challenge_id: "otp-ch-1", channel: "phone", masked_target: "***3210", expires_in_seconds: 600 })
      .mockResolvedValueOnce({
        challenge_id: "otp-ch-2", channel: "phone", masked_target: "***3210", expires_in_seconds: 600, sandbox_code_preview: "482910",
      });
    const verifyOtpSpy = jest.spyOn(vitalClient, "verifyOtpChallenge").mockResolvedValue({ ...MFA_TOKENS, access_token: "acc-otp", refresh_token: "ref-otp" });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue(SAMPLE_ME);

    const view = await render(wrap(<AuthAndSetupScreen />));
    await fireEvent.press(view.getByText("Sign In"));
    await fireEvent.press(view.getByTestId("auth-otp-mode-btn"));
    await fireEvent.press(view.getByTestId("otp-channel-phone"));
    await fireEvent.changeText(view.getByTestId("otp-identifier-input"), "+919876543210");
    await fireEvent.press(view.getByTestId("otp-request-btn"));

    await waitFor(() => expect(view.getByTestId("otp-sent-target")).toBeTruthy());
    expect(reqOtpSpy).toHaveBeenCalledWith({ channel: "phone", identifier: "+919876543210", purpose: "login" });
    expect(view.queryByTestId("otp-sandbox-preview-badge")).toBeNull();

    await fireEvent.press(view.getByTestId("otp-resend-btn"));
    await waitFor(() => expect(view.getByTestId("otp-sandbox-preview-badge")).toBeTruthy());
    expect(view.getByText(/482910/)).toBeTruthy();

    await fireEvent.changeText(view.getByTestId("otp-code-input"), "482910");
    await fireEvent.press(view.getByTestId("otp-verify-submit-btn"));
    await waitFor(() => expect(verifyOtpSpy).toHaveBeenCalledWith({ challenge_id: "otp-ch-2", code: "482910" }));
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith("vital_refresh_token", "ref-otp"));
  });

  it("bypasses BiometricLockGate when off, and enforces unlock or Sign Out Instead when enabled", async () => {
    jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValue({ ...MFA_TOKENS, access_token: "acc-bio", refresh_token: "ref-bio" });
    jest.spyOn(vitalClient, "getMe").mockResolvedValue(SAMPLE_ME);
    jest.spyOn(vitalClient, "logout").mockResolvedValue();

    const offView = await render(wrap(<GateProbe />));
    await fireEvent.press(offView.getByTestId("signed-out-state"));
    await waitFor(() => expect(offView.getByTestId("protected-dashboard")).toBeTruthy());
    expect(LocalAuthentication.authenticateAsync).not.toHaveBeenCalled();
    await offView.unmount();

    jest.spyOn(SecureStore, "getItemAsync").mockImplementation(async (k) => (k === "vital_biometric_app_lock_enabled" ? "true" : null));
    const bioSpy = jest
      .spyOn(LocalAuthentication, "authenticateAsync")
      .mockResolvedValueOnce({ success: false, error: "user_cancel" })
      .mockResolvedValueOnce({ success: true });

    const lockView = await render(wrap(<GateProbe />));
    await fireEvent.press(lockView.getByTestId("signed-out-state"));
    await waitFor(() => expect(lockView.getByTestId("biometric-lock-gate")).toBeTruthy());
    expect(lockView.queryByTestId("protected-dashboard")).toBeNull();
    expect(lockView.getByText("Biometric verification was cancelled.")).toBeTruthy();

    await fireEvent.press(lockView.getByTestId("biometric-unlock-btn"));
    await waitFor(() => expect(lockView.getByTestId("protected-dashboard")).toBeTruthy());
    expect(bioSpy).toHaveBeenCalledTimes(2);
    await lockView.unmount();

    bioSpy.mockResolvedValueOnce({ success: false, error: "user_cancel" });
    const escapeView = await render(wrap(<GateProbe />));
    await fireEvent.press(escapeView.getByTestId("signed-out-state"));
    await waitFor(() => expect(escapeView.getByTestId("biometric-sign-out-btn")).toBeTruthy());
    await fireEvent.press(escapeView.getByTestId("biometric-sign-out-btn"));
    await waitFor(() => expect(escapeView.getByTestId("signed-out-state")).toBeTruthy());
  });

  it("links AccountCentre to /security-centre and /privacy-ledger with zero bare 2FA switch & valid contrast", async () => {
    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue({
      ...SAMPLE_ACCOUNT_CENTRE,
      settings: { ...SAMPLE_ACCOUNT_CENTRE.settings, two_factor_enabled: true },
      security: { active_sessions_count: 3, sessions: [] },
    });
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue({ plan_code: "free", price_inr: 0, status: "active" });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([{ consent_type: "health_data_processing", policy_version: "2025.1", granted: false }]);
    const consentSpy = jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({ consent_type: "health_data_processing", policy_version: "2025.1", granted: true });

    const view = await render(wrap(<AccountCentreScreen />));
    await waitFor(() => expect(view.getByTestId("account-security-centre-row")).toBeTruthy());

    expect(view.queryByLabelText("Two-Factor Authentication")).toBeNull();
    expect(view.getByText("Two-Factor Auth (TOTP), Passkeys & Sessions")).toBeTruthy();
    expect(view.getByText("2FA Enabled · 3 active")).toBeTruthy();
    expect(view.getByText("DPDP Consent Ledger & Privacy Controls")).toBeTruthy();

    await fireEvent.press(view.getByTestId("account-security-centre-row"));
    await fireEvent.press(view.getByTestId("account-privacy-ledger-row"));
    expect(mockPush).toHaveBeenCalledWith("/security-centre");
    expect(mockPush).toHaveBeenCalledWith("/privacy-ledger");

    await fireEvent(view.getByLabelText("Health Data Processing (DPDP)"), "valueChange", true);
    await waitFor(() => expect(consentSpy).toHaveBeenCalledWith("health_data_processing", true));
    expect(getSwitchColors(DARK_PALETTE).trackColor.false).not.toBe(DARK_PALETTE.surface);
    expect(getSwitchColors(LIGHT_PALETTE).trackColor.false).not.toBe(LIGHT_PALETTE.surface);

    for (const ns of ["auth", "biometricGate", "accountCentre"] as const) {
      expect(Object.keys(hiLocale[ns]).sort()).toEqual(Object.keys(enLocale[ns]).sort());
      expect(Object.keys(taLocale[ns]).sort()).toEqual(Object.keys(enLocale[ns]).sort());
    }
  });
});
