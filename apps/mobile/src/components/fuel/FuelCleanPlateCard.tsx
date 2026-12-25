import React from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CleanPlateStatus } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelCleanPlateCardProps {
  readonly status: CleanPlateStatus | null;
  readonly loading: boolean;
  readonly onMarkToday: () => void;
}

export function FuelCleanPlateCard({
  status,
  loading,
  onMarkToday,
}: FuelCleanPlateCardProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackLayout = fontScale >= 1.5;

  const completed = status?.completed_days ?? 0;
  const target = status?.target_days ?? 30;
  const progress = target > 0 ? Math.min(1, completed / target) : 0;
  const loggedToday = Boolean(status?.logged_today);

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("fuel.cleanPlateTitle")}
        </Text>
        {loggedToday ? <Badge tone="lime" label="Logged Today" /> : null}
      </View>

      <View
        style={[
          styles.bodyRow,
          {
            flexDirection: stackLayout ? "column" : "row",
            alignItems: stackLayout ? "stretch" : "center",
          },
        ]}
      >
        <View style={stackLayout ? { alignSelf: "center" } : undefined}>
          <ProgressRing
            size={88}
            progress={progress}
            color={palette.accentLime}
            label={`${formatNumber(completed)}/${formatNumber(target)}`}
            sublabel="days"
          />
        </View>
        <View style={{ flex: 1, gap: SPACING.xs + 2 }}>
          <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {i18n.t("fuel.cleanPlateDays", {
              completed: formatNumber(completed),
              target: formatNumber(target),
            })}
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {status?.grace_message || i18n.t("fuel.cleanPlateGrace")}
          </Text>
        </View>
      </View>

      <VitalButton
        testID="clean-plate-checkin-btn"
        label={loggedToday ? "Clean Plate Logged Today" : "Mark Clean Plate Today"}
        loading={loading}
        disabled={loggedToday}
        icon={<CheckCircle2 size={16} color={palette.accentLimeInk} />}
        onPress={onMarkToday}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  bodyRow: {
    gap: SPACING.md,
  },
});
