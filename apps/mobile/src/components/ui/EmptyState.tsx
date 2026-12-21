import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "@/src/context/ThemeContext";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly accent?: "lime" | "cyan" | "ai";
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  accent = "lime",
}: EmptyStateProps) {
  const { palette } = useTheme();
  const accentColor =
    accent === "ai"
      ? palette.accentAI
      : accent === "cyan"
        ? palette.accentCyan
        : palette.accentLimeText;

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.illustration} accessible={false}>
        <Svg width={56} height={56} viewBox="0 0 56 56">
          <Circle
            cx={28}
            cy={28}
            r={24}
            stroke={palette.borderSubtle}
            strokeWidth={1.5}
            fill={palette.surfaceElevated}
          />
          <Circle
            cx={28}
            cy={28}
            r={15}
            stroke={accentColor}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            fill="none"
          />
          <Path
            d="M21 28.5L25.5 33L35 23.5"
            stroke={accentColor}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </View>
      <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>{title}</Text>
      <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <VitalButton label={actionLabel} compact onPress={onAction} style={styles.cta} />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.xl,
  },
  illustration: {
    marginBottom: SPACING.xs,
  },
  cta: {
    marginTop: SPACING.xs,
    alignSelf: "stretch",
  },
});
