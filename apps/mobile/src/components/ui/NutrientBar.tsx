import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { formatGrams, formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface NutrientBarProps {
  readonly label: string;
  readonly consumed: number;
  readonly target: number;
  readonly unit: string;
  readonly color?: string;
  readonly confidence?: string;
}

function formatAmount(value: number, unit: string): string {
  if (unit === "g") return formatGrams(value, 1);
  return `${formatNumber(value, { decimals: 1 })} ${unit}`;
}

export function NutrientBar({
  label,
  consumed,
  target,
  unit,
  color,
  confidence,
}: NutrientBarProps) {
  const { palette } = useTheme();
  const safeConsumed = Number.isFinite(consumed) ? consumed : 0;
  const safeTarget = Number.isFinite(target) ? target : 0;
  const ratio = safeTarget > 0 ? Math.min(1, Math.max(0, safeConsumed / safeTarget)) : 0;
  const remaining = Math.max(0, Math.round((safeTarget - safeConsumed) * 10) / 10);
  const fill = color ?? palette.accentLime;
  const pct = Math.round(ratio * 100);

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <View style={styles.top}>
        <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
          {label}
        </Text>
        <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
          {formatAmount(safeConsumed, unit)} / {formatAmount(safeTarget, unit)} ·{" "}
          {formatAmount(remaining, unit)} left
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: palette.surfaceElevated }]}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: fill }]} />
      </View>
      {confidence ? (
        <Text style={[TYPE.caption, { color: palette.textMuted, fontSize: 11 }]}>{confidence}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.xs },
  top: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.xs,
  },
  track: { height: 7, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  tabular: { fontVariant: ["tabular-nums"] },
});
