import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Moon, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, SPACING, TYPE } from "@/src/theme/tokens";

export interface RestPlannedDayCardProps {
  readonly isPlannedRecoveryDay: boolean;
  readonly graceDaysRemaining: number;
  readonly busy: boolean;
  readonly onActivatePlannedDay: () => void;
}

export function RestPlannedDayCard({
  isPlannedRecoveryDay,
  graceDaysRemaining,
  busy,
  onActivatePlannedDay,
}: RestPlannedDayCardProps) {
  const { palette } = useTheme();
  const restTokens = getAuraDomainTokens(palette.mode, "rest");

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Moon size={18} color={restTokens.accent} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Recovery Passes &amp; Rest Day</Text>
        </View>
        <Badge
          testID="rest-grace-days-badge"
          tone="ai"
          icon={<Sparkles size={12} color={palette.accentAIText} />}
          label={i18n.t("rest.recoveryPasses", { count: graceDaysRemaining })}
        />
      </View>

      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        {i18n.t("rest.momentumDignity")}
      </Text>

      <VitalButton
        testID="rest-planned-day-btn"
        label={
          isPlannedRecoveryDay
            ? i18n.t("rest.plannedRecoveryActive")
            : i18n.t("rest.plannedRecoveryBtn")
        }
        variant={isPlannedRecoveryDay ? "secondary" : "ai"}
        disabled={isPlannedRecoveryDay || busy}
        loading={busy}
        onPress={onActivatePlannedDay}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
});
