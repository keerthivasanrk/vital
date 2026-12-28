import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2, ShieldCheck, Trophy } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { BattleStandings } from "@/src/lib/api";
import {
  formatBattleCategory,
  formatBattleVerificationTier,
  formatBattleVisibility,
  formatHandicapMode,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface BattleStandingsModalProps {
  readonly visible: boolean;
  readonly standings: BattleStandings | null;
  readonly loading: boolean;
  readonly finalizing: boolean;
  readonly finalizeSummary: string | null;
  readonly sheetError: string | null;
  readonly onClose: () => void;
  readonly onFinalize: (challengeId: string) => void;
}

export function BattleStandingsModal({
  visible,
  standings,
  loading,
  finalizing,
  finalizeSummary,
  sheetError,
  onClose,
  onFinalize,
}: BattleStandingsModalProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={standings?.title ?? "Battle Standings"}
      subtitle={
        standings ? `${standings.start_date} – ${standings.end_date}` : "Loading standings..."
      }
    >
      {sheetError ? <ErrorBanner message={sheetError} /> : null}

      {standings ? (
        <>
          <View style={styles.badgeRow}>
            <Badge tone="lime" label={formatBattleCategory(standings.category)} />
            <Badge tone="cyan" label={formatBattleVisibility(standings.visibility)} />
            <Badge tone="ai" label={formatHandicapMode(standings.handicap_mode)} />
          </View>

          {finalizeSummary ? (
            <VitalSurface testID="battle-finalize-summary" elevated style={styles.summaryCard}>
              <CheckCircle2 size={18} color={palette.successText} />
              <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>
                {finalizeSummary}
              </Text>
            </VitalSurface>
          ) : null}

          {standings.entries.length === 0 ? (
            <EmptyState
              title="No entries yet"
              description="Participants will appear here as soon as sessions are logged."
            />
          ) : (
            standings.entries.map((entry) => (
              <VitalSurface key={entry.user_id} elevated style={styles.entryCard}>
                <View style={styles.entryHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {formatNumber(entry.rank)}. {entry.display_name}
                    </Text>
                    {entry.username ? (
                      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                        @{entry.username}
                      </Text>
                    ) : null}
                  </View>
                  <Badge
                    testID={`standing-tier-${entry.user_id}`}
                    tone={entry.verification_tier === "logged" ? "neutral" : "cyan"}
                    label={formatBattleVerificationTier(entry.verification_tier)}
                    icon={<ShieldCheck size={11} color={palette.accentCyan} />}
                  />
                </View>

                <View style={styles.metricsRow}>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    Baseline {formatNumber(entry.baseline_value, { decimals: 1 })} → Current{" "}
                    {formatNumber(entry.current_value, { decimals: 1 })}
                  </Text>
                  <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                    {formatNumber(entry.handicap_score, { decimals: 1 })} pts (+
                    {formatNumber(entry.improvement_pct, { decimals: 1 })}%)
                  </Text>
                </View>
              </VitalSurface>
            ))
          )}

          {standings.is_active && !finalizeSummary ? (
            <VitalButton
              testID="finalize-battle-btn"
              label="Complete & Record Results"
              loading={finalizing}
              icon={<Trophy size={16} color={palette.accentLimeInk} />}
              onPress={() => onFinalize(standings.challenge_id)}
            />
          ) : null}
        </>
      ) : loading ? (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Calculating baseline handicap metrics...
        </Text>
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  summaryCard: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  entryCard: { gap: SPACING.xs + 2 },
  entryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  metricsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
});
