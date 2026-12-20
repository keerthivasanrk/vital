import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface NutrientBarProps {
  label: string;
  consumed: number;
  target: number;
  unit: string;
  color?: string;
  confidence?: string;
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
  const ratio = target > 0 ? Math.min(1, Math.max(0, consumed / target)) : 0;
  const remaining = Math.max(0, Math.round((target - consumed) * 10) / 10);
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
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {Math.round(consumed * 10) / 10} / {Math.round(target * 10) / 10} {unit} · {remaining} {unit} left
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
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  track: { height: 7, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
});
