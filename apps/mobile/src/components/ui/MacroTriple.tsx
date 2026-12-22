import React from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { AlertCircle } from "lucide-react-native";
import { Skeleton } from "@/src/components/ui/Skeleton";
import { useTheme } from "@/src/context/ThemeContext";
import { formatGrams } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface MacroTripleProps {
  readonly proteinG: number;
  readonly proteinTargetG?: number;
  readonly carbsG: number;
  readonly carbsTargetG?: number;
  readonly fatG: number;
  readonly fatTargetG?: number;
  readonly compact?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface MacroEntry {
  readonly key: "protein" | "carbs" | "fat";
  readonly label: string;
  readonly valueG: number;
  readonly targetG?: number;
  readonly color: string;
}

function sanitizeGrams(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

function computeProgress(valueG: number, targetG?: number): number {
  if (targetG === undefined || !Number.isFinite(targetG) || targetG <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, valueG / targetG));
}

export function MacroTriple({
  proteinG,
  proteinTargetG,
  carbsG,
  carbsTargetG,
  fatG,
  fatTargetG,
  compact = false,
  loading = false,
  error,
  testID,
  style,
}: MacroTripleProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const colMinWidth = fontScale >= 1.5 ? 132 : 84;
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;

  if (errorMessage) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.errorBox, { backgroundColor: palette.errorSoft, borderColor: palette.error }, style]}
      >
        <AlertCircle size={16} color={palette.errorText} />
        <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>{errorMessage}</Text>
      </View>
    );
  }

  const entries: readonly MacroEntry[] = [
    { key: "protein", label: "Protein", valueG: sanitizeGrams(proteinG), targetG: proteinTargetG, color: palette.accentLime },
    { key: "carbs", label: "Carbs", valueG: sanitizeGrams(carbsG), targetG: carbsTargetG, color: palette.accentCyan },
    { key: "fat", label: "Fat", valueG: sanitizeGrams(fatG), targetG: fatTargetG, color: palette.accentAI },
  ];

  const barHeight = compact ? 5 : 7;

  return (
    <View testID={testID} style={[styles.grid, { gap: compact ? SPACING.sm : SPACING.md }, style]}>
      {entries.map((item) => {
        if (loading) {
          return (
            <View key={item.key} accessibilityState={{ busy: true }} style={[styles.col, { minWidth: colMinWidth }]}>
              <Skeleton variant="text" width="55%" height={12} />
              <Skeleton variant="text" width="78%" height={compact ? 16 : 20} />
              <Skeleton variant="rect" width="100%" height={barHeight} borderRadius={RADII.pill} />
            </View>
          );
        }

        const ratio = computeProgress(item.valueG, item.targetG);
        const pct = Math.round(ratio * 100);
        const hasTarget = item.targetG !== undefined && Number.isFinite(item.targetG) && item.targetG > 0;
        const targetLabel = hasTarget ? ` / ${formatGrams(item.targetG ?? 0, 0)}` : "";

        return (
          <View
            key={item.key}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`${item.label} ${formatGrams(item.valueG, 1)}${targetLabel}`}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
            style={[styles.col, { minWidth: colMinWidth }]}
          >
            <View style={styles.labelRow}>
              <View style={[styles.dot, { backgroundColor: item.color }]} />
              <Text style={[TYPE.caption, styles.labelText, { color: palette.textSecondary }]}>{item.label}</Text>
            </View>
            <View style={styles.valueRow}>
              <Text style={[compact ? TYPE.callout : TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary, fontWeight: "700" }]}>
                {formatGrams(item.valueG, 1)}
              </Text>
              {hasTarget ? (
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  / {formatGrams(item.targetG ?? 0, 0)}
                </Text>
              ) : null}
            </View>
            <View style={[styles.track, { height: barHeight, backgroundColor: palette.surfaceElevated }]}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: item.color }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" },
  col: { flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: SPACING.xs },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  labelText: { fontWeight: "600", flexShrink: 1 },
  valueRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 2 },
  track: { width: "100%", borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  errorBox: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderRadius: RADII.md, borderWidth: 1, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm + 2 },
  errorText: { flex: 1, fontWeight: "600" },
});
