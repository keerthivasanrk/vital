import React, { useCallback } from "react";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { TodayCommunityCard } from "@/src/components/today/TodayCommunityCard";
import { TodayHeroCard } from "@/src/components/today/TodayHeroCard";
import { TodayMissionsCard } from "@/src/components/today/TodayMissionsCard";
import { TodaySheets } from "@/src/components/today/TodaySheets";
import { TodaySummaryCards } from "@/src/components/today/TodaySummaryCards";
import { useTodayState } from "@/src/components/today/useTodayState";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { useTabContentPadding } from "@/src/lib/layout";
import { resolveMissionVerifyActivityType } from "@/src/lib/schedule";
import { SPACING } from "@/src/theme/tokens";

export default function TodayScreen() {
  const router = useRouter();
  const { displayName } = useAuth();
  const { palette } = useTheme();
  const tabContentPadding = useTabContentPadding();
  const state = useTodayState();
  const { loadToday } = state;

  useFocusEffect(
    useCallback(() => {
      void loadToday();
    }, [loadToday])
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={state.refreshToday}
            tintColor={palette.accentLimeText}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <TodayHeroCard
          displayName={displayName}
          notificationsCount={state.notifications.length}
          gamif={state.gamif}
          primaryStreak={state.primaryStreak}
          loading={state.loading}
          isRestDay={state.isRestDay}
          momentumPct={state.momentumPct}
          completedCount={state.completedCount}
          scheduleCount={state.schedule.length}
          queuedEvidenceCount={state.queuedEvidence.length}
          syncingQueue={state.syncingQueue}
          error={state.error}
          onRetryLoad={() => void state.loadToday()}
          onOpenNotifications={() => state.setShowNotifications(true)}
          onOpenAccountCentre={() => router.push("/account-centre")}
          onSyncOfflineQueue={() => void state.syncOfflineQueue()}
          onOpenMomentumInfo={() => state.setShowMomentumInfo(true)}
        />

        <TodaySummaryCards
          nutrition={state.nutrition}
          hydration={state.hydration}
          workout={state.workout}
          loggingWaterMl={state.loggingWaterMl}
          onQuickLogWater={(ml) => void state.handleQuickHydration(ml)}
        />

        <TodayMissionsCard
          schedule={state.schedule}
          showAllMissions={state.showAllMissions}
          onToggleShowAll={() => state.setShowAllMissions((prev) => !prev)}
          showDoneMissions={state.showDoneMissions}
          onToggleShowDone={() => state.setShowDoneMissions((prev) => !prev)}
          completingItemId={state.completingItemId}
          onAdapt={state.setRescheduleTarget}
          onMarkDone={(target) => void state.handleMarkDone(target)}
          onOpenTrain={() => router.push("/train")}
          onVerify={(target) =>
            router.push({
              pathname: "/camera-verify",
              params: { activityType: resolveMissionVerifyActivityType(target) },
            })
          }
        />

        <TodayCommunityCard
          challenges={state.challenges}
          feedMoves={state.feedMoves}
          onOpenBattles={() => router.push("/battles")}
          onOpenPulse={() => router.push("/(tabs)/pulse")}
          onCheerPost={(postId) => void state.handleCheerPost(postId)}
        />
      </ScrollView>

      <TodaySheets
        showMomentumInfo={state.showMomentumInfo}
        onCloseMomentumInfo={() => state.setShowMomentumInfo(false)}
        rescheduleTarget={state.rescheduleTarget}
        onCloseReschedule={() => state.setRescheduleTarget(null)}
        onApplyReschedule={(action) => void state.handleAdapt(action)}
        showNotifications={state.showNotifications}
        onCloseNotifications={() => state.setShowNotifications(false)}
        notifications={state.notifications}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.xl },
});
