import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Camera, ChevronRight, Droplets, Dumbbell, Utensils } from "lucide-react-native";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationToday, NutritionSummary } from "@/src/lib/api";
import { formatWorkoutStatus } from "@/src/lib/copy";
import {
  formatCalories,
  formatHydrationChip,
  formatHydrationMl,
  formatHydrationTotal,
  formatNumber,
} from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const QUICK_HYDRATION_ML = [150, 250, 500] as const;

interface TodaySummaryCardsProps {
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workout: {
    readonly id: string;
    readonly title: string;
    readonly training_style: string;
    readonly status: string;
    readonly planned_exercises: readonly { readonly name: string }[];
  } | null;
  readonly loggingWaterMl: number | null;
  readonly onQuickLogWater: (ml: number) => void;
}

export function TodaySummaryCards({
  nutrition,
  hydration,
  workout,
  loggingWaterMl,
  onQuickLogWater,
}: TodaySummaryCardsProps) {
  const router = useRouter();
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface style={{ gap: SPACING.md }}>
        <Pressable onPress={() => router.push("/fuel")} style={styles.sectionHeader} accessibilityRole="button">
          <View style={styles.titleWithIcon}>
            <Utensils size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>FUEL · Your Daily Nutrition</Text>
          </View>
          <ChevronRight size={18} color={palette.textSecondary} />
        </Pressable>

        <View style={styles.fuelTop}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.h1, styles.tabular, { color: palette.textPrimary }]}>
              {formatNumber(Math.round(nutrition?.consumed.calories ?? 0))}
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                {" "}
                / {formatCalories(nutrition?.targets.calories ?? 2000)}
              </Text>
            </Text>
            <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
              {formatCalories(nutrition?.remaining.calories ?? 0)} estimated remaining
            </Text>
          </View>
          <VitalButton
            label="Scan Food"
            compact
            icon={<Camera size={16} color={palette.accentLimeInk} />}
            onPress={() => router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })}
          />
        </View>

        <NutrientBar label="Protein" consumed={nutrition?.consumed.protein_g ?? 0} target={nutrition?.targets.protein_g ?? 120} unit="g" color={palette.accentLime} />
        <NutrientBar label="Carbohydrates" consumed={nutrition?.consumed.carbs_g ?? 0} target={nutrition?.targets.carbs_g ?? 220} unit="g" color={palette.accentCyan} />
        <NutrientBar label="Fat" consumed={nutrition?.consumed.fat_g ?? 0} target={nutrition?.targets.fat_g ?? 65} unit="g" color={palette.accentAI} />
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Pressable onPress={() => router.push("/flow")} style={styles.sectionHeader} accessibilityRole="button">
          <View style={styles.titleWithIcon}>
            <Droplets size={18} color={palette.accentCyan} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>FLOW · Stay Hydrated</Text>
          </View>
          <ChevronRight size={18} color={palette.textSecondary} />
        </Pressable>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.h2, styles.tabular, { color: palette.textPrimary }]}>
              {formatHydrationTotal(hydration?.logged_ml ?? 0)}{" "}
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                / {formatHydrationTotal(hydration?.target_ml ?? 2500)}
              </Text>
            </Text>
            <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary, marginTop: 2 }]}>
              {formatHydrationMl(hydration?.remaining_ml ?? 2500)} remaining today
            </Text>
          </View>
          <VitalButton
            label="Proof Sip (Camera)"
            variant="secondary"
            compact
            icon={<Camera size={16} color={palette.accentCyan} />}
            onPress={() => router.push({ pathname: "/camera-verify", params: { activityType: "drinking_water" } })}
          />
        </View>
        <View style={styles.quickChipRow}>
          {QUICK_HYDRATION_ML.map((ml) => (
            <Pressable
              key={ml}
              onPress={() => onQuickLogWater(ml)}
              disabled={loggingWaterMl !== null}
              accessibilityRole="button"
              accessibilityLabel={`Quick log ${formatHydrationChip(ml)}`}
              style={[
                styles.waterChip,
                {
                  backgroundColor: palette.accentCyanSoft,
                  borderColor: palette.accentCyan,
                  opacity: loggingWaterMl === ml ? 0.6 : 1,
                },
              ]}
            >
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textPrimary, fontWeight: "700" }]}>
                {formatHydrationChip(ml)}
              </Text>
            </Pressable>
          ))}
        </View>
      </VitalSurface>

      <Pressable onPress={() => router.push("/train")} accessibilityRole="button">
        <VitalSurface style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.titleWithIcon}>
              <Dumbbell size={18} color={palette.accentAI} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>TRAIN · Personal Engine</Text>
            </View>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {workout
                ? `${workout.title} · ${workout.planned_exercises.length} exercises (${formatWorkoutStatus(workout.status)})`
                : "Generate your personalized Gym, Calisthenics, Home, or Cardio plan"}
            </Text>
          </View>
          <ChevronRight size={20} color={palette.textSecondary} />
        </VitalSurface>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  titleWithIcon: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  fuelTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  rowBetween: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  quickChipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  waterChip: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
