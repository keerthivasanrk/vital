import { useCallback, useState } from "react";
import type { DayWrapReflectionId } from "@/src/components/today/todayHelpers";
import {
  fetchSafely,
  processQueuedEvidenceItems,
} from "@/src/components/today/todaySyncHelpers";
import type {
  TodayChallengeSummary,
  TodayGamificationProfile,
  TodayNotificationItem,
  TodayNutritionWithDemo,
  TodayWorkoutSummary,
} from "@/src/components/today/todayTypes";
import { useTodayRhythmDrop } from "@/src/components/today/useTodayRhythmDrop";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type CoachProactiveInsightItem,
  type FeedPost,
  type HydrationToday,
  type RecoveryOverviewResponse,
  type ScheduleItem,
  vitalClient,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  listQueuedEvidence,
  type QueuedEvidenceItem,
} from "@/src/lib/offlineQueue";
import { isMissionDone } from "@/src/lib/schedule";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

export type {
  TodayChallengeSummary,
  TodayGamificationProfile,
  TodayNotificationItem,
  TodayWorkoutSummary,
} from "@/src/components/today/todayTypes";

export function useTodayState() {
  const toast = useOptionalToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [nutrition, setNutrition] = useState<TodayNutritionWithDemo | null>(null);
  const [hydration, setHydration] = useState<HydrationToday | null>(null);
  const [gamif, setGamif] = useState<TodayGamificationProfile | null>(null);
  const [workout, setWorkout] = useState<TodayWorkoutSummary | null>(null);
  const [recovery, setRecovery] = useState<RecoveryOverviewResponse | null>(null);
  const [challenges, setChallenges] = useState<TodayChallengeSummary[]>([]);
  const [feedMoves, setFeedMoves] = useState<FeedPost[]>([]);
  const [notifications, setNotifications] = useState<TodayNotificationItem[]>([]);

  const [showAllMissions, setShowAllMissions] = useState(false);
  const [showDoneMissions, setShowDoneMissions] = useState(false);
  const [completingItemId, setCompletingItemId] = useState<string | null>(null);
  const [loggingWaterMl, setLoggingWaterMl] = useState<number | null>(null);
  const [showMomentumInfo, setShowMomentumInfo] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduleItem | null>(null);
  const [queuedEvidence, setQueuedEvidence] = useState<QueuedEvidenceItem[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [vitaDismissed, setVitaDismissed] = useState(false);
  const [proactiveInsight, setProactiveInsight] = useState<CoachProactiveInsightItem | null>(null);
  const [mutedCategories, setMutedCategories] = useState<readonly string[]>([]);
  const [selectedReflection, setSelectedReflection] = useState<DayWrapReflectionId | null>(null);
  const [dayWrapPreviewOpen, setDayWrapPreviewOpen] = useState(false);
  const rhythmDrop = useTodayRhythmDrop();
  const { loadRhythmAndDrop } = rhythmDrop;

  const loadToday = useCallback(async () => {
    setError(null);
    try {
      const [schedRes, nutrRes, hydRes, gamifRes, wRes, recRes, chRes, feedRes, notifRes, queued, insRes] =
        await Promise.all([
          vitalClient.getDailySchedule(), vitalClient.getNutritionSummary(),
          vitalClient.getHydrationToday(), vitalClient.getGamificationProfile(),
          vitalClient.getTodayWorkout(), fetchSafely(() => vitalClient.getRecoveryOverview?.()),
          vitalClient.getChallenges(), vitalClient.getFeed("for_you"),
          vitalClient.getNotifications(), listQueuedEvidence(),
          fetchSafely(() => vitalClient.getProactiveInsights?.()),
        ]);
      setSchedule(schedRes.items);
      setNutrition(nutrRes);
      setHydration(hydRes);
      setGamif(gamifRes);
      setWorkout(wRes.session);
      setRecovery(recRes);
      setChallenges(chRes);
      setFeedMoves(feedRes.items.slice(0, 6));
      setNotifications(notifRes);
      setQueuedEvidence(queued);
      setProactiveInsight(insRes?.items?.[0] ?? null);
      if (insRes?.muted_categories) setMutedCategories(insRes.muted_categories);
      setHasLoadedOnce(true);
      await loadRhythmAndDrop();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load today's dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadRhythmAndDrop]);

  const refreshToday = useCallback(() => {
    setRefreshing(true);
    void loadToday();
  }, [loadToday]);

  async function handleAdapt(
    action: "shorter_session" | "recovery_day" | "reschedule"
  ): Promise<void> {
    if (!rescheduleTarget) return;
    setError(null);
    try {
      await vitalClient.rescheduleItem(rescheduleTarget.id, action);
      setRescheduleTarget(null);
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not adapt scheduled item.");
    }
  }

  async function handleMarkDone(item: ScheduleItem): Promise<void> {
    if (completingItemId) return;
    setCompletingItemId(item.id);
    setError(null);
    try {
      triggerHaptic("success");
      const res = await vitalClient.completePlannerItem(item.id, `planner:${item.id}`);
      if (typeof res.xp_awarded === "number" && res.xp_awarded > 0) {
        setSessionXpEarned((prev) => prev + res.xp_awarded);
      }
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete mission.");
    } finally {
      setCompletingItemId(null);
    }
  }

  async function handleQuickWater(amountMl = 250): Promise<void> {
    if (loggingWaterMl !== null) return;
    setLoggingWaterMl(amountMl);
    setError(null);
    try {
      triggerHaptic("light");
      await vitalClient.logHydration(amountMl);
      trackTelemetryEvent("water_logged", { surface: "today", source: "quick_chip" });
      toast?.showToast({ tone: "success", message: `Logged ${amountMl} ml water` });
      await loadToday();
    } catch (err) {
      triggerHaptic("warning");
      setError(err instanceof Error ? err.message : "Could not log water.");
    } finally {
      setLoggingWaterMl(null);
    }
  }

  async function syncOfflineQueue(): Promise<void> {
    if (queuedEvidence.length === 0 || syncingQueue) return;
    setError(null);
    setSyncingQueue(true);
    try {
      await processQueuedEvidenceItems(queuedEvidence);
      await loadToday();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Offline sync paused: ${err.message}`
          : "Could not sync queued verification items yet."
      );
    } finally {
      setSyncingQueue(false);
    }
  }

  async function handleCheerPost(postId: string): Promise<void> {
    try {
      await vitalClient.reactToPost(postId, "fire");
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cheer post.");
    }
  }

  async function muteVitaCategory(category: string): Promise<void> {
    const clean = category.trim().toLowerCase();
    if (!clean) return;
    const next = Array.from(new Set([...mutedCategories, clean]));
    setMutedCategories(next);
    setProactiveInsight((prev) => (prev?.category.toLowerCase() === clean ? null : prev));
    try {
      await vitalClient.updateCoachPreferences?.({ muted_insight_categories: next });
      toast?.showToast({ tone: "success", message: "Muted similar VITA insights" });
    } catch {
      // Keep calm UI fallback when offline or unstubbed
    }
  }

  const completedCount = schedule.filter((s) => isMissionDone(s.status)).length;
  const totalCount = schedule.length || 1;
  const isRestDay =
    Boolean(recovery?.is_planned_recovery_day) ||
    Boolean(rhythmDrop.rhythm?.is_planned_recovery_day_today) ||
    schedule.some((s) => s.activity_type === "recovery" && s.title.includes("Recovery Day"));
  const momentumPct = isRestDay ? 1 : completedCount / totalCount;
  const primaryStreak = Math.max(
    gamif?.streaks?.[0]?.current_count ?? 0,
    rhythmDrop.rhythm?.rhythm_days ?? 0
  );
  const graceDaysRemaining =
    rhythmDrop.rhythm?.recovery_passes_remaining ??
    gamif?.streaks?.[0]?.recovery_grace_days_remaining ??
    0;
  const todayXpEarned = Math.max(gamif?.today_xp ?? 0, sessionXpEarned);
  const isOfflineCached = Boolean(error && hasLoadedOnce);
  const isDemoMode = Boolean(gamif?.is_demo || nutrition?.is_demo || workout?.is_demo);

  return {
    loading, refreshing, hasLoadedOnce, isOfflineCached, isDemoMode,
    error: error ?? rhythmDrop.extraError, schedule,
    nutrition, hydration, gamif, workout, recovery, challenges, feedMoves, notifications,
    showAllMissions, setShowAllMissions, showDoneMissions, setShowDoneMissions,
    completingItemId, loggingWaterMl, showMomentumInfo, setShowMomentumInfo,
    showNotifications, setShowNotifications, rescheduleTarget, setRescheduleTarget,
    queuedEvidence, syncingQueue, completedCount, isRestDay, momentumPct, primaryStreak,
    graceDaysRemaining, todayXpEarned, vitaDismissed, dismissVitaTip: () => setVitaDismissed(true),
    proactiveInsight, muteVitaCategory, selectedReflection, setSelectedReflection,
    dayWrapPreviewOpen, toggleDayWrapPreview: () => setDayWrapPreviewOpen((prev) => !prev),
    rhythm: rhythmDrop.rhythm, dailyDrop: rhythmDrop.dailyDrop,
    applyingRecoveryPass: rhythmDrop.applyingRecoveryPass,
    claimingDailyDrop: rhythmDrop.claimingDailyDrop,
    handleUseRecoveryPass: () => rhythmDrop.handleUseRecoveryPass(loadToday),
    handleClaimDailyDrop: () => rhythmDrop.handleClaimDailyDrop(loadToday),
    loadToday, refreshToday, handleAdapt, handleMarkDone,
    handleQuickHydration: handleQuickWater, handleQuickWater, syncOfflineQueue, handleCheerPost,
  };
}
