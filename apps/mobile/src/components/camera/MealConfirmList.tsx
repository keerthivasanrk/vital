import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Minus, Plus, SlidersHorizontal } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatCookingRichness } from "@/src/lib/copy";
import {
  formatCalories,
  formatGrams,
  formatPortionRange,
  type PortionCandidate,
} from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface MealConfirmListProps {
  readonly candidates: readonly PortionCandidate[];
  readonly cookingRichness: string;
  readonly isDemo: boolean;
  readonly demoNotice?: string | null;
  readonly modeBadge?: string;
  readonly photoRetained?: boolean;
  readonly noNumbersMode?: boolean;
  readonly onAdjustWeight: (index: number, deltaG: number) => void;
  readonly onOpenMealBuilder?: () => void;
}

export function MealConfirmList({
  candidates,
  cookingRichness,
  isDemo,
  demoNotice,
  modeBadge,
  photoRetained = false,
  noNumbersMode = false,
  onAdjustWeight,
  onOpenMealBuilder,
}: MealConfirmListProps) {
  const { palette } = useTheme();
  const totalCalories = candidates.reduce((sum, c) => sum + c.calories, 0);
  const totalProtein = candidates.reduce((sum, c) => sum + c.protein_g, 0);
  const badgeText = modeBadge || i18n.t("fuel.photoAssistBadge");

  return (
    <View style={styles.list}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
          Confirm &amp; Edit Detected Foods
        </Text>
        <Badge tone="ai" label={badgeText} />
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {photoRetained
          ? "Photo saved to your private evidence archive."
          : "Transient photo — deleted automatically after estimation unless saved"}
      </Text>

      {isDemo ? (
        <View style={styles.demoRow}>
          <DemoBadge visible />
          {demoNotice ? (
            <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
              {demoNotice}
            </Text>
          ) : null}
        </View>
      ) : null}

      {noNumbersMode ? (
        <Text style={[TYPE.secondary, { color: palette.accentLimeText, fontWeight: "700" }]}>
          Calm view ({formatCookingRichness(cookingRichness)}) — confirm ingredients below
        </Text>
      ) : (
        <Text
          style={[
            TYPE.secondary,
            styles.tabular,
            { color: palette.accentLimeText, fontWeight: "700" },
          ]}
        >
          Total: {formatCalories(totalCalories)} · {formatGrams(totalProtein)} protein (
          {formatCookingRichness(cookingRichness)})
        </Text>
      )}

      {candidates.map((c, idx) => (
        <VitalSurface key={`${c.food_id}-${idx}`} style={styles.mealRow}>
          <View style={styles.infoCol}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {c.canonical_name}
            </Text>
            {noNumbersMode ? (
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                Portion estimate ready — adjust or edit in Meal Builder
              </Text>
            ) : (
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                Est. {formatGrams(c.estimated_quantity_g)} (
                {formatPortionRange(
                  c.confidence_low_g,
                  c.estimated_quantity_g,
                  c.confidence_high_g
                )}
                ) · ~{formatCalories(c.calories)} · {formatGrams(c.protein_g)} P
              </Text>
            )}
          </View>
          <View style={styles.stepperCol}>
            <Pressable
              onPress={() => onAdjustWeight(idx, -25)}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${c.canonical_name} portion by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Minus size={14} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => onAdjustWeight(idx, 25)}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${c.canonical_name} portion by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Plus size={14} color={palette.textPrimary} />
            </Pressable>
          </View>
        </VitalSurface>
      ))}

      {onOpenMealBuilder ? (
        <SecondaryButton
          testID="open-in-meal-builder-btn"
          label="Open in Meal Builder"
          icon={<SlidersHorizontal size={16} color={palette.textPrimary} />}
          onPress={onOpenMealBuilder}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.sm,
  },
  demoRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACING.sm },
  mealRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  infoCol: { flex: 1, minWidth: 160, gap: 2 },
  stepperCol: { flexDirection: "row", gap: 6 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
