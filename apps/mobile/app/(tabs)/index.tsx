import React, { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudOff,
  Droplets,
  Dumbbell,
  Flame,
  Info,
  Settings,
  Trophy,
  Utensils,
} from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { SkeletonBox } from "@/src/components/ui/SkeletonBox";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import {
  FeedPost,
  HydrationToday,
  NutritionSummary,
  ScheduleItem,
  vitalClient,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { listQueuedEvidence, QueuedEvidenceItem, removeQueuedEvidence } from "@/src/lib/offlineQueue";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const QUEUE_XP_MAP: Record<string, string> = {
  gym: "complete_workout",
  home_workout: "complete_workout",
  calisthenics: "complete_workout",
  yoga: "complete_workout",
  workout: "complete_workout",
  running: "movement_goal",
  movement: "movement_goal",
  drinking_water: "hydration_target",
  hydration: "hydration_target",
  eating_breakfast: "meal_logging",
  eating_lunch: "meal_logging",
  eating_dinner: "meal_logging",
  meal: "meal_logging",
};

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export default function TodayScreen() {
  const router = useRouter();
  const { displayName } = useAuth();
  const { palette } = useTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [nutrition, setNutrition] = useState<NutritionSummary | null>(null);
  const [hydration, setHydration] = useState<HydrationToday | null>(null);
  const [gamif, setGamif] = useState<{
    total_xp: number;
    level: number;
    title: string;
    streaks: Array<{ category: string; current_count: number }>;
  } | null>(null);
  const [workout, setWorkout] = useState<{
    id: string;
    title: string;
    training_style: string;
    status: string;
    planned_exercises: Array<{ name: string }>;
  } | null>(null);
  const [challenges, setChallenges] = useState<Array<{ id: string; title: string; participants: Array<unknown> }>>([]);
  const [feedMoves, setFeedMoves] = useState<FeedPost[]>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; body: string }>>([]);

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
      setError(err instanceof Error ? err.message : "Could not load today's dashboard");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadToday();
    }, [loadToday])
  );

  const completedCount = schedule.filter((s) => s.status === "completed").length;
  const totalCount = schedule.length || 1;
  const isRestDay = schedule.some((s) => s.activity_type === "recovery" && s.title.includes("Recovery Day"));
  const momentumPct = isRestDay ? 1 : completedCount / totalCount;
  const primaryStreak = gamif?.streaks?.[0]?.current_count ?? 0;

  async function applyReschedule(action: "shorter_session" | "recovery_day" | "reschedule") {
    if (!rescheduleTarget) return;
    setError(null);
    try {
      await vitalClient.rescheduleItem(rescheduleTarget.id, action);
      setRescheduleTarget(null);
      await loadToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not adapt scheduled item");
    }
  }

  async function syncOfflineQueue() {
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
        const xpCode = QUEUE_XP_MAP[item.activityType];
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

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadToday();
            }}
            tintColor={palette.accentLime}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* 5.1 Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={[styles.avatar, { backgroundColor: palette.accentLimeSoft, borderColor: palette.accentLime }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.accentLime }]}>
                {displayName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
                {getGreeting()}, {displayName.split(" ")[0]}.
              </Text>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                Ready to make today count?
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setShowNotifications(true)}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Bell size={19} color={palette.textPrimary} />
              {notifications.length > 0 ? (
                <View style={[styles.dot, { backgroundColor: palette.accentLime }]} />
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => router.push("/account-centre")}
              accessibilityRole="button"
              accessibilityLabel="Account Centre"
              style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Settings size={19} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Compact Rank & XP Strip */}
        <View style={styles.rankStrip}>
          <View style={[styles.rankPill, { backgroundColor: palette.surfaceElevated }]}>
            <Trophy size={14} color={palette.accentLime} />
            <Text style={[TYPE.caption, { color: palette.textPrimary }]}>
              Rank {gamif?.level ?? 1} · {gamif?.title ?? "Beginner"}
            </Text>
          </View>
          <View style={[styles.rankPill, { backgroundColor: palette.surfaceElevated }]}>
            <Flame size={14} color={palette.accentCyan} />
            <Text style={[TYPE.caption, { color: palette.textPrimary }]}>
              {gamif?.total_xp ?? 0} VITAL XP · {primaryStreak}d Rhythm
            </Text>
          </View>
        </View>

        {error ? (
          <VitalSurface>
            <Text style={[TYPE.secondary, { color: palette.error }]}>{error}</Text>
            <VitalButton label="Retry" variant="secondary" compact onPress={loadToday} style={{ marginTop: 10 }} />
          </VitalSurface>
        ) : null}

        {queuedEvidence.length > 0 ? (
          <VitalSurface elevated style={{ gap: 8, borderColor: palette.warning, borderWidth: 1 }}>
            <View style={styles.rowBetween}>
              <View style={styles.titleWithIcon}>
                <CloudOff size={16} color={palette.warning} />
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  Pending Offline Verification ({queuedEvidence.length})
                </Text>
              </View>
            </View>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Live camera evidence captured offline is stored securely on-device and ready to upload.
            </Text>
            <VitalButton
              label="Retry Sync"
              compact
              loading={syncingQueue}
              onPress={syncOfflineQueue}
            />
          </VitalSurface>
        ) : null}

        {/* 5.2 TODAY'S MOMENTUM */}
        {loading ? (
          <SkeletonBox height={140} />
        ) : (
          <VitalSurface elevated style={styles.momentumCard}>
            <ProgressRing
              size={108}
              strokeWidth={10}
              progress={momentumPct}
              color={palette.accentLime}
              label={`${Math.round(momentumPct * 100)}%`}
              sublabel={isRestDay ? "Rest Day" : "Momentum"}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[TYPE.caption, { color: palette.accentLime, letterSpacing: 1 }]}>
                  TODAY&apos;S MOMENTUM
                </Text>
                <Pressable
                  onPress={() => setShowMomentumInfo(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Momentum info"
                  style={styles.infoIconBtn}
                >
                  <Info size={16} color={palette.textSecondary} />
                </Pressable>
              </View>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                {isRestDay
                  ? "Planned Recovery Day"
                  : `${completedCount} of ${schedule.length} missions complete`}
              </Text>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                {isRestDay
                  ? "Recovery protects long-term consistency."
                  : `${Math.max(0, schedule.length - completedCount)} activities remaining today.`}
              </Text>
            </View>
          </VitalSurface>
        )}

        {/* 5.3 & 5.4 FUEL — Daily Nutrition */}
        <VitalSurface style={{ gap: SPACING.md }}>
          <Pressable
            onPress={() => router.push("/fuel")}
            style={styles.sectionHeader}
            accessibilityRole="button"
          >
            <View style={styles.titleWithIcon}>
              <Utensils size={18} color={palette.accentLime} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>FUEL · Your Daily Nutrition</Text>
            </View>
            <ChevronRight size={18} color={palette.textSecondary} />
          </Pressable>

          <View style={styles.fuelTop}>
            <View>
              <Text style={[TYPE.h1, { color: palette.textPrimary }]}>
                {Math.round(nutrition?.consumed.calories ?? 0).toLocaleString()}
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  {" "}
                  / {(nutrition?.targets.calories ?? 2000).toLocaleString()} kcal
                </Text>
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {Math.round(nutrition?.remaining.calories ?? 0)} kcal estimated remaining
              </Text>
            </View>
            <VitalButton
              label="Scan Food"
              compact
              icon={<Camera size={16} color={palette.accentLimeInk} />}
              onPress={() =>
                router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })
              }
            />
          </View>

          <NutrientBar
            label="Protein"
            consumed={nutrition?.consumed.protein_g ?? 0}
            target={nutrition?.targets.protein_g ?? 120}
            unit="g"
            color={palette.accentLime}
          />
          <NutrientBar
            label="Carbohydrates"
            consumed={nutrition?.consumed.carbs_g ?? 0}
            target={nutrition?.targets.carbs_g ?? 220}
            unit="g"
            color={palette.accentCyan}
          />
          <NutrientBar
            label="Fat"
            consumed={nutrition?.consumed.fat_g ?? 0}
            target={nutrition?.targets.fat_g ?? 65}
            unit="g"
            color={palette.accentAI}
          />
        </VitalSurface>

        {/* 5.5 FLOW — Stay Hydrated */}
        <VitalSurface style={{ gap: SPACING.md }}>
          <Pressable onPress={() => router.push("/flow")} style={styles.sectionHeader}>
            <View style={styles.titleWithIcon}>
              <Droplets size={18} color={palette.accentCyan} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>FLOW · Stay Hydrated</Text>
            </View>
            <ChevronRight size={18} color={palette.textSecondary} />
          </Pressable>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
                {((hydration?.logged_ml ?? 0) / 1000).toFixed(2)} L{" "}
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  / {((hydration?.target_ml ?? 2500) / 1000).toFixed(2)} L
                </Text>
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: 2 }]}>
                {Math.round((hydration?.remaining_ml ?? 2500))} ml remaining today
              </Text>
            </View>
            <VitalButton
              label="Log Water"
              variant="secondary"
              compact
              icon={<Camera size={16} color={palette.accentCyan} />}
              onPress={() =>
                router.push({ pathname: "/camera-verify", params: { activityType: "drinking_water" } })
              }
            />
          </View>
        </VitalSurface>

        {/* TRAIN Quick Launch */}
        <Pressable onPress={() => router.push("/train")} accessibilityRole="button">
          <VitalSurface style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.titleWithIcon}>
                <Dumbbell size={18} color={palette.accentAI} />
                <Text style={[TYPE.h3, { color: palette.textPrimary }]}>TRAIN · Personal Engine</Text>
              </View>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                {workout
                  ? `${workout.title} · ${workout.planned_exercises.length} exercises (${workout.status})`
                  : "Generate your personalized Gym, Calisthenics, Home, or Cardio plan"}
              </Text>
            </View>
            <ChevronRight size={20} color={palette.textSecondary} />
          </VitalSurface>
        </Pressable>

        {/* 5.6 TODAY'S MISSIONS */}
        <View style={{ gap: SPACING.md }}>
          <View style={styles.sectionHeader}>
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Today&apos;s Missions</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Daily rhythm &amp; verified XP</Text>
          </View>

          {schedule.map((item) => {
            const done = item.status === "completed";
            const isNonCameraTask =
              item.activity_type === "wake_up" ||
              item.activity_type === "sleep_prep" ||
              item.activity_type === "recovery";
            const xpHint =
              item.activity_type === "workout"
                ? "+50 XP"
                : item.activity_type === "hydration"
                ? "+15 XP"
                : item.activity_type === "meal"
                ? "+20 XP"
                : "+25 XP";

            return (
              <View
                key={item.id}
                style={[
                  styles.missionRow,
                  {
                    backgroundColor: done ? palette.surfaceMuted : palette.surface,
                    borderColor: palette.borderSubtle,
                  },
                ]}
              >
                <View style={styles.missionTimeCol}>
                  <Clock size={14} color={done ? palette.success : palette.accentLime} />
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {item.scheduled_time}
                  </Text>
                </View>

                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      TYPE.bodyStrong,
                      {
                        color: done ? palette.textSecondary : palette.textPrimary,
                        textDecorationLine: done ? "line-through" : "none",
                      },
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                    {isNonCameraTask
                      ? `${item.status.replace("_", " ").toUpperCase()} · Self-paced rhythm`
                      : `${item.status.replace("_", " ").toUpperCase()} · ${xpHint} · Live Camera`}
                  </Text>
                </View>

                {done ? (
                  <CheckCircle2 size={22} color={palette.success} />
                ) : (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Pressable
                      onPress={() => setRescheduleTarget(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Adapt ${item.title}`}
                      style={[styles.miniBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Text style={[TYPE.caption, { color: palette.textPrimary }]}>Adapt</Text>
                    </Pressable>
                    {!isNonCameraTask ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/camera-verify",
                            params: {
                              activityType:
                                item.activity_type === "meal"
                                  ? "eating_lunch"
                                  : item.activity_type === "hydration"
                                  ? "drinking_water"
                                  : item.activity_type === "workout"
                                  ? "gym"
                                  : "running",
                            },
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Verify ${item.title}`}
                        style={[styles.miniBtn, { backgroundColor: palette.accentLime }]}
                      >
                        <Text style={[TYPE.caption, { color: palette.accentLimeInk, fontWeight: "700" }]}>
                          Verify
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* 5.7 HEALTH CHALLENGES */}
        <View style={{ gap: SPACING.md }}>
          <Pressable
            onPress={() => router.push("/battles")}
            accessibilityRole="button"
            accessibilityLabel="See all health challenges"
            style={styles.sectionHeader}
          >
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Health Challenges</Text>
            <Text style={[TYPE.secondary, { color: palette.accentLimeText, fontWeight: "600" }]}>See all</Text>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {(challenges.length > 0
              ? challenges
              : [
                  { id: "new-1", title: "7-Day Consistency Challenge", participants: [] },
                  { id: "new-2", title: "Calisthenics Beginner Streak", participants: [] },
                ]
            ).map((ch) => (
              <Pressable key={ch.id} onPress={() => router.push("/battles")} style={{ width: 240 }}>
                <AchievementCard
                  title="OPT-IN CHALLENGE"
                  metric={ch.title}
                  subtitle={`${ch.participants.length} participant(s) · Category-fair`}
                  accent="cyan"
                />
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* 5.8 YOUR CHASERS ARE MAKING MOVES */}
        <View style={{ gap: SPACING.md, paddingBottom: 24 }}>
          <Pressable onPress={() => router.push("/(tabs)/pulse")} style={styles.sectionHeader}>
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Your Chasers Are Making Moves</Text>
            <ChevronRight size={18} color={palette.textSecondary} />
          </Pressable>
          {feedMoves.length === 0 ? (
            <VitalSurface>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                Follow friends in Pulse to celebrate their milestones and personal records here.
              </Text>
            </VitalSurface>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {feedMoves.map((post) => (
                <VitalSurface key={post.id} style={{ width: 260, gap: 8 }}>
                  <Text style={[TYPE.caption, { color: palette.accentLime }]}>
                    {post.author_name} · {post.post_type.toUpperCase()}
                  </Text>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]} numberOfLines={2}>
                    {post.achievement_card?.metric || post.caption}
                  </Text>
                  <Pressable
                    onPress={async () => {
                      triggerHaptic("light");
                      try {
                        await vitalClient.reactToPost(post.id, "fire");
                        await loadToday();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not cheer post");
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Cheer ${post.author_name}`}
                    style={[styles.miniBtn, { backgroundColor: palette.surfaceElevated, alignSelf: "flex-start" }]}
                  >
                    <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "600" }]}>
                      Cheer · {post.reactions_count}
                    </Text>
                  </Pressable>
                </VitalSurface>
              ))}
            </ScrollView>
          )}
        </View>

        <VitalSurface style={{ marginBottom: 24 }}>
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            Non-diagnostic wellness guidance for adults (18+). VITAL does not provide medical advice, diagnosis, or treatment; consult a healthcare professional for clinical conditions or dietary restrictions.
          </Text>
        </VitalSurface>
      </ScrollView>

      {/* Momentum Explanation Sheet */}
      <VitalBottomSheet
        visible={showMomentumInfo}
        onClose={() => setShowMomentumInfo(false)}
        title="How Today's Momentum Works"
        subtitle="Lifestyle consistency, not a clinical score"
      >
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>
          Today&apos;s Momentum reflects progress across your personalized daily missions: planned movement, workouts, meal logging, hydration, and sleep preparation. Planned rest days count positively toward sustainable consistency.
        </Text>
      </VitalBottomSheet>

      {/* Reschedule / Adapt Mission Sheet */}
      <VitalBottomSheet
        visible={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Adapt Scheduled Activity"
        subtitle={rescheduleTarget?.title}
      >
        <VitalButton
          label="Switch to 20-Min Express Home Session"
          onPress={() => applyReschedule("shorter_session")}
        />
        <VitalButton
          label="Take a Planned Recovery Day"
          variant="secondary"
          onPress={() => applyReschedule("recovery_day")}
        />
        <VitalButton
          label="Reschedule to Tomorrow"
          variant="ghost"
          onPress={() => applyReschedule("reschedule")}
        />
      </VitalBottomSheet>

      {/* Notifications Sheet */}
      <VitalBottomSheet
        visible={showNotifications}
        onClose={() => setShowNotifications(false)}
        title="Notifications"
      >
        {notifications.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            You&apos;re all caught up. Contextual workout, meal, and XP updates appear here.
          </Text>
        ) : (
          notifications.map((n) => (
            <VitalSurface key={n.id} elevated style={{ gap: 4 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{n.title}</Text>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{n.body}</Text>
            </VitalSurface>
          ))
        )}
      </VitalBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.xl },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4 },
  rankStrip: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rankPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  momentumCard: { flexDirection: "row", alignItems: "center", gap: 18 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleWithIcon: { flexDirection: "row", alignItems: "center", gap: 8 },
  fuelTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  missionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  missionTimeCol: { width: 54, alignItems: "center", gap: 3 },
  miniBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  infoIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
