import { useCallback, useState } from "react";
import {
  type FeedPost,
  type HydrationToday,
  type NutritionSummary,
  type ScheduleItem,
  vitalClient,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  listQueuedEvidence,
  type QueuedEvidenceItem,
  removeQueuedEvidence,
} from "@/src/lib/offlineQueue";
import { isMissionDone, resolveActivityXpCode } from "@/src/lib/schedule";

export interface TodayGamificationProfile {
  readonly total_xp: number;
  readonly level: number;
  readonly title: string;
  readonly streaks: readonly { readonly category: string; readonly current_count: number }[];
}

export interface TodayWorkoutSummary {
  readonly id: string;
  readonly title: string;
  readonly training_style: string;
  readonly status: string;
  readonly planned_exercises: readonly { readonly name: string }[];
}

export interface TodayChallengeSummary {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly participants: readonly unknown[];
}

export interface TodayNotificationItem {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export function useTodayState() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [nutrition, setNutrition] = useState<NutritionSummary | null>(null);
  const [hydration, setHydration] = useState<HydrationToday | null>(null);
  const [gamif, setGamif] = useState<TodayGamificationProfile | null>(null);
  const [workout, setWorkout] = useState<TodayWorkoutSummary | null>(null);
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

  const loadToday = useCallback(async () => {
    setError(null);
    try {
      const [schedRes, nutrRes, hydRes, gamifRes, wRes, chRes, feedRes, notifRes, queued] =
        await Promise.all([
          vitalClient.getDailySchedule(),
          vitalClient.getNutritionSummary(),
          vitalClient.getHydrationToday(),
          vitalClient.getGamificationProfile(),
          vitalClient.getTodayWorkout(),
          vitalClient.getChallenges(),
          vitalClient.getFeed("for_you"),
          vitalClient.getNotifications(),
          listQueuedEvidence(),
        ]);
      setSchedule(schedRes.items);
      setNutrition(nutrRes);
      setHydration(hydRes);
      setGamif(gamifRes);
      setWorkout(wRes.session);
      setChallenges(chRes);
      setFeedMoves(feedRes.items.slice(0, 6));
      setNotifications(notifRes);
      setQueuedEvidence(queued);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load today's dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
      await vitalClient.completePlannerItem(item.id, `planner:${item.id}`);
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete mission.");
    } finally {
      setCompletingItemId(null);
    }
  }

  async function handleQuickHydration(ml: number): Promise<void> {
    if (loggingWaterMl !== null) return;
    setLoggingWaterMl(ml);
    setError(null);
    try {
      triggerHaptic("light");
      await vitalClient.logHydration(ml);
      await loadToday();
    } catch (err) {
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
      for (const item of queuedEvidence) {
        const sess = await vitalClient.startCaptureSession(item.activityType);
        const res = await vitalClient.submitLiveEvidence({
          session_id: sess.session_id,
          nonce: sess.nonce,
          image_base64: item.imageBase64,
        });
        const xpCode = resolveActivityXpCode(item.activityType);
        if (res.status === "evidence_accepted" && xpCode) {
          await vitalClient.awardActivity(xpCode, `evidence:${res.evidence_id}`, res.evidence_id);
        }
        await removeQueuedEvidence(item.id);
      }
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
    triggerHaptic("light");
    try {
      await vitalClient.reactToPost(postId, "fire");
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cheer post.");
    }
  }

  const completedCount = schedule.filter((s) => isMissionDone(s.status)).length;
  const totalCount = schedule.length || 1;
  const isRestDay = schedule.some(
    (s) => s.activity_type === "recovery" && s.title.includes("Recovery Day")
  );
  const momentumPct = isRestDay ? 1 : completedCount / totalCount;
  const primaryStreak = gamif?.streaks?.[0]?.current_count ?? 0;

  return {
    loading,
    refreshing,
    error,
    schedule,
    nutrition,
    hydration,
    gamif,
    workout,
    challenges,
    feedMoves,
    notifications,
    showAllMissions,
    setShowAllMissions,
    showDoneMissions,
    setShowDoneMissions,
    completingItemId,
    loggingWaterMl,
    showMomentumInfo,
    setShowMomentumInfo,
    showNotifications,
    setShowNotifications,
    rescheduleTarget,
    setRescheduleTarget,
    queuedEvidence,
    syncingQueue,
    completedCount,
    isRestDay,
    momentumPct,
    primaryStreak,
    loadToday,
    refreshToday,
    handleAdapt,
    handleMarkDone,
    handleQuickHydration,
    syncOfflineQueue,
    handleCheerPost,
  };
}
