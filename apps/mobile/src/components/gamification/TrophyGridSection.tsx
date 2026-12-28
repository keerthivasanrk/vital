import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Award, Lock, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { TrophyCategoryFilter, TrophyItem } from "@/src/lib/api";
import {
  formatTrophyCategory,
  formatTrophyRarity,
  formatTrophyTier,
} from "@/src/lib/copy";
import { formatNumber, formatXPDelta } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const CATEGORIES: readonly TrophyCategoryFilter[] = [
  "all",
  "consistency",
  "strength",
  "endurance",
  "nutrition",
  "hydration",
  "community",
  "exploration",
];

export interface TrophyGridSectionProps {
  readonly trophies: readonly TrophyItem[];
  readonly selectedCategory: TrophyCategoryFilter;
  readonly onSelectCategory: (category: TrophyCategoryFilter) => void;
  readonly unlockedCount: number;
  readonly totalTrophies: number;
}

function tierTone(tier: string): "lime" | "cyan" | "ai" | "warning" | "neutral" {
  switch (tier.toLowerCase()) {
    case "platinum":
      return "ai";
    case "gold":
      return "warning";
    case "silver":
      return "cyan";
    case "bronze":
      return "lime";
    default:
      return "neutral";
  }
}

export function TrophyGridSection({
  trophies,
  selectedCategory,
  onSelectCategory,
  unlockedCount,
  totalTrophies,
}: TrophyGridSectionProps) {
  const { palette } = useTheme();
  const filtered =
    selectedCategory === "all"
      ? trophies
      : trophies.filter((item) => item.category.toLowerCase() === selectedCategory);

  return (
    <View style={styles.root}>
      <VitalSurface elevated style={styles.summaryCard}>
        <View style={styles.rowBetween}>
          <View style={styles.rowInline}>
            <Award size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Milestone Collection</Text>
          </View>
          <Badge
            testID="trophy-unlocked-summary"
            tone="lime"
            label={`${formatNumber(unlockedCount)} of ${formatNumber(totalTrophies)} unlocked`}
          />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Earned through real workouts, hydration, nutrition, recovery, and community support.
        </Text>
      </VitalSurface>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              testID={`trophy-cat-${cat}`}
              onPress={() => onSelectCategory(cat)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentLime : palette.surfaceElevated,
                  borderColor: active ? palette.accentLime : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  {
                    color: active ? palette.accentLimeInk : palette.textPrimary,
                    fontWeight: "700",
                  },
                ]}
              >
                {formatTrophyCategory(cat)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState
          title="No trophies in this category yet"
          description="Try another filter or explore new daily activities across Fuel, Flow, Train, and Rest."
          accent="ai"
        />
      ) : (
        <View style={styles.list}>
          {filtered.map((item) => {
            const masked = item.is_secret && !item.unlocked;
            const title = masked ? "Secret Trophy" : item.name;
            const description = masked
              ? "Keep nurturing calm daily habits to reveal this surprise."
              : item.description;
            const target = Math.max(1, item.target_value || 1);
            const progress = masked ? 0 : Math.min(target, Math.max(0, item.progress_value || 0));
            const pct = item.unlocked ? 100 : Math.round((progress / target) * 100);

            return (
              <VitalSurface
                key={item.code}
                testID={`trophy-card-${item.code}`}
                elevated={item.unlocked}
                style={styles.trophyCard}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.titleBlock}>
                    <View style={styles.rowInline}>
                      {masked ? (
                        <Lock size={15} color={palette.accentAIText} />
                      ) : (
                        <Sparkles
                          size={15}
                          color={item.unlocked ? palette.accentLimeText : palette.textMuted}
                        />
                      )}
                      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{title}</Text>
                    </View>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                      {description}
                    </Text>
                  </View>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                    {formatXPDelta(item.xp_bonus)}
                  </Text>
                </View>

                <View style={styles.badgeRow}>
                  <Badge tone="neutral" label={formatTrophyCategory(item.category)} />
                  {masked ? (
                    <Badge tone="ai" label="Secret" />
                  ) : (
                    <>
                      <Badge tone={tierTone(item.tier)} label={formatTrophyTier(item.tier)} />
                      <Badge tone="neutral" label={formatTrophyRarity(item.rarity)} />
                    </>
                  )}
                  {item.unlocked ? <Badge tone="success" label="Unlocked" /> : null}
                </View>

                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={`${title} progress`}
                  accessibilityValue={{ min: 0, max: 100, now: pct }}
                  style={styles.progressWrap}
                >
                  <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${pct}%`,
                          backgroundColor: item.unlocked ? palette.accentLime : palette.accentCyan,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                    {masked
                      ? "Hidden"
                      : item.unlocked
                        ? "Completed"
                        : `${formatNumber(progress)} / ${formatNumber(target)}`}
                  </Text>
                </View>
              </VitalSurface>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACING.md },
  summaryCard: { gap: SPACING.xs },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowInline: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  titleBlock: { flex: 1, gap: 3, paddingRight: 8 },
  chipRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: { gap: SPACING.sm },
  trophyCard: { gap: SPACING.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  progressWrap: { gap: 4 },
  track: { height: 7, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
});
