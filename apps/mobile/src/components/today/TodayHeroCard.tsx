import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Bell, CloudOff, Flame, Info, Settings, Trophy } from "lucide-react-native";
import type { TodayGamificationProfile } from "@/src/components/today/useTodayState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { SkeletonBox } from "@/src/components/ui/SkeletonBox";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatXP } from "@/src/lib/format";
import { RADII, TYPE } from "@/src/theme/tokens";

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

interface TodayHeroCardProps {
  readonly displayName: string;
  readonly notificationsCount: number;
  readonly gamif: TodayGamificationProfile | null;
  readonly primaryStreak: number;
  readonly loading: boolean;
  readonly isRestDay: boolean;
  readonly momentumPct: number;
  readonly completedCount: number;
  readonly scheduleCount: number;
  readonly queuedEvidenceCount: number;
  readonly syncingQueue: boolean;
  readonly error: string | null;
  readonly onRetryLoad: () => void;
  readonly onOpenNotifications: () => void;
  readonly onOpenAccountCentre: () => void;
  readonly onSyncOfflineQueue: () => void;
  readonly onOpenMomentumInfo: () => void;
}

export function TodayHeroCard({
  displayName,
  notificationsCount,
  gamif,
  primaryStreak,
  loading,
  isRestDay,
  momentumPct,
  completedCount,
  scheduleCount,
  queuedEvidenceCount,
  syncingQueue,
  error,
  onRetryLoad,
  onOpenNotifications,
  onOpenAccountCentre,
  onSyncOfflineQueue,
  onOpenMomentumInfo,
}: TodayHeroCardProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const compactRowStack = fontScale >= 1.5;

  return (
    <>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: palette.accentLimeSoft, borderColor: palette.accentLimeText },
            ]}
          >
            <Text style={[TYPE.bodyStrong, { color: palette.accentLimeText }]}>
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
            onPress={onOpenNotifications}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Bell size={19} color={palette.textPrimary} />
            {notificationsCount > 0 ? (
              <View style={[styles.dot, { backgroundColor: palette.accentLime }]} />
            ) : null}
          </Pressable>
          <Pressable
            onPress={onOpenAccountCentre}
            accessibilityRole="button"
            accessibilityLabel="Account Centre"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Settings size={19} color={palette.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.rankStrip}>
        <View style={[styles.rankPill, { backgroundColor: palette.surfaceElevated }]}>
          <Trophy size={14} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, styles.tabular, { color: palette.textPrimary }]}>
            Rank {gamif?.level ?? 1} · {gamif?.title ?? "Beginner"}
          </Text>
        </View>
        <View style={[styles.rankPill, { backgroundColor: palette.surfaceElevated }]}>
          <Flame size={14} color={palette.accentCyan} />
          <Text style={[TYPE.caption, styles.tabular, { color: palette.textPrimary }]}>
            {formatXP(gamif?.total_xp ?? 0)} · {primaryStreak}d Rhythm
          </Text>
        </View>
      </View>

      {error ? <ErrorBanner message={error} onRetry={onRetryLoad} /> : null}

      {queuedEvidenceCount > 0 ? (
        <VitalSurface elevated style={{ gap: 8, borderColor: palette.warning, borderWidth: 1 }}>
          <View style={styles.titleWithIcon}>
            <CloudOff size={16} color={palette.warning} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              Pending Offline Verification ({queuedEvidenceCount})
            </Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Live camera evidence captured offline is stored securely on-device and ready to upload.
          </Text>
          <VitalButton label="Retry Sync" compact loading={syncingQueue} onPress={onSyncOfflineQueue} />
        </VitalSurface>
      ) : null}

      {loading ? (
        <SkeletonBox height={140} />
      ) : (
        <VitalSurface
          elevated
          style={{
            ...styles.momentumCard,
            flexDirection: compactRowStack ? "column" : "row",
            alignItems: compactRowStack ? "stretch" : "center",
          }}
        >
          <View style={compactRowStack ? { alignSelf: "center" } : undefined}>
            <ProgressRing
              size={108}
              strokeWidth={10}
              progress={momentumPct}
              color={palette.accentLime}
              label={`${Math.round(momentumPct * 100)}%`}
              sublabel={isRestDay ? "Rest Day" : "Momentum"}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.rowBetween}>
              <Text
                style={[
                  TYPE.caption,
                  { color: palette.accentLimeText, letterSpacing: 1, fontWeight: "700" },
                ]}
              >
                TODAY&apos;S MOMENTUM
              </Text>
              <Pressable
                onPress={onOpenMomentumInfo}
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
                : `${completedCount} of ${scheduleCount} missions complete`}
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {isRestDay
                ? "Recovery protects long-term consistency."
                : `${Math.max(0, scheduleCount - completedCount)} activities remaining today.`}
            </Text>
          </View>
        </VitalSurface>
      )}
    </>
  );
}

const styles = StyleSheet.create({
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
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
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
  momentumCard: { gap: 18 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleWithIcon: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  infoIconBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabular: { fontVariant: ["tabular-nums"] },
});
