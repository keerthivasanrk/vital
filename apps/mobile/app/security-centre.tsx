import React, { useCallback } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, KeyRound, ShieldCheck, ShieldOff } from "lucide-react-native";
import { PasskeysPanel } from "@/src/components/account/PasskeysPanel";
import { SessionsListSection } from "@/src/components/account/SessionsListSection";
import { TotpSetupModal } from "@/src/components/account/TotpSetupModal";
import { useSecurityCentreState } from "@/src/components/account/useSecurityCentreState";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function SecurityCentreScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const state = useSecurityCentreState();
  const { loadSecurity } = state;

  useFocusEffect(
    useCallback(() => {
      void loadSecurity();
    }, [loadSecurity])
  );

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <View style={styles.header}>
        <IconButton
          testID="security-centre-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
            {i18n.t("securityCentre.title")}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("securityCentre.subtitle")}
          </Text>
        </View>
        <VitalButton
          testID="security-centre-privacy-link"
          label="Privacy"
          variant="secondary"
          compact
          onPress={() => router.push("/privacy-ledger")}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {state.errorMsg ? (
          <ErrorBanner message={state.errorMsg} onRetry={() => void loadSecurity()} />
        ) : null}

        {state.statusMsg ? (
          <Banner testID="security-centre-status-banner" tone="info" message={state.statusMsg} />
        ) : null}

        {state.loading && state.sessions.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : (
          <>
            <VitalSurface testID="totp-status-card" style={styles.card}>
              <View style={styles.titleRow}>
                <ShieldCheck
                  size={18}
                  color={state.twoFactorEnabled ? palette.accentLimeText : palette.accentCyan}
                />
                <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
                  {i18n.t("securityCentre.totpTitle")}
                </Text>
                <Badge
                  testID="totp-enabled-badge"
                  tone={state.twoFactorEnabled ? "success" : "neutral"}
                  label={state.twoFactorEnabled ? "Enabled" : "Not Enabled"}
                />
              </View>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                {i18n.t("securityCentre.totpSubtitle")}
              </Text>

              {!state.twoFactorEnabled ? (
                <VitalButton
                  testID="open-totp-setup-btn"
                  label={i18n.t("securityCentre.setupTotpBtn")}
                  icon={<KeyRound size={15} color={palette.accentLimeInk} />}
                  onPress={() => state.openTotpModal("setup")}
                />
              ) : (
                <View style={styles.btnStack}>
                  <VitalButton
                    testID="open-totp-regen-btn"
                    label={i18n.t("securityCentre.regenBackupBtn")}
                    variant="secondary"
                    icon={<KeyRound size={15} color={palette.textPrimary} />}
                    onPress={() => state.openTotpModal("regenerate")}
                  />
                  <VitalButton
                    testID="open-totp-disable-btn"
                    label={i18n.t("securityCentre.disableTotpBtn")}
                    variant="danger"
                    icon={<ShieldOff size={15} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
                    onPress={() => state.openTotpModal("disable")}
                  />
                </View>
              )}
            </VitalSurface>

            <SessionsListSection
              sessions={state.sessions}
              revokingId={state.revokingSessionId}
              revokingAll={state.revokingAllSessions}
              onRevokeSession={(id) => void state.handleRevokeSession(id)}
              onSignOutOtherDevices={() => void state.handleSignOutOtherDevices()}
            />

            <PasskeysPanel
              passkeys={state.passkeys}
              revokingPasskeyId={state.revokingPasskeyId}
              onRevokePasskey={(id) => void state.handleRevokePasskey(id)}
              onAttemptPasskeyRegister={state.handleAttemptPasskeyRegister}
              passkeyCapability={state.passkeyCapability}
              biometricStatus={state.biometricStatus}
              biometricEnabled={state.biometricEnabled}
              biometricBusy={state.biometricBusy}
              biometricError={state.biometricError}
              onToggleBiometric={(next) => void state.handleToggleBiometric(next)}
            />
          </>
        )}
      </ScrollView>

      <TotpSetupModal
        visible={state.totpModalVisible}
        mode={state.totpModalMode}
        onClose={() => state.setTotpModalVisible(false)}
        onTotpChanged={state.handleTotpChanged}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  headerText: { flex: 1, gap: 2 },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.lg, paddingBottom: 40 },
  card: { gap: SPACING.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  btnStack: { gap: SPACING.sm },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
