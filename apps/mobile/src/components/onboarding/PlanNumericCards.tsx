import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Droplets, Flame, Footprints, HelpCircle, SlidersHorizontal } from "lucide-react-native";
import { Badge, Card, MacroTriple, SecondaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import type { AuraPlanResponse, AuraPlanTarget, TargetExplanation } from "@/src/lib/api";
import { formatHydrationMl, formatHydrationTotal, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface PlanNumericCardsProps {
  readonly plan: AuraPlanResponse;
  readonly target: AuraPlanTarget;
  readonly onInspectExplanation: (exp: TargetExplanation) => void;
  readonly onOpenAdjust: () => void;
}

export function PlanNumericCards({
  plan,
  target,
  onInspectExplanation,
  onOpenAdjust,
}: PlanNumericCardsProps) {
  const { palette } = useTheme();

  return (
    <>
      <Card variant="hero" domain="fuel" style={styles.card}>
        <View style={styles.rowHeader}>
          <Flame size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Daily Energy Range
          </Text>
          {plan.conservative_mode ? <Badge tone="ai" label="Conservative" /> : null}
        </View>

        <Text style={[TYPE.h1, TABULAR_NUMS, { color: palette.textPrimary }]}>
          {plan.calorie_range
            ? `${formatNumber(plan.calorie_range.min)}–${formatNumber(plan.calorie_range.max)} kcal/day`
            : `${formatNumber(target.calorie_target_kcal ?? 0)} kcal/day`}
        </Text>

        {plan.bmr_uncertainty_note ? (
          <Text
            testID="plan-bmr-uncertainty-note"
            style={[TYPE.caption, { color: palette.textSecondary }]}
          >
            {plan.bmr_uncertainty_note}
          </Text>
        ) : null}

        {plan.explanations.calories ? (
          <SecondaryButton
            testID="why-btn-calories"
            compact
            label={i18n.t("auraPlan.whyNumber")}
            icon={<HelpCircle size={15} color={palette.textPrimary} />}
            onPress={() => onInspectExplanation(plan.explanations.calories)}
          />
        ) : null}
      </Card>

      <Card variant="standard" domain="fuel" style={styles.card}>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
          Protein &amp; Macro Balance
        </Text>
        <MacroTriple
          proteinG={target.protein_g ?? 0}
          carbsG={target.carbs_g ?? 0}
          fatG={target.fat_g ?? 0}
        />
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Fibre baseline: &gt;= {formatNumber(target.fibre_g ?? 25)} g/day
        </Text>
        {plan.explanations.protein_macros ? (
          <SecondaryButton
            testID="why-btn-protein_macros"
            compact
            label={i18n.t("auraPlan.whyNumber")}
            icon={<HelpCircle size={15} color={palette.textPrimary} />}
            onPress={() => onInspectExplanation(plan.explanations.protein_macros)}
          />
        ) : null}
      </Card>

      <Card variant="standard" domain="flow" style={styles.card}>
        <View style={styles.rowHeader}>
          <Droplets size={18} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Hydration Target
          </Text>
        </View>
        <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
          {formatHydrationMl(target.hydration_ml)} ({formatHydrationTotal(target.hydration_ml)})
        </Text>
        {plan.explanations.hydration ? (
          <SecondaryButton
            testID="why-btn-hydration"
            compact
            label={i18n.t("auraPlan.whyNumber")}
            icon={<HelpCircle size={15} color={palette.textPrimary} />}
            onPress={() => onInspectExplanation(plan.explanations.hydration)}
          />
        ) : null}
      </Card>

      <Card variant="standard" domain="train" style={styles.card}>
        <View style={styles.rowHeader}>
          <Footprints size={18} color={palette.accentAI} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Movement &amp; Sleep
          </Text>
        </View>
        <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
          {formatNumber(target.daily_steps_target)} steps/day
        </Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          150–300 min/wk aerobic · 2+ strength days · 7–9 h nightly sleep
        </Text>
        {plan.explanations.activity_sleep ? (
          <SecondaryButton
            testID="why-btn-activity_sleep"
            compact
            label={i18n.t("auraPlan.whyNumber")}
            icon={<HelpCircle size={15} color={palette.textPrimary} />}
            onPress={() => onInspectExplanation(plan.explanations.activity_sleep)}
          />
        ) : null}
      </Card>

      <SecondaryButton
        testID="adjust-targets-btn"
        label="Adjust targets"
        icon={<SlidersHorizontal size={16} color={palette.textPrimary} />}
        onPress={onOpenAdjust}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
});
