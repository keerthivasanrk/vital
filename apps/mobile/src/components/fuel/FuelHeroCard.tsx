import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Camera, SlidersHorizontal } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { AuraPlanResponse, NutritionSummary, TargetMode } from "@/src/lib/api";
import { formatTargetMode } from "@/src/lib/copy";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelHeroCardProps {
  readonly summary: NutritionSummary | null;
  readonly auraPlan?: AuraPlanResponse | null;
  readonly noNumbersMode?: boolean;
  readonly targetMode?: TargetMode;
  readonly onScanFood: () => void;
  readonly onOpenTargets: () => void;
}

export function FuelHeroCard({
  summary,
  auraPlan,
  noNumbersMode = false,
  targetMode = "recommended",
  onScanFood,
  onOpenTargets,
}: FuelHeroCardProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackHero = fontScale >= 1.5;

  const calRange = auraPlan?.calorie_range ?? summary?.calorie_range ?? null;
  const calProgress =
    !noNumbersMode && summary && summary.targets.calories > 0
      ? summary.consumed.calories / summary.targets.calories
      : noNumbersMode && summary && summary.meal_count > 0
        ? Math.min(1, summary.meal_count / 3)
        : 0;

  const rangeText = calRange
    ? `${formatNumber(calRange.min)}–${formatNumber(calRange.max)} kcal`
    : formatCalories(summary?.targets.calories ?? 2000);

  return (
    <VitalSurface
      elevated
      style={{
        ...styles.hero,
        flexDirection: stackHero ? "column" : "row",
        alignItems: stackHero ? "stretch" : "center",
      }}
    >
      <View style={stackHero ? { alignSelf: "center" } : undefined}>
        <ProgressRing
          size={104}
          progress={calProgress}
          color={palette.accentLime}
          label={
            noNumbersMode
              ? "Calm"
              : formatNumber(Math.round(summary?.consumed.calories ?? 0))
          }
          sublabel={noNumbersMode ? "No-Numbers" : `/ ${rangeText}`}
        />
      </View>
      <View style={{ flex: 1, gap: SPACING.sm }}>
        <View style={styles.badgeRow}>
          <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
            FUEL · ADAPTIVE NUTRITION
          </Text>
          <Badge
            tone={targetMode === "custom" ? "cyan" : "lime"}
            label={formatTargetMode(targetMode)}
          />
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {i18n.t("fuel.bestFitPlan")} · Adults 18+ wellness guidance
        </Text>

        {noNumbersMode ? (
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Focus on steady, balanced meals today
          </Text>
        ) : (
          <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatGrams(summary?.remaining.protein_g ?? 0)} protein remaining today
          </Text>
        )}

        <View style={styles.heroActions}>
          <VitalButton
            label={i18n.t("fuel.scanFood")}
            compact
            icon={<Camera size={16} color={palette.accentLimeInk} />}
            onPress={onScanFood}
          />
          <Pressable
            onPress={onOpenTargets}
            accessibilityRole="button"
            accessibilityLabel="Customize nutrition targets"
            style={[styles.iconBox, { backgroundColor: palette.surface }]}
          >
            <SlidersHorizontal size={18} color={palette.textPrimary} />
          </Pressable>
        </View>
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 16 },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  iconBox: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
