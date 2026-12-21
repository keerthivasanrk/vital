import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Camera, SlidersHorizontal } from "lucide-react-native";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NutritionSummary } from "@/src/lib/api";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { RADII, TYPE } from "@/src/theme/tokens";

interface FuelHeroCardProps {
  readonly summary: NutritionSummary | null;
  readonly onScanFood: () => void;
  readonly onOpenTargets: () => void;
}

export function FuelHeroCard({ summary, onScanFood, onOpenTargets }: FuelHeroCardProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackHero = fontScale >= 1.5;

  const calProgress =
    summary && summary.targets.calories > 0
      ? summary.consumed.calories / summary.targets.calories
      : 0;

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
          label={formatNumber(Math.round(summary?.consumed.calories ?? 0))}
          sublabel={`/ ${formatCalories(summary?.targets.calories ?? 2000)}`}
        />
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
          FUEL · ADAPTIVE NUTRITION
        </Text>
        <Text style={[TYPE.bodyStrong, styles.tabular, { color: palette.textPrimary }]}>
          {formatGrams(summary?.remaining.protein_g ?? 0)} protein remaining today
        </Text>
        <View style={styles.heroActions}>
          <VitalButton
            label="Scan Your Food"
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
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
