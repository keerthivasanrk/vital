import { useCallback, useState } from "react";
import type { TotpModalMode } from "@/src/components/account/TotpSetupModal";
import { type ActiveSessionItem, type PasskeyItem, vitalClient } from "@/src/lib/api";
import {
  authenticateWithBiometrics,
  type BiometricHardwareStatus,
  getBiometricAppLockPreference,
  getBiometricHardwareStatus,
  getPasskeyCapabilityStatus,
  setBiometricAppLockPreference,
} from "@/src/lib/sensors/biometricBridge";

export function useSecurityCentreState() {
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [totpModalVisible, setTotpModalVisible] = useState(false);
  const [totpModalMode, setTotpModalMode] = useState<TotpModalMode>("setup");
  const [sessions, setSessions] = useState<readonly ActiveSessionItem[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingAllSessions, setRevokingAllSessions] = useState(false);
  const [passkeys, setPasskeys] = useState<readonly PasskeyItem[]>([]);
  const [revokingPasskeyId, setRevokingPasskeyId] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<BiometricHardwareStatus | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const passkeyCapability = getPasskeyCapabilityStatus();

  const loadSecurity = useCallback(async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const [ac, activeSessions, pkList, bioHw, bioPref] = await Promise.all([
        vitalClient.getAccountCentre(),
        vitalClient.listActiveSessions(),
        vitalClient.listPasskeys(),
        getBiometricHardwareStatus(),
        getBiometricAppLockPreference(),
      ]);
      setTwoFactorEnabled(Boolean(ac.settings.two_factor_enabled));
      setSessions(activeSessions);
      setPasskeys(pkList);
      setBiometricStatus(bioHw);
      setBiometricEnabled(bioPref);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Security Centre.");
    } finally {
      setLoading(false);
    }
  }, []);

  function openTotpModal(mode: TotpModalMode): void {
    setTotpModalMode(mode);
    setTotpModalVisible(true);
  }

  async function handleTotpChanged(enabled: boolean): Promise<void> {
    setTwoFactorEnabled(enabled);
    setStatusMsg(
      enabled
        ? "Two-factor authentication is now enabled."
        : "Two-factor authentication has been disabled."
    );
  }

  async function handleRevokeSession(sessionId: string): Promise<void> {
    if (revokingSessionId) return;
    setRevokingSessionId(sessionId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await vitalClient.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMsg("Session revoked. This device remains signed in.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not revoke session.");
    } finally {
      setRevokingSessionId(null);
    }
  }

  async function handleSignOutOtherDevices(): Promise<void> {
    if (revokingAllSessions) return;
    const others = sessions.filter((s) => !s.is_current);
    if (others.length === 0) return;
    setRevokingAllSessions(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await Promise.all(others.map((s) => vitalClient.revokeSession(s.id)));
      setSessions((prev) => prev.filter((s) => s.is_current));
      setStatusMsg("Signed out all other devices.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not sign out other devices.");
    } finally {
      setRevokingAllSessions(false);
    }
  }

  async function handleRevokePasskey(passkeyId: string): Promise<void> {
    if (revokingPasskeyId) return;
    setRevokingPasskeyId(passkeyId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await vitalClient.revokePasskey(passkeyId);
      setPasskeys((prev) => prev.filter((pk) => pk.id !== passkeyId));
      setStatusMsg("Passkey removed from your account.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not revoke passkey.");
    } finally {
      setRevokingPasskeyId(null);
    }
  }

  function handleAttemptPasskeyRegister(): void {
    setErrorMsg(null);
    setStatusMsg(passkeyCapability.disclosure);
  }

  async function handleToggleBiometric(next: boolean): Promise<void> {
    if (biometricBusy) return;
    setBiometricBusy(true);
    setBiometricError(null);
    setStatusMsg(null);
    try {
      const auth = await authenticateWithBiometrics(
        next ? "Confirm identity to enable Biometric App Lock" : "Confirm identity to disable Biometric App Lock"
      );
      if (!auth.success) {
        setBiometricError(auth.message);
        return;
      }
      await setBiometricAppLockPreference(next);
      setBiometricEnabled(next);
      setStatusMsg(
        next
          ? "Biometric App Lock enabled for this device."
          : "Biometric App Lock disabled."
      );
    } finally {
      setBiometricBusy(false);
    }
  }

  return {
    twoFactorEnabled, totpModalVisible, setTotpModalVisible, totpModalMode, sessions,
    revokingSessionId, revokingAllSessions, passkeys, revokingPasskeyId, passkeyCapability,
    biometricStatus, biometricEnabled, biometricBusy, biometricError, loading, statusMsg,
    errorMsg, loadSecurity, openTotpModal, handleTotpChanged, handleRevokeSession,
    handleSignOutOtherDevices, handleRevokePasskey, handleAttemptPasskeyRegister,
    handleToggleBiometric,
  };
}
