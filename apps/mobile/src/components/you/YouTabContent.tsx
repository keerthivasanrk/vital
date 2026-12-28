import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, LayoutGrid, Sparkles, Trophy } from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { ShowcaseTimeline } from "@/src/components/you/ShowcaseTimeline";
import type { SocialUserProfile, UserShowcaseResponse } from "@/src/lib/api";
import { formatPostType, formatVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export type YouTabId = "showcase" | "posts" | "achievements" | "workouts" | "progress";

interface YouTabContentProps {
  readonly tab: YouTabId;
  readonly profile: SocialUserProfile | null;
  readonly showcase?: UserShowcaseResponse | null;
  readonly onOpenPulse: () => void;
  readonly onOpenTrain: () => void;
  readonly onOpenFuel: () => void;
  readonly onOpenTrophies?: () => void;
  readonly onOpenFlexStudio?: () => void;
  readonly onOpenWidgets?: () => void;
}

export function YouTabContent({
  tab,
  profile,
  showcase = null,
  onOpenPulse,
  onOpenTrain,
  onOpenFuel,
  onOpenTrophies,
  onOpenFlexStudio,
  onOpenWidgets,
}: YouTabContentProps) {
  const { palette } = useTheme();

  const quickLaunchBar =
    onOpenTrophies || onOpenFlexStudio || onOpenWidgets ? (
      <View style={styles.launchRow}>
        {onOpenTrophies ? (
          <VitalButton
            testID="you-open-trophies-btn"
            label="Trophy Case"
            variant="secondary"
            compact
            icon={<Trophy size={14} color={palette.accentLimeText} />}
            onPress={onOpenTrophies}
          />
        ) : null}
        {onOpenFlexStudio ? (
          <VitalButton
            testID="you-open-flex-btn"
            label="Flex Studio"
            variant="secondary"
            compact
            icon={<Sparkles size={14} color={palette.accentAIText} />}
            onPress={onOpenFlexStudio}
          />
        ) : null}
        {onOpenWidgets ? (
          <VitalButton
            testID="you-open-widgets-btn"
            label="Widgets"
            variant="secondary"
            compact
            icon={<LayoutGrid size={14} color={palette.accentCyan} />}
            onPress={onOpenWidgets}
          />
        ) : null}
      </View>
    ) : null;

  if (tab === "showcase") {
    return (
      <View style={styles.stack}>
        {quickLaunchBar}
        <ShowcaseTimeline showcase={showcase} profile={profile} />
      </View>
    );
  }

  if (tab === "posts") {
    const posts = profile?.posts ?? [];
    if (posts.length === 0) {
      return (
        <EmptyState
          title="No Pulse posts yet"
          description="Share a Flex card, workout milestone, or clip on Pulse and it will appear here."
          actionLabel="Open Pulse"
          onAction={onOpenPulse}
        />
      );
    }
    return (
      <View style={styles.stack}>
        {posts.map((p) => (
          <VitalSurface key={p.id} style={{ gap: 6 }}>
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>
              {formatPostType(p.post_type)} · {formatVisibility(p.visibility)}
            </Text>
            {p.achievement_card ? (
              <AchievementCard
                title={p.achievement_card.title || "Flex Card"}
                metric={p.achievement_card.metric || p.caption}
              />
            ) : null}
            <Text style={[TYPE.body, { color: palette.textPrimary }]}>{p.caption}</Text>
          </VitalSurface>
        ))}
      </View>
    );
  }

  if (tab === "achievements") {
    const achievements = profile?.achievements ?? [];
    if (achievements.length === 0) {
      return (
        <View style={styles.stack}>
          {quickLaunchBar}
          <EmptyState
            title="No VITAL trophies unlocked yet"
            description="Complete your first verified workout or build a 7-day Rhythm to unlock trophies."
            actionLabel={onOpenTrophies ? "Open Trophy Case" : "Go to Train"}
            onAction={onOpenTrophies ?? onOpenTrain}
            accent="ai"
          />
        </View>
      );
    }
    return (
      <View style={styles.stack}>
        {quickLaunchBar}
        {onOpenTrophies ? (
          <VitalButton
            testID="you-achievements-trophies-btn"
            label="Open 69-Trophy Gallery & Perks"
            variant="ai"
            compact
            icon={<Trophy size={15} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
            onPress={onOpenTrophies}
          />
        ) : null}
        {achievements.map((a) => (
          <VitalSurface key={a.code} style={styles.achRow}>
            <Award size={20} color={palette.accentLimeText} />
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{a.description}</Text>
            </View>
          </VitalSurface>
        ))}
      </View>
    );
  }

  if (tab === "workouts") {
    const records = profile?.personal_records ?? [];
    return (
      <VitalSurface style={{ gap: SPACING.sm }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Personal Records</Text>
        {records.length === 0 ? (
          <EmptyState
            title="No personal records yet"
            description="Open Train and log sets on any exercise to track your personal bests."
            actionLabel="Open Train"
            onAction={onOpenTrain}
          />
        ) : (
          records.map((r, i) => (
            <View key={`${r.exercise_name}-${i}`} style={styles.rowBetween}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {r.exercise_name}
              </Text>
              <Text style={[TYPE.bodyStrong, styles.tabular, { color: palette.accentLimeText }]}>
                {formatNumber(r.value, { decimals: 1 })} kg
              </Text>
            </View>
          ))
        )}
      </VitalSurface>
    );
  }

  return (
    <VitalSurface style={{ gap: SPACING.sm }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Private Health &amp; Progress</Text>
      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        Detailed BMI, BMR, TDEE, and weight trends are kept private on your Account &amp; Today
        overview.
      </Text>
      <VitalButton label="Open Today & Fuel" variant="secondary" compact onPress={onOpenFuel} />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  launchRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  achRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
