import React, { useCallback } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, Lock } from "lucide-react-native";
import { AccountExportDeletionCard } from "@/src/components/account/AccountExportDeletionCard";
import { ConsentLedgerCards } from "@/src/components/account/ConsentLedgerCards";
import { usePrivacyLedgerState } from "@/src/components/account/usePrivacyLedgerState";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function PrivacyLedgerScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { t } = useLocale();
  const state = usePrivacyLedgerState();
  const { loadLedger } = state;

  useFocusEffect(
    useCallback(() => {
      void loadLedger();
    }, [loadLedger])
  );

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <View style={styles.header}>
        <IconButton
          testID="privacy-ledger-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
            {t("privacyLedger.title")}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {t("privacyLedger.subtitle")}
          </Text>
        </View>
        <VitalButton
          testID="privacy-ledger-security-link"
          label="Security"
          variant="secondary"
          compact
          icon={<Lock size={14} color={palette.accentCyan} />}
          onPress={() => router.push("/security-centre")}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {state.errorMsg ? (
          <ErrorBanner message={state.errorMsg} onRetry={() => void loadLedger()} />
        ) : null}

        {state.statusMsg ? (
          <Banner testID="privacy-ledger-status-banner" tone="info" message={state.statusMsg} />
        ) : null}

        {state.loading && state.consents.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : (
          <>
            <ConsentLedgerCards
              consents={state.consents}
              updatingType={state.updatingConsent}
              onToggleConsent={(ctype, granted) => void state.toggleConsent(ctype, granted)}
            />

            <AccountExportDeletionCard
              exportJob={state.exportJob}
              exporting={state.exporting}
              sharingExport={state.sharingExport}
              onGenerateExport={() => void state.handleGenerateExport()}
              onShareExport={() => void state.handleShareExport()}
              deletionStatus={state.deletionStatus}
              reasonCode={state.reasonCode}
              onSelectReasonCode={state.setReasonCode}
              stepUpPassword={state.stepUpPassword}
              onChangeStepUpPassword={state.setStepUpPassword}
              stepUpCode={state.stepUpCode}
              onChangeStepUpCode={state.setStepUpCode}
              stepUpError={state.stepUpError}
              busyDeletionAction={state.busyDeletionAction}
              onScheduleDeletion={() => void state.handleScheduleDeletion()}
              onCancelScheduledDeletion={() => void state.handleCancelScheduledDeletion()}
              onConfirmImmediateDeletion={() => void state.handleConfirmImmediateDeletion()}
            />
          </>
        )}
      </ScrollView>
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
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
