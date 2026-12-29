import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Fingerprint, Lock } from "lucide-react-native";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import {
  authenticateWithBiometrics,
  getBiometricAppLockPreference,
} from "@/src/lib/sensors/biometricBridge";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface BiometricLockGateProps {
  readonly children: React.ReactNode;
}

function BiometricSessionGate({
  onSignOut,
  children,
}: {
  readonly onSignOut: () => Promise<void>;
  readonly children: React.ReactNode;
}) {
  const { palette } = useTheme();
  const [gateState, setGateState] = useState<"checking" | "unlocked" | "locked">("checking");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const enabled = await getBiometricAppLockPreference().catch(() => false);
      if (!active) return;
      if (!enabled) {
        setGateState("unlocked");
        return;
      }
      setGateState("locked");
      setBusy(true);
      const result = await authenticateWithBiometrics("Unlock VITAL");
      if (!active) return;
      setBusy(false);
      if (result.success) {
        setGateState("unlocked");
        setErrorMsg(null);
      } else {
        setErrorMsg(result.message);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleUnlock(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    const result = await authenticateWithBiometrics("Unlock VITAL");
    setBusy(false);
    if (result.success) {
      setGateState("unlocked");
    } else {
      setErrorMsg(result.message);
    }
  }

  async function handleSignOut(): Promise<void> {
    if (busy) return;
    setBusy(true);
    await onSignOut();
  }

  if (gateState === "unlocked") {
    return <>{children}</>;
  }

  if (gateState === "checking") {
    return (
      <View
        testID="biometric-gate-checking"
        style={[styles.center, { backgroundColor: palette.background }]}
      >
        <ActivityIndicator color={palette.accentLimeText} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaView
      testID="biometric-lock-gate"
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <View style={styles.container}>
        <VitalSurface style={styles.card}>
          <View style={styles.iconRow}>
            <Lock size={22} color={palette.accentLimeText} />
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
              {i18n.t("biometricGate.title")}
            </Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {i18n.t("biometricGate.subtitle")}
          </Text>

          {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

          <VitalButton
            testID="biometric-unlock-btn"
            label={i18n.t("biometricGate.unlockBtn")}
            icon={<Fingerprint size={17} color={palette.accentLimeInk} />}
            loading={busy}
            onPress={() => void handleUnlock()}
          />
          <VitalButton
            testID="biometric-sign-out-btn"
            label={i18n.t("biometricGate.signOutBtn")}
            variant="secondary"
            disabled={busy}
            onPress={() => void handleSignOut()}
          />
        </VitalSurface>
      </View>
    </SafeAreaView>
  );
}

export function BiometricLockGate({ children }: BiometricLockGateProps) {
  const { token, signOut } = useAuth();
  if (!token) {
    return <>{children}</>;
  }
  return (
    <BiometricSessionGate key={token} onSignOut={signOut}>
      {children}
    </BiometricSessionGate>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: "center", padding: SPACING.xxl },
  card: { gap: SPACING.md },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
});
