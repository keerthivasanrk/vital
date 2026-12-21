import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Palette } from "lucide-react-native";
import { AccountCentreSheets } from "@/src/components/account/AccountCentreSheets";
import { AccountSettingsSections } from "@/src/components/account/AccountSettingsSections";
import { useAccountCentreState } from "@/src/components/account/useAccountCentreState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatThemeMode } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const THEME_MODES = ["system", "dark", "light"] as const;

export default function AccountCentreScreen() {
  const insets = useSafeAreaInsets();
  const { palette, modePreference, setModePreference, reducedMotion, setReducedMotionOverride } =
    useTheme();
  const state = useAccountCentreState();
  const { loadAccount } = state;

  useFocusEffect(
    useCallback(() => {
      void loadAccount();
    }, [loadAccount])
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {state.errorMsg ? (
        <ErrorBanner message={state.errorMsg} onRetry={state.loadAccount} />
      ) : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.success }]}>{state.statusMsg}</Text>
      ) : null}

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        APPEARANCE &amp; ACCESSIBILITY
      </Text>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.sectionTitleRow}>
          <Palette size={17} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Theme</Text>
        </View>
        <View style={styles.chipRow}>
          {THEME_MODES.map((m) => {
            const active = modePreference === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Set theme to ${formatThemeMode(m)}`}
                onPress={() => {
                  setModePreference(m);
                  void state.updateSetting({ theme_preference: m });
                }}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatThemeMode(m)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <SettingsRow
          title="Reduced Motion"
          subtitle="Minimize non-essential transitions"
          switchValue={reducedMotion}
          onSwitchChange={(v) => {
            setReducedMotionOverride(v);
            void state.updateSetting({ reduced_motion: v });
          }}
        />
      </VitalSurface>

      <AccountSettingsSections
        privateAcct={state.privateAcct}
        onTogglePrivateAcct={(v) => {
          state.setPrivateAcct(v);
          void state.updateSetting({ is_private_account: v });
        }}
        leaderboards={state.leaderboards}
        onToggleLeaderboards={(v) => {
          state.setLeaderboards(v);
          void state.updateSetting({ show_on_leaderboards: v });
        }}
        twoFA={state.twoFA}
        onToggleTwoFA={(v) => {
          state.setTwoFA(v);
          void state.updateSetting({ two_factor_enabled: v });
        }}
        activeSessions={state.activeSessions}
        subPlan={state.subPlan}
        healthConsent={state.healthConsent}
        onToggleHealthConsent={(v) => void state.toggleHealthConsent(v)}
        onOpenPassword={() => {
          state.setPwdError(null);
          state.setShowPwdSheet(true);
        }}
        onLogoutAllSessions={() => void state.handleLogoutAllSessions()}
        onHealthInfo={() =>
          state.setStatusMsg("Health permissions are requested only when connecting sensors.")
        }
        onNotificationsInfo={() => state.setStatusMsg("Quiet hours active from 22:30 to 07:00.")}
        onOpenRefs={() => state.setShowRefs(true)}
        onSubscriptionInfo={() =>
          state.setStatusMsg("Manage subscriptions via Google Play / Apple IAP / Razorpay.")
        }
        onExportData={() => void state.handleExportData()}
        onSignOut={() => void state.signOut()}
        onOpenDeleteConfirm={() => {
          state.setDeleteError(null);
          state.setShowDeleteConfirm(true);
        }}
      />

      {state.exportSummary ? (
        <VitalSurface elevated style={{ gap: 6 }}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>
            DPDP DATA EXPORT SUMMARY · JOB {state.exportSummary.jobId.slice(0, 8)}
          </Text>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {state.exportSummary.displayName ?? "Athlete"} ({state.exportSummary.country ?? "IN"})
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Measurements: {formatNumber(state.exportSummary.measurementsCount)} · Meals:{" "}
            {formatNumber(state.exportSummary.mealsCount)} · Workouts:{" "}
            {formatNumber(state.exportSummary.workoutsCount)} · XP Transactions:{" "}
            {formatNumber(state.exportSummary.xpTransactionsCount)}
          </Text>
        </VitalSurface>
      ) : null}

      <AccountCentreSheets
        showRefs={state.showRefs}
        onCloseRefs={() => state.setShowRefs(false)}
        refs={state.refs}
        onReloadRefs={() => void state.loadAccount()}
        showPwdSheet={state.showPwdSheet}
        onClosePwdSheet={() => state.setShowPwdSheet(false)}
        curPwd={state.curPwd}
        onChangeCurPwd={state.setCurPwd}
        newPwd={state.newPwd}
        onChangeNewPwd={state.setNewPwd}
        pwdError={state.pwdError}
        updatingPwd={state.updatingPwd}
        onUpdatePassword={() => void state.handleUpdatePassword()}
        showDeleteConfirm={state.showDeleteConfirm}
        onCloseDeleteConfirm={() => state.setShowDeleteConfirm(false)}
        deleting={state.deleting}
        deleteError={state.deleteError}
        onConfirmDelete={() => void state.confirmDeleteAccount()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
