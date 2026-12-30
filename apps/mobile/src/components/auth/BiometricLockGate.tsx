import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, type AppStateStatus, StyleSheet, Text, View } from "react-native";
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
  const mountedRef = useRef(true);
  const authenticatingRef = useRef(false);
  const wasBackgroundedRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>(
    AppState.currentState === "background" || AppState.currentState === "inactive"
      ? AppState.currentState
      : "active"
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const promptBiometricUnlock = useCallback(async () => {
    if (authenticatingRef.current) return;
    authenticatingRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await authenticateWithBiometrics("Unlock VITAL");
      if (!mountedRef.current) return;
      if (result.success) {
        setGateState("unlocked");
        setErrorMsg(null);
      } else {
        setErrorMsg(result.message);
      }
    } finally {
      authenticatingRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const enabled = await getBiometricAppLockPreference().catch(() => false);
      if (!active || !mountedRef.current) return;
      if (!enabled) {
        setGateState("unlocked");
        return;
      }
      setGateState("locked");
      await promptBiometricUnlock();
    })();
    return () => {
      active = false;
    };
  }, [promptBiometricUnlock]);

  useEffect(() => {
    if (typeof AppState?.addEventListener !== "function") return;
    let subscription: { remove?: () => void } | undefined;
    try {
      subscription = AppState.addEventListener("change", (nextState) => {
        const prevState = appStateRef.current;
        appStateRef.current = nextState;
        if (nextState === "background" && !authenticatingRef.current) {
          wasBackgroundedRef.current = true;
          return;
        }
        const returningFromBackground =
          nextState === "active" &&
          (wasBackgroundedRef.current || prevState === "background");
        if (nextState === "active") {
          wasBackgroundedRef.current = false;
        }
        if (!returningFromBackground || authenticatingRef.current) {
          return;
        }
        void (async () => {
          const enabled = await getBiometricAppLockPreference().catch(() => false);
          if (!mountedRef.current || !enabled || authenticatingRef.current) return;
          setGateState("locked");
          setErrorMsg(null);
          await promptBiometricUnlock();
        })();
      });
    } catch {
      return;
    }
    return () => {
      subscription?.remove?.();
    };
  }, [promptBiometricUnlock]);

  async function handleUnlock(): Promise<void> {
    if (busy) return;
    await promptBiometricUnlock();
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
            <Text style={[TYPE.h2, styles.titleText, { color: palette.textPrimary }]}>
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
  iconRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
  titleText: { flexShrink: 1 },
});
