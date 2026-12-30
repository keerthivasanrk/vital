import React, { useCallback } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { RestPlannedDayCard } from "@/src/components/rest/RestPlannedDayCard";
import { RestProtocolsCard } from "@/src/components/rest/RestProtocolsCard";
import { RestReadinessCard } from "@/src/components/rest/RestReadinessCard";
import { RestReadinessSheet } from "@/src/components/rest/RestReadinessSheet";
import { RestSleepCard } from "@/src/components/rest/RestSleepCard";
import { RestSleepSheet } from "@/src/components/rest/RestSleepSheet";
import { useRestState } from "@/src/components/rest/useRestState";
import { WellbeingPulseCard } from "@/src/components/rest/WellbeingPulseCard";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function RestScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { t } = useLocale();
  const state = useRestState();
  const { loadRest } = state;

  useFocusEffect(
    useCallback(() => {
      void loadRest();
    }, [loadRest])
  );

  if (state.loading && !state.overview) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.accentAI} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom + 24, 40) }]}
    >
      {state.errorMsg ? (
        <ErrorBanner message={state.errorMsg} onRetry={() => void loadRest()} />
      ) : null}

      <RestReadinessCard
        readiness={state.overview?.today_readiness ?? null}
        onOpenCheckin={() => state.setReadinessSheetOpen(true)}
      />

      <RestSleepCard
        summary={state.overview?.sleep_summary ?? null}
        logs={state.overview?.recent_sleep_logs ?? []}
        onOpenLogSleep={() => state.setSleepSheetOpen(true)}
      />

      <RestProtocolsCard
        protocols={state.protocols}
        recentSessions={state.overview?.recent_recovery_sessions ?? []}
        busy={state.submitting}
        onCompleteProtocol={(payload) => void state.completeProtocolSession(payload)}
      />

      <RestPlannedDayCard
        isPlannedRecoveryDay={Boolean(state.overview?.is_planned_recovery_day)}
        graceDaysRemaining={state.overview?.recovery_grace_days_remaining ?? 2}
        busy={state.submitting}
        onActivatePlannedDay={() => void state.activatePlannedRecovery()}
      />

      <WellbeingPulseCard />

      <Text style={[TYPE.caption, { color: palette.textMuted, textAlign: "center" }]}>
        {t("rest.wellbeingFooterDisclaimer")}
      </Text>

      <RestReadinessSheet
        visible={state.readinessSheetOpen}
        busy={state.submitting}
        initialSleepHours={state.overview?.recent_sleep_logs[0]?.duration_hours ?? 7.5}
        onClose={() => state.setReadinessSheetOpen(false)}
        onSubmit={(payload) => void state.submitReadiness(payload)}
      />

      <RestSleepSheet
        visible={state.sleepSheetOpen}
        busy={state.submitting}
        onClose={() => state.setSleepSheetOpen(false)}
        onSubmit={(payload) => void state.submitSleep(payload)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
