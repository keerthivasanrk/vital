import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { HelpCircle } from "lucide-react-native";
import { AdjustTargetsSheet } from "@/src/components/onboarding/AdjustTargetsSheet";
import { PlanNumericCards } from "@/src/components/onboarding/PlanNumericCards";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { WhyThisNumberSheet } from "@/src/components/onboarding/WhyThisNumberSheet";
import {
  Banner,
  Card,
  ErrorBanner,
  SecondaryButton,
  SkeletonGroup,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  AuraPlanResponse,
  CustomizeTargetsResponse,
  TargetExplanation,
} from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingPlanRevealStepProps {
  readonly plan: AuraPlanResponse | null;
  readonly planLoading: boolean;
  readonly planError: string | null;
  readonly onReloadPlan: () => void;
  readonly onCustomizeTargets: (payload: Record<string, number>) => Promise<CustomizeTargetsResponse>;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
}

export function OnboardingPlanRevealStep({
  plan,
  planLoading,
  planError,
  onReloadPlan,
  onCustomizeTargets,
  error,
  saving,
  onBack,
  onNext,
}: OnboardingPlanRevealStepProps) {
  const { palette } = useTheme();
  const [selectedExp, setSelectedExp] = useState<TargetExplanation | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const showQualitative = Boolean(plan && (plan.no_numbers_mode || plan.is_qualitative_baseline));
  const explanationList = plan ? Object.values(plan.explanations) : [];
  const target = plan?.active_target ?? null;

  return (
    <StepShell
      step={11}
      title={i18n.t("auraPlan.title")}
      subtitle="Transparent targets anchored to WHO, ACSM, ICMR-NIN 2024, and ISSN."
      whyWeAsk="Every baseline is computed deterministically so you can inspect formulas, uncertainty bounds, and adjust within safe guardrails."
      error={error}
      primaryLoading={saving}
      primaryDisabled={planLoading || !plan}
      onBack={onBack}
      onPrimary={onNext}
    >
      {planLoading && !plan ? (
        <Card variant="standard">
          <SkeletonGroup lines={6} />
        </Card>
      ) : planError && !plan ? (
        <ErrorBanner message={planError} onRetry={onReloadPlan} />
      ) : plan ? (
        <View style={styles.stack}>
          {plan.conservative_mode ? (
            <Banner
              testID="plan-conservative-banner"
              tone="safety"
              title="Conservative Mode Active"
              message={
                plan.conservative_notices.join(" ") || i18n.t("screening.conservativeNotice")
              }
            />
          ) : null}

          {showQualitative ? (
            <>
              <Banner
                testID="plan-qualitative-banner"
                tone="info"
                title={
                  plan.no_numbers_mode ? i18n.t("onboarding.noNumbersTitle") : "Qualitative Baseline"
                }
                message={
                  plan.no_numbers_mode
                    ? "Numeric calorie and weight values are hidden. Focus on steady meals, hydration, movement, and rest."
                    : "Body measurements skipped. Hydration and habit goals are ready without numeric calorie counting."
                }
              />
              {explanationList.map((card) => (
                <Card key={card.key} testID={`qual-card-${card.key}`} variant="standard" style={styles.card}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{card.title}</Text>
                  {card.value !== null && !plan.no_numbers_mode ? (
                    <Text style={[TYPE.h3, { color: palette.accentLimeText }]}>
                      {String(card.value)} {card.unit}
                    </Text>
                  ) : null}
                  <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                    {card.formula}
                  </Text>
                  <SecondaryButton
                    testID={`why-btn-${card.key}`}
                    compact
                    label={i18n.t("auraPlan.whyNumber")}
                    icon={<HelpCircle size={15} color={palette.textPrimary} />}
                    onPress={() => setSelectedExp(card)}
                  />
                </Card>
              ))}
            </>
          ) : target ? (
            <PlanNumericCards
              plan={plan}
              target={target}
              onInspectExplanation={setSelectedExp}
              onOpenAdjust={() => setAdjustOpen(true)}
            />
          ) : null}

          <Banner tone="info" message={plan.non_diagnostic_notice} />
        </View>
      ) : null}

      <WhyThisNumberSheet
        explanation={selectedExp}
        references={plan?.references ?? []}
        onClose={() => setSelectedExp(null)}
      />

      <AdjustTargetsSheet
        visible={adjustOpen}
        target={target}
        onClose={() => setAdjustOpen(false)}
        onSave={onCustomizeTargets}
      />
    </StepShell>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  card: { gap: SPACING.sm },
});
