import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Camera, Droplets, Dumbbell, Utensils } from "lucide-react-native";
import { TodayRestSummaryCard } from "@/src/components/today/TodayRestSummaryCard";
import { TodaySummaryCardShell } from "@/src/components/today/TodaySummaryCardShell";
import type { TodayWorkoutSummary } from "@/src/components/today/todayTypes";
import { PrimaryButton, SecondaryButton } from "@/src/components/ui/Button";
import { Chip } from "@/src/components/ui/Chip";
import { MacroTriple } from "@/src/components/ui/MacroTriple";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationToday, NutritionSummary, RecoveryOverviewResponse } from "@/src/lib/api";
import { formatTrainingStyle, formatWorkoutStatus } from "@/src/lib/copy";
import {
  formatCalories,
  formatHydrationChip,
  formatHydrationMl,
  formatHydrationTotal,
  formatNumber,
} from "@/src/lib/format";
import { getAuraDomainTokens, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const QUICK_HYDRATION_ML = [150, 250, 500] as const;

export interface TodaySummaryCardsProps {
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workout: TodayWorkoutSummary | null;
  readonly recovery?: RecoveryOverviewResponse | null;
  readonly loggingWaterMl: number | null;
  readonly onQuickWater?: (ml: number) => void;
  readonly onQuickLogWater?: (ml: number) => void;
}

function clampRatio(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Math.max(0, Math.min(1, num / den));
}

export function TodaySummaryCards({
  nutrition,
  hydration,
  workout,
  recovery,
  loggingWaterMl,
  onQuickWater,
  onQuickLogWater,
}: TodaySummaryCardsProps) {
  const router = useRouter();
  const { palette } = useTheme();

  const handleWater = onQuickWater ?? onQuickLogWater ?? (() => {});
  const fuelTokens = getAuraDomainTokens(palette.mode, "fuel");
  const flowTokens = getAuraDomainTokens(palette.mode, "flow");
  const trainTokens = getAuraDomainTokens(palette.mode, "train");

  const consumedCal = Math.round(nutrition?.consumed.calories ?? 0);
  const targetCal = nutrition?.targets.calories ?? 2000;
  const remainingCal = nutrition?.remaining.calories ?? Math.max(0, targetCal - consumedCal);
  const loggedMl = hydration?.logged_ml ?? 0;
  const targetMl = hydration?.target_ml ?? 2500;
  const remainingMl = hydration?.remaining_ml ?? Math.max(0, targetMl - loggedMl);
  const trainRatio =
    workout?.status === "completed" ? 1 : workout?.status === "in_progress" ? 0.5 : 0;

  return (
    <View style={styles.stack}>
      <TodaySummaryCardShell
        testID="summary-fuel-card"
        domain="fuel"
        title="FUEL · Nutrition"
        headerA11yLabel="Open FUEL nutrition"
        icon={<Utensils size={18} color={fuelTokens.accent} />}
        onOpenSection={() => router.push("/fuel")}
        headline={
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatNumber(consumedCal)}{" "}
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              / {formatCalories(targetCal)}
            </Text>
          </Text>
        }
        subtext={`${formatCalories(remainingCal)} estimated remaining`}
        progressLabel="Daily calorie estimate"
        progressRatio={clampRatio(consumedCal, targetCal)}
      >
        <MacroTriple
          compact
          proteinG={nutrition?.consumed.protein_g ?? 0}
          proteinTargetG={nutrition?.targets.protein_g ?? 120}
          carbsG={nutrition?.consumed.carbs_g ?? 0}
          carbsTargetG={nutrition?.targets.carbs_g ?? 220}
          fatG={nutrition?.consumed.fat_g ?? 0}
          fatTargetG={nutrition?.targets.fat_g ?? 65}
        />
        <View style={styles.actionFooter}>
          <PrimaryButton
            label="Scan Food"
            compact
            icon={<Camera size={16} color={palette.accentLimeInk} />}
            onPress={() =>
              router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })
            }
          />
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            Estimated — ranges, not guarantees · 18+ wellness guidance
          </Text>
        </View>
      </TodaySummaryCardShell>

      <TodaySummaryCardShell
        testID="summary-flow-card"
        domain="flow"
        title="FLOW · Hydration"
        headerA11yLabel="Open FLOW hydration"
        icon={<Droplets size={18} color={flowTokens.accent} />}
        onOpenSection={() => router.push("/flow")}
        headline={
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatHydrationTotal(loggedMl)}{" "}
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              / {formatHydrationTotal(targetMl)}
            </Text>
          </Text>
        }
        subtext={`${formatHydrationMl(remainingMl)} remaining today`}
        progressLabel="Daily hydration"
        progressRatio={clampRatio(loggedMl, targetMl)}
      >
        <View style={styles.chipRow}>
          {QUICK_HYDRATION_ML.map((ml) => (
            <Chip
              key={ml}
              testID={`quick-water-chip-${ml}`}
              domain="flow"
              label={formatHydrationChip(ml)}
              selected={loggingWaterMl === ml}
              loading={loggingWaterMl === ml}
              disabled={loggingWaterMl !== null}
              accessibilityLabel={`Quick log ${formatHydrationChip(ml)}`}
              onPress={() => handleWater(ml)}
            />
          ))}
        </View>
        <View style={styles.actionFooter}>
          <View style={styles.flowActionsRow}>
            <SecondaryButton label="Open Flow" compact onPress={() => router.push("/flow")} />
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/camera-verify",
                  params: { activityType: "drinking_water" },
                })
              }
              accessibilityRole="button"
              accessibilityLabel="Optional hydration container photo"
              style={styles.photoLink}
            >
              <Camera size={15} color={flowTokens.accent} />
              <Text style={[TYPE.caption, { color: flowTokens.accent, fontWeight: "600" }]}>
                Optional photo
              </Text>
            </Pressable>
          </View>
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            Photo logs container presence &amp; confirmed volume only.
          </Text>
        </View>
      </TodaySummaryCardShell>

      <TodaySummaryCardShell
        testID="summary-train-card"
        domain="train"
        title="TRAIN · Session"
        headerA11yLabel="Open TRAIN fitness engine"
        icon={<Dumbbell size={18} color={trainTokens.accent} />}
        onOpenSection={() => router.push("/train")}
        headline={
          <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {workout ? workout.title : "Personal Training Engine"}
          </Text>
        }
        subtext={
          workout
            ? [
                workout.session_minutes ? `${workout.session_minutes} min` : null,
                formatTrainingStyle(workout.training_style),
                `${workout.planned_exercises.length} exercises`,
                formatWorkoutStatus(workout.status),
              ]
                .filter(Boolean)
                .join(" · ")
            : "Generate your Gym, Calisthenics, Home, or Cardio plan"
        }
        progressLabel="Workout completion"
        progressRatio={trainRatio}
      >
        <View style={styles.actionFooter}>
          <SecondaryButton
            label={workout ? "Start Session" : "Open Train"}
            compact
            onPress={() => router.push("/train")}
          />
        </View>
      </TodaySummaryCardShell>

      <TodayRestSummaryCard recovery={recovery} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  actionFooter: { gap: SPACING.xs },
  flowActionsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.md },
  photoLink: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
});
