import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import PrivacyLedgerScreen from "@/app/privacy-ledger";
import SecurityCentreScreen from "@/app/security-centre";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  DPDP_CONSENT_ORDER,
  formatAuthProvider,
  formatConsentLabel,
  formatDeletionReasonCode,
  formatDeletionStatus,
  formatDpdpConsentTitle,
  formatSessionPlatform,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import {
  SAMPLE_7_DPDP_CONSENTS,
  SAMPLE_ACCOUNT_CENTRE,
  SAMPLE_DELETION_CANCELLED,
  SAMPLE_DELETION_CONFIRMED,
  SAMPLE_DELETION_NONE,
  SAMPLE_DELETION_SCHEDULED,
  SAMPLE_DPDP_EXPORT,
  SAMPLE_PASSKEYS,
  SAMPLE_SESSIONS,
  SAMPLE_TOTP_CONFIRM,
  SAMPLE_TOTP_SETUP,
} from "./fixtures/phase9Fixtures";

const mockSignOut = jest.fn().mockResolvedValue(undefined);
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => { cb(); }, [cb]);
  },
}));
jest.mock("@/src/context/AuthContext", () => {
  const actual = jest.requireActual<typeof import("@/src/context/AuthContext")>("@/src/context/AuthContext");
  return {
    ...actual,
    useAuth: () => ({
      userId: "u-1", token: "tok-1", me: { display_name: "Meera Rao" },
      signOut: mockSignOut,
    }),
  };
});

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};
function renderWithProviders(ui: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>{ui}</ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Phase 9 Stage C2-A DPDP Privacy Ledger & Security Centre", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Constants as { executionEnvironment?: ExecutionEnvironment }).executionEnvironment =
      ExecutionEnvironment.StoreClient;
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());

  it("renders all 7 DPDP consents, toggles withdrawal, shares export JSON, and enforces cooling-off + step-up deletion", async () => {
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([...SAMPLE_7_DPDP_CONSENTS]);
    jest.spyOn(vitalClient, "getAccountDeletionStatus").mockResolvedValue(SAMPLE_DELETION_NONE);
    const updateConsentSpy = jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({
      consent_type: "photo_analysis", policy_version: "2025.1", granted: false, revoked_at: "2026-12-29T12:15:00Z",
    });
    const exportSpy = jest.spyOn(vitalClient, "exportMyData").mockResolvedValue(SAMPLE_DPDP_EXPORT);
    const schedSpy = jest.spyOn(vitalClient, "requestAccountDeletion").mockResolvedValue(SAMPLE_DELETION_SCHEDULED);
    const cancelSpy = jest.spyOn(vitalClient, "cancelScheduledDeletion").mockResolvedValue(SAMPLE_DELETION_CANCELLED);
    const deleteSpy = jest.spyOn(vitalClient, "deleteMyAccount").mockResolvedValue(SAMPLE_DELETION_CONFIRMED);

    const view = await renderWithProviders(<PrivacyLedgerScreen />);
    await waitFor(() => expect(view.getByTestId("consent-card-coach_data_sharing")).toBeTruthy());

    for (const ctype of DPDP_CONSENT_ORDER) {
      expect(view.getByTestId(`consent-card-${ctype}`)).toBeTruthy();
      expect(view.getByText(formatDpdpConsentTitle(ctype))).toBeTruthy();
    }

    await fireEvent(view.getByTestId("consent-toggle-photo_analysis"), "valueChange", false);
    await waitFor(() => expect(updateConsentSpy).toHaveBeenCalledWith("photo_analysis", false));
    expect(view.getByTestId("consent-state-photo_analysis").props.accessibilityLabel).toBe("Withdrawn");

    await fireEvent.press(view.getByTestId("privacy-export-generate-btn"));
    await waitFor(() => expect(exportSpy).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("dpdp-export-summary")).toBeTruthy();

    await fireEvent.press(view.getByTestId("privacy-export-share-btn"));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        expect.stringContaining("vital-dpdp-export.json"),
        expect.objectContaining({ mimeType: "application/json" })
      )
    );

    expect(view.getByTestId("deletion-erasure-scope")).toBeTruthy();
    expect(view.getByTestId("deletion-retention-notice")).toBeTruthy();

    await fireEvent.press(view.getByTestId("deletion-schedule-btn"));
    await waitFor(() =>
      expect(view.getByText("Enter your account password or a 2FA code to verify this request.")).toBeTruthy()
    );
    expect(schedSpy).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId("deletion-reason-privacy_preference"));
    await fireEvent.changeText(view.getByTestId("deletion-stepup-password-input"), "StrongPass123!");
    await fireEvent.press(view.getByTestId("deletion-schedule-btn"));
    await waitFor(() =>
      expect(schedSpy).toHaveBeenCalledWith({
        password: "StrongPass123!",
        reason_code: "privacy_preference",
      })
    );
    expect(view.getByTestId("deletion-scheduled-banner")).toBeTruthy();
    expect(view.getByTestId("deletion-status-badge").props.accessibilityLabel).toBe(
      "Scheduled (Cooling-Off Active)"
    );

    await fireEvent.press(view.getByTestId("deletion-cancel-schedule-btn"));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("deletion-status-badge").props.accessibilityLabel).toBe(
      "Cancelled — Account Active"
    );

    await fireEvent.changeText(view.getByTestId("deletion-stepup-password-input"), "StrongPass123!");
    await fireEvent.press(view.getByTestId("deletion-immediate-btn"));
    await fireEvent.press(view.getByTestId("deletion-confirm-immediate-btn"));
    await waitFor(() =>
      expect(deleteSpy).toHaveBeenCalledWith({
        password: "StrongPass123!",
        reason_code: "privacy_preference",
        require_step_up: true,
      })
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("completes TOTP wizard + 8 backup codes + disable step-up, revokes other session, revokes passkey, and toggles biometric lock", async () => {
    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue(SAMPLE_ACCOUNT_CENTRE);
    jest.spyOn(vitalClient, "listActiveSessions").mockResolvedValue([...SAMPLE_SESSIONS]);
    jest.spyOn(vitalClient, "listPasskeys").mockResolvedValue([...SAMPLE_PASSKEYS]);
    const setupSpy = jest.spyOn(vitalClient, "setupTotp").mockResolvedValue(SAMPLE_TOTP_SETUP);
    const confirmSpy = jest.spyOn(vitalClient, "confirmTotp").mockResolvedValue(SAMPLE_TOTP_CONFIRM);
    const regenSpy = jest.spyOn(vitalClient, "regenerateBackupCodes").mockResolvedValue({
      ...SAMPLE_TOTP_CONFIRM,
      backup_codes: [
        "NEW1-1111", "NEW2-2222", "NEW3-3333", "NEW4-4444",
        "NEW5-5555", "NEW6-6666", "NEW7-7777", "NEW8-8888",
      ],
    });
    const disableSpy = jest.spyOn(vitalClient, "disableTotp").mockResolvedValue({ enabled: false, disabled: true });
    const revokeSessSpy = jest.spyOn(vitalClient, "revokeSession").mockResolvedValue({ session_id: "sess-other", revoked: true });
    const revokePkSpy = jest.spyOn(vitalClient, "revokePasskey").mockResolvedValue({ passkey_id: "pk-1", revoked: true });

    const view = await renderWithProviders(<SecurityCentreScreen />);
    await waitFor(() => expect(view.getByTestId("open-totp-setup-btn")).toBeTruthy());

    await fireEvent.press(view.getByTestId("open-totp-setup-btn"));
    await waitFor(() => expect(setupSpy).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("totp-secret-value").props.children).toBe("JBSWY3DPEHPK3PXP");
    expect(view.getByTestId("totp-otpauth-uri").props.children).toContain("otpauth://totp/VITAL");

    await fireEvent.press(view.getByTestId("totp-next-verify-btn"));
    await fireEvent.changeText(view.getByTestId("totp-confirm-code-input"), "654321");
    await fireEvent.press(view.getByTestId("totp-confirm-submit-btn"));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith("654321"));
    expect(view.getByTestId("totp-backup-codes-step")).toBeTruthy();
    for (let i = 0; i < 8; i += 1) {
      expect(view.getByTestId(`totp-backup-code-${i}`)).toBeTruthy();
    }
    await fireEvent.press(view.getByTestId("totp-backup-done-btn"));
    expect(view.getByTestId("totp-enabled-badge").props.accessibilityLabel).toBe("Enabled");

    await fireEvent.press(view.getByTestId("open-totp-regen-btn"));
    await fireEvent.changeText(view.getByTestId("totp-regen-code-input"), "654321");
    await fireEvent.press(view.getByTestId("totp-regen-submit-btn"));
    await waitFor(() => expect(regenSpy).toHaveBeenCalledWith("654321"));
    expect(view.getByTestId("totp-backup-code-0").props.children).toBe("NEW1-1111");
    await fireEvent.press(view.getByTestId("totp-backup-done-btn"));

    await fireEvent.press(view.getByTestId("open-totp-disable-btn"));
    await fireEvent.changeText(view.getByTestId("totp-disable-password-input"), "StrongPass123!");
    await fireEvent.press(view.getByTestId("totp-disable-submit-btn"));
    await waitFor(() => expect(disableSpy).toHaveBeenCalledWith({ password: "StrongPass123!" }));
    expect(view.getByTestId("totp-enabled-badge").props.accessibilityLabel).toBe("Not Enabled");

    expect(view.getByTestId("session-current-badge-sess-current")).toBeTruthy();
    await fireEvent.press(view.getByTestId("revoke-session-btn-sess-other"));
    await waitFor(() => expect(revokeSessSpy).toHaveBeenCalledWith("sess-other"));
    expect(view.queryByTestId("session-row-sess-other")).toBeNull();
    expect(view.getByTestId("session-row-sess-current")).toBeTruthy();

    expect(view.getByTestId("passkey-runtime-disclosure")).toBeTruthy();
    expect(view.getByText(/react-native-passkeys require an EAS Development Build/i)).toBeTruthy();
    await fireEvent.press(view.getByTestId("revoke-passkey-btn-pk-1"));
    await waitFor(() => expect(revokePkSpy).toHaveBeenCalledWith("pk-1"));
    expect(view.queryByTestId("passkey-row-pk-1")).toBeNull();

    expect(view.getByTestId("biometric-masvs-disclosure")).toBeTruthy();
    expect(view.getByText(/advisory device gate/i)).toBeTruthy();
    expect(view.getAllByText(/Expo Go active/i).length).toBeGreaterThanOrEqual(2);
    await fireEvent(view.getByTestId("biometric-lock-toggle"), "valueChange", true);
    await waitFor(() => expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith("vital_biometric_app_lock_enabled", "true")
    );
  });

  it("exposes Phase 9 formatters and en/hi/ta locale key parity cleanly", () => {
    expect(formatConsentLabel("coach_data_sharing")).toBe("Coach Data Sharing (Coach Pass)");
    expect(formatDeletionStatus("scheduled")).toBe("Scheduled (Cooling-Off Active)");
    expect(formatDeletionReasonCode("switching_app")).toBe("Using another app");
    expect(formatSessionPlatform("api")).toBe("API Client");
    expect(formatAuthProvider("apple")).toBe("Sign in with Apple");
    expect(Object.keys(hiLocale.privacyLedger).sort()).toEqual(Object.keys(enLocale.privacyLedger).sort());
    expect(Object.keys(taLocale.privacyLedger).sort()).toEqual(Object.keys(enLocale.privacyLedger).sort());
    expect(Object.keys(hiLocale.securityCentre).sort()).toEqual(Object.keys(enLocale.securityCentre).sort());
    expect(Object.keys(taLocale.securityCentre).sort()).toEqual(Object.keys(enLocale.securityCentre).sort());
  });
});
