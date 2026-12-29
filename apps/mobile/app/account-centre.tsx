import React, { useCallback } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { AccountCentreSheets } from "@/src/components/account/AccountCentreSheets";
import { AccountSettingsSections } from "@/src/components/account/AccountSettingsSections";
import { useAccountCentreState } from "@/src/components/account/useAccountCentreState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function AccountCentreScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const router = useRouter();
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

      <AccountSettingsSections
        themeMode={state.themeMode}
        onSelectThemeMode={state.selectThemeMode}
        reducedMotion={state.reducedMotion}
        onToggleReducedMotion={state.toggleReducedMotion}
        hapticsEnabled={state.hapticsEnabled}
        onToggleHaptics={state.toggleHaptics}
        noNumbersMode={state.noNumbersMode}
        onToggleNoNumbersMode={state.toggleNoNumbersMode}
        hideWeightTrends={state.hideWeightTrends}
        onToggleHideWeightTrends={state.toggleHideWeightTrends}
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
        defaultPostVisibility={state.defaultPostVisibility}
        onSelectDefaultPostVisibility={state.selectPostVisibility}
        allowMessagesFrom={state.allowMessagesFrom}
        onSelectAllowMessagesFrom={state.selectAllowMessagesFrom}
        onOpenModerationStatus={() => router.push("/moderation-status")}
        twoFA={state.twoFA}
        activeSessions={state.activeSessions}
        subPlan={state.subPlan}
        healthConsent={state.healthConsent}
        onOpenSecurityCentre={() => router.push("/security-centre")}
        onOpenPrivacyLedger={() => router.push("/privacy-ledger")}
        onToggleHealthConsent={(v) => void state.toggleHealthConsent(v)}
        onOpenPassword={() => {
          state.setPwdError(null);
          state.setShowPwdSheet(true);
        }}
        onLogoutAllSessions={() => void state.handleLogoutAllSessions()}
        onHealthInfo={() =>
          state.setStatusMsg("Health permissions are requested only when connecting sensors.")
        }
        quietHoursLabel={state.quietHoursLabel}
        onOpenNotifications={() => router.push("/notifications")}
        onOpenWidgets={() => router.push("/widgets-preview")}
        onOpenRefs={() => router.push("/scientific-references")}
        onOpenPlans={() => router.push("/plans")}
        onOpenCoaches={() => router.push("/coaches")}
        onOpenCoachHub={() => router.push("/coach-hub")}
        onExportData={() => void state.handleExportData()}
        onSignOut={() => void state.signOut()}
        onOpenDeleteConfirm={() => {
          state.setDeleteError(null);
          state.setShowDeleteConfirm(true);
        }}
        onOpenDevGallery={__DEV__ ? () => router.push("/dev-gallery") : undefined}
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
});
