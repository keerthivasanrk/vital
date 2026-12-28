import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, Dumbbell, Lock, ShieldCheck, Sparkles, Trophy } from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SocialUserProfile, UserShowcaseResponse } from "@/src/lib/api";
import { formatPostType, formatVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface ShowcaseTimelineProps {
  readonly showcase: UserShowcaseResponse | null;
  readonly profile?: SocialUserProfile | null;
}

function formatHighlightLabel(
  code: string,
  achievements: readonly { readonly code: string; readonly name: string }[]
): string {
  const found = achievements.find((a) => a.code === code);
  if (found) return found.name;
  return code
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ShowcaseTimeline({ showcase, profile }: ShowcaseTimelineProps) {
  const { palette } = useTheme();
  const base = showcase ?? profile;
  const achievements = base?.achievements ?? [];
  const personalRecords = base?.personal_records ?? [];
  const highlights = showcase?.highlights ?? [];
  const milestones =
    showcase?.milestone_posts ??
    (profile?.posts ?? []).filter((p) => p.post_type === "milestone" || p.post_type === "flex");
  const isCoach = Boolean(showcase?.is_verified_coach || base?.is_coach);
  const privacyNotice =
    showcase?.privacy_notice ??
    "Body weight, waist measurements, and personal nutrition calories are private by default.";

  const workoutsCount = showcase?.stats?.workouts_completed ?? 0;
  const prsCount = showcase?.stats?.prs_count ?? personalRecords.length;

  return (
    <View style={styles.stack}>
      <VitalSurface testID="showcase-privacy-notice" elevated style={styles.noticeRow}>
        <Lock size={16} color={palette.accentCyan} />
        <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>{privacyNotice}</Text>
      </VitalSurface>

      {isCoach ? (
        <Badge
          testID="showcase-coach-badge"
          tone="ai"
          label="Verified Coach Showcase Ready"
          icon={<ShieldCheck size={14} color={palette.accentAIText} />}
        />
      ) : null}

      <VitalSurface style={styles.statsRow}>
        <View style={styles.statCell}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatNumber(workoutsCount)}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Workouts</Text>
        </View>
        <View style={styles.statCell}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.accentLimeText }]}>
            {formatNumber(prsCount)}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRs</Text>
        </View>
        <View style={styles.statCell}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatNumber(achievements.length)}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Trophies</Text>
        </View>
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.headerRow}>
          <Sparkles size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Highlights &amp; Trophies</Text>
        </View>
        {highlights.length > 0 ? (
          <View style={styles.badgeWrap}>
            {highlights.map((h) => (
              <Badge
                key={h}
                tone="lime"
                label={formatHighlightLabel(h, achievements)}
                icon={<Trophy size={12} color={palette.accentLimeText} />}
              />
            ))}
          </View>
        ) : null}
        {achievements.length === 0 && highlights.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Earned trophies and pinned highlights will appear here as you build steady Rhythm.
          </Text>
        ) : (
          achievements.map((a) => (
            <View key={a.code} style={styles.itemRow}>
              <Award size={16} color={palette.accentLimeText} />
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{a.description}</Text>
              </View>
            </View>
          ))
        )}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.headerRow}>
          <Dumbbell size={16} color={palette.accentCyan} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Milestones &amp; PRs</Text>
        </View>
        {milestones.length === 0 && personalRecords.length === 0 ? (
          <EmptyState
            title="Showcase timeline ready"
            description="Complete a workout PR or publish a Flex card to highlight your progress here."
          />
        ) : (
          <>
            {personalRecords.map((pr, idx) => (
              <View key={`${pr.exercise_name}-${idx}`} style={styles.prRow}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {pr.exercise_name}
                </Text>
                <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentCyan }]}>
                  {formatNumber(pr.value, { decimals: 1 })} kg
                </Text>
              </View>
            ))}
            {milestones.map((m) => (
              <View key={m.id} style={{ gap: 6 }}>
                <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                  {formatPostType(m.post_type)} · {formatVisibility(m.visibility)}
                </Text>
                {m.achievement_card ? (
                  <AchievementCard
                    title={m.achievement_card.title || "Milestone"}
                    metric={m.achievement_card.metric || m.caption}
                  />
                ) : null}
                <Text style={[TYPE.body, { color: palette.textPrimary }]}>{m.caption}</Text>
              </View>
            ))}
          </>
        )}
      </VitalSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  noticeRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  statsRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  statCell: { alignItems: "center", gap: 2, minWidth: 64 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  badgeWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  prRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
});
