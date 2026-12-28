import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Card } from "@/src/components/ui/Card";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { DailyDropStatusResponse } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface TodayDailyDropCardProps {
  readonly dailyDrop: DailyDropStatusResponse | null;
  readonly claiming: boolean;
  readonly onClaim: () => void;
}

export function TodayDailyDropCard({
  dailyDrop,
  claiming,
  onClaim,
}: TodayDailyDropCardProps) {
  const { palette } = useTheme();

  if (!dailyDrop || !dailyDrop.enabled) {
    return null;
  }

  const rewardLabel = `+${formatNumber(dailyDrop.xp_reward || 20)} XP Spark`;

  return (
    <Card testID="today-daily-drop-card" variant="compact" domain="vita">
      <View style={styles.rowBetween}>
        <View style={styles.copyBlock}>
          <View style={styles.badgeRow}>
            <Badge
              tone="ai"
              icon={<Sparkles size={12} color={palette.accentAIText} />}
              label="Daily Drop"
            />
            {dailyDrop.claimed_today ? (
              <Badge
                testID="daily-drop-earned-badge"
                tone="lime"
                icon={<CheckCircle2 size={12} color={palette.accentLimeText} />}
                label="Earned today"
              />
            ) : (
              <Badge tone="cyan" label={rewardLabel} />
            )}
          </View>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {dailyDrop.claimed_today
              ? "Earned today"
              : dailyDrop.eligible
                ? "Your Daily Drop is ready"
                : "Complete any mission today"}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {dailyDrop.claimed_today
              ? "One calm daily appreciation reward claimed — zero countdown pressure."
              : dailyDrop.eligible
                ? "Claim your bounded daily check-in appreciation spark."
                : "Log a meal, hydration, workout, or recovery check-in to unlock your spark."}
          </Text>
        </View>

        {!dailyDrop.claimed_today && dailyDrop.eligible ? (
          <VitalButton
            testID="daily-drop-claim-btn"
            label={rewardLabel}
            compact
            variant="ai"
            loading={claiming}
            onPress={onClaim}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
  },
  copyBlock: { flex: 1, minWidth: 180, gap: 4 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
