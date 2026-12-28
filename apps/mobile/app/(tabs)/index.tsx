import React, { useCallback } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useFocusEffect, useRouter } from "expo-router";
import { TodayDailyDropCard } from "@/src/components/gamification/TodayDailyDropCard";
import { TodayCommunityCard } from "@/src/components/today/TodayCommunityCard";
import { TodayDayWrapCard } from "@/src/components/today/TodayDayWrapCard";
import { TodayHeader } from "@/src/components/today/TodayHeader";
import { TodayHeroCard } from "@/src/components/today/TodayHeroCard";
import { TodayMissionsCard } from "@/src/components/today/TodayMissionsCard";
import { computeDomainMomentum } from "@/src/components/today/todayMomentum";
import { TodayNextUpCard } from "@/src/components/today/TodayNextUpCard";
import { TodaySheets } from "@/src/components/today/TodaySheets";
import {
  TodayLoadingSkeletons,
  TodayStatusBanners,
} from "@/src/components/today/TodayStatusBanners";
import { TodaySummaryCards } from "@/src/components/today/TodaySummaryCards";
import { TodayVitaStrip } from "@/src/components/today/TodayVitaStrip";
import { useTodayState } from "@/src/components/today/useTodayState";
import { useCollapsingHeaderScroll } from "@/src/components/ui/CollapsingHeader";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { useTabContentPadding } from "@/src/lib/layout";
import { isMissionClosed, resolveMissionVerifyActivityType } from "@/src/lib/schedule";
import { SPACING } from "@/src/theme/tokens";

export default function TodayScreen() {
  const router = useRouter();
  const { displayName, me } = useAuth();
  const { palette } = useTheme();
  const tabContentPadding = useTabContentPadding();
  const { scrollY, onScroll } = useCollapsingHeaderScroll();
  const state = useTodayState();
  const { loadToday } = state;

  useFocusEffect(
    useCallback(() => {
      void loadToday();
    }, [loadToday])
  );

  const unreadCount = state.notifications.filter((n) => n.is_read !== true).length;
  const remainingMissionsCount = state.schedule.filter((item) => !isMissionClosed(item.status)).length;
  const momentumPercent = Math.round(
    Math.max(0, Math.min(1, Number.isFinite(state.momentumPct) ? state.momentumPct : 0)) * 100
  );
  const { segments, breakdown } = computeDomainMomentum({
    mode: palette.mode,
    schedule: state.schedule,
    nutrition: state.nutrition,
    hydration: state.hydration,
    workoutStatus: state.workout?.status,
    isRestDay: state.isRestDay,
    momentumRatio: state.momentumPct,
  });

  const meIsDemo = me !== null && "is_demo" in me && me.is_demo === true;
  const showDemoBadge = meIsDemo || state.isDemoMode;

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <TodayHeader
        displayName={displayName}
        primaryStreak={state.primaryStreak}
        isRestDay={state.isRestDay}
        unreadCount={unreadCount}
        scrollY={scrollY}
        onOpenProfile={() => router.push("/(tabs)/you")}
        onOpenNotifications={() => state.setShowNotifications(true)}
        onOpenAccountCentre={() => router.push("/account-centre")}
      />

      <Animated.ScrollView
        testID="today-scroll-view"
        onScroll={onScroll}
        scrollEventThrottle={16}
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
        <TodayStatusBanners
          showDemoBadge={showDemoBadge}
          error={state.error}
          isOfflineCached={state.isOfflineCached}
          queuedEvidenceCount={state.queuedEvidence.length}
          syncingQueue={state.syncingQueue}
          onRetryLoad={() => void state.loadToday()}
          onSyncOfflineQueue={() => void state.syncOfflineQueue()}
        />

        <TodayHeroCard
          gamif={state.gamif}
          primaryStreak={state.primaryStreak}
          graceDaysRemaining={state.graceDaysRemaining}
          loading={state.loading}
          isRestDay={state.isRestDay}
          momentumPct={state.momentumPct}
          segments={segments}
          completedCount={state.completedCount}
          scheduleCount={state.schedule.length}
          rhythm={state.rhythm}
          applyingRecoveryPass={state.applyingRecoveryPass}
          onUseRecoveryPass={() => void state.handleUseRecoveryPass()}
          onOpenFlexCard={() => router.push("/flex-card")}
          onOpenMomentumInfo={() => state.setShowMomentumInfo(true)}
        />

        {state.loading ? (
          <TodayLoadingSkeletons />
        ) : (
          <>
            <TodayDailyDropCard
              dailyDrop={state.dailyDrop}
              claiming={state.claimingDailyDrop}
              onClaim={() => void state.handleClaimDailyDrop()}
            />

            <TodayNextUpCard
              schedule={state.schedule}
              completingItemId={state.completingItemId}
              loggingWaterMl={state.loggingWaterMl}
              onQuickWater={(ml) => void state.handleQuickWater(ml)}
              onMarkDone={(target) => void state.handleMarkDone(target)}
              onVerify={(target) =>
                router.push({
                  pathname: "/camera-verify",
                  params: { activityType: resolveMissionVerifyActivityType(target) },
                })
              }
              onAdapt={state.setRescheduleTarget}
              onOpenTrain={() => router.push("/train")}
            />

            <TodayVitaStrip
              nutrition={state.nutrition}
              hydration={state.hydration}
              workoutTitle={state.workout?.title}
              workoutCompleted={state.workout?.status === "completed"}
              isRestDay={state.isRestDay}
              remainingMissionsCount={remainingMissionsCount}
              proactiveInsight={state.proactiveInsight}
              dismissed={state.vitaDismissed}
              onDismiss={state.dismissVitaTip}
              onAskVita={() => router.push("/vita")}
              onMuteCategory={(category) => void state.muteVitaCategory(category)}
            />

            <TodaySummaryCards
              nutrition={state.nutrition}
              hydration={state.hydration}
              workout={state.workout}
              recovery={state.recovery}
              loggingWaterMl={state.loggingWaterMl}
              onQuickWater={(ml) => void state.handleQuickWater(ml)}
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

            <TodayDayWrapCard
              momentumPercent={momentumPercent}
              todayXp={state.todayXpEarned}
              totalXp={state.gamif?.total_xp ?? 0}
              completedCount={state.completedCount}
              scheduleCount={state.schedule.length}
              isRestDay={state.isRestDay}
              workoutTitle={state.workout?.title}
              selectedReflection={state.selectedReflection}
              onSelectReflection={state.setSelectedReflection}
              previewOpen={state.dayWrapPreviewOpen}
              onTogglePreview={state.toggleDayWrapPreview}
            />

            <TodayCommunityCard
              challenges={state.challenges}
              feedMoves={state.feedMoves}
              onOpenBattles={() => router.push("/battles")}
              onOpenPulse={() => router.push("/(tabs)/pulse")}
              onCheerPost={(postId) => void state.handleCheerPost(postId)}
            />
          </>
        )}
      </Animated.ScrollView>

      <TodaySheets
        showMomentumInfo={state.showMomentumInfo}
        onCloseMomentumInfo={() => state.setShowMomentumInfo(false)}
        domainBreakdown={breakdown}
        rescheduleTarget={state.rescheduleTarget}
        onCloseReschedule={() => state.setRescheduleTarget(null)}
        onApplyReschedule={(action) => void state.handleAdapt(action)}
        showNotifications={state.showNotifications}
        onCloseNotifications={() => state.setShowNotifications(false)}
        notifications={state.notifications}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
