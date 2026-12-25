import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ArrowRight, Check } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { WorkoutPlanProposalResponse } from "@/src/lib/api";
import { formatReadinessBand, formatTrainingStyle } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface PlanProposalSheetProps {
  readonly proposal: WorkoutPlanProposalResponse | null;
  readonly confirming: boolean;
  readonly errorMsg: string | null;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

export function PlanProposalSheet({
  proposal,
  confirming,
  errorMsg,
  onConfirm,
  onClose,
}: PlanProposalSheetProps) {
  const { palette } = useTheme();
  const plan = proposal?.proposal;
  const diff = proposal?.diff;
  const firstDay = plan?.plan_structure[0];
  const isDeload = Boolean(proposal?.is_deload || plan?.is_deload);
  const readinessAdj = proposal?.readiness_adjustment;

  return (
    <VitalBottomSheet
      visible={Boolean(proposal)}
      onClose={onClose}
      title="Review Plan Proposal"
      subtitle={
        plan
          ? `${formatTrainingStyle(plan.training_style)} · ${formatNumber(plan.weekly_days)} days/wk`
          : undefined
      }
    >
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={onConfirm} retryLabel="Retry Apply" /> : null}

      {plan && diff ? (
        <>
          {readinessAdj ? (
            <Banner
              testID="proposal-readiness-banner"
              tone="warning"
              title={`Readiness: ${formatReadinessBand(readinessAdj.band)} (${formatNumber(readinessAdj.score)})`}
              message={readinessAdj.hint || readinessAdj.recommendation}
            />
          ) : null}

          <VitalSurface elevated style={{ gap: SPACING.sm }}>
            <View style={styles.diffRow}>
              <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
                PROPOSED CHANGES
              </Text>
              {proposal?.week_number ? (
                <Badge tone="neutral" label={`Week ${formatNumber(proposal.week_number)}`} />
              ) : null}
              {isDeload ? (
                <Badge testID="proposal-deload-badge" tone="cyan" label="Deload (~55% Sets)" />
              ) : null}
            </View>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{plan.title}</Text>

            <View style={styles.diffRow}>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                {diff.previous_training_style
                  ? formatTrainingStyle(diff.previous_training_style)
                  : "No active style"}
              </Text>
              <ArrowRight size={14} color={palette.accentLimeText} />
              <Text style={[TYPE.bodyStrong, { color: palette.accentLimeText }]}>
                {formatTrainingStyle(diff.new_training_style)}
              </Text>
            </View>

            <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
              Schedule:{" "}
              {diff.previous_weekly_days !== null
                ? `${formatNumber(diff.previous_weekly_days)} days/wk`
                : "New"}{" "}
              → {formatNumber(diff.new_weekly_days)} days/wk ·{" "}
              {formatNumber(plan.session_minutes)} min/session
            </Text>

            {diff.replaces_plan_title ? (
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                Replaces active plan: {diff.replaces_plan_title}
              </Text>
            ) : null}

            {diff.cancels_today_session_ids.length > 0 ? (
              <Text style={[TYPE.caption, { color: palette.warningText }]}>
                Will replace {formatNumber(diff.cancels_today_session_ids.length)} unfinished workout
                session(s) scheduled today.
              </Text>
            ) : null}
          </VitalSurface>

          {firstDay ? (
            <VitalSurface style={{ gap: SPACING.sm }}>
              <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
                DAY {formatNumber(firstDay.day)} PREVIEW · {firstDay.focus}
              </Text>
              {firstDay.exercises.length === 0 ? (
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  Recovery or mobility day.
                </Text>
              ) : (
                firstDay.exercises.map((ex, idx) => (
                  <View
                    key={`${ex.name}-${idx}`}
                    style={[styles.exerciseRow, { borderBottomColor: palette.divider }]}
                  >
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                      {ex.name}
                    </Text>
                    <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                      {formatNumber(ex.sets)} × {ex.reps}
                    </Text>
                  </View>
                ))
              )}
            </VitalSurface>
          ) : null}

          <VitalButton
            label="Confirm & Apply"
            loading={confirming}
            icon={<Check size={16} color={palette.accentLimeInk} />}
            onPress={onConfirm}
          />
          <VitalButton
            label="Cancel"
            variant="secondary"
            disabled={confirming}
            onPress={onClose}
          />
        </>
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  diffRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
  },
  exerciseRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
