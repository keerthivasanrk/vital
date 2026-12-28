import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldCheck, Sparkles } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { RhythmSummaryResponse } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayRhythmQuickBarProps {
  readonly rhythm: RhythmSummaryResponse | null | undefined;
  readonly graceDaysRemaining: number;
  readonly applyingRecoveryPass?: boolean;
  readonly onUseRecoveryPass?: () => void;
  readonly onOpenFlexCard?: () => void;
}

export function TodayRhythmQuickBar({
  rhythm,
  graceDaysRemaining,
  applyingRecoveryPass = false,
  onUseRecoveryPass,
  onOpenFlexCard,
}: TodayRhythmQuickBarProps) {
  const { palette } = useTheme();
  const isPaused = rhythm?.status === "paused";
  const passesLeft = rhythm?.recovery_passes_remaining ?? graceDaysRemaining;
  const passAppliedToday = Boolean(rhythm?.pass_applied_today);

  if (!rhythm && !onUseRecoveryPass && !onOpenFlexCard) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {isPaused ? (
        <Banner
          testID="rhythm-paused-banner"
          tone="info"
          title="Rhythm paused"
          message={
            rhythm?.comeback_message ?? "Rhythm paused — ready for one small step today?"
          }
        />
      ) : null}

      <View style={styles.rowBetween}>
        <View style={styles.passesCopy}>
          <ShieldCheck size={14} color={palette.accentCyan} />
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            Recovery Passes: {formatNumber(passesLeft)} left
          </Text>
        </View>
        <View style={styles.actions}>
          {onUseRecoveryPass ? (
            <VitalButton
              testID="use-recovery-pass-btn"
              label={passAppliedToday ? "Pass applied" : "Use Recovery Pass"}
              variant="secondary"
              compact
              loading={applyingRecoveryPass}
              disabled={passAppliedToday || passesLeft <= 0}
              onPress={onUseRecoveryPass}
            />
          ) : null}
          {onOpenFlexCard ? (
            <VitalButton
              testID="hero-flex-card-btn"
              label="Flex Card"
              variant="ghost"
              compact
              icon={<Sparkles size={14} color={palette.accentLimeText} />}
              onPress={onOpenFlexCard}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  passesCopy: { flexDirection: "row", alignItems: "center", gap: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
});
