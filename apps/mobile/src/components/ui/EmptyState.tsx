import React from "react";
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from "react-native";
import {
  AuraIllustration,
  type IllustrationKind,
} from "@/src/components/ui/Illustrations";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly accent?: "lime" | "cyan" | "ai";
  readonly illustration?: IllustrationKind;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  accent = "lime",
  illustration = "default",
  testID,
  style,
}: EmptyStateProps) {
  const { palette } = useTheme();
  const accentColor =
    accent === "ai"
      ? palette.accentAI
      : accent === "cyan"
        ? palette.accentCyan
        : palette.accentLimeText;

  return (
    <VitalSurface style={[styles.card, style]}>
      <View testID={testID} style={styles.inner}>
        <View style={styles.illustration} accessible={false}>
          <AuraIllustration kind={illustration} size={64} accentColor={accentColor} />
        </View>
        <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>{title}</Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
          {description}
        </Text>
        {actionLabel && onAction ? (
          <VitalButton label={actionLabel} compact onPress={onAction} style={styles.cta} />
        ) : null}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: SPACING.xl,
  },
  inner: {
    alignItems: "center",
    gap: SPACING.sm,
  },
  illustration: {
    marginBottom: SPACING.xs,
  },
  cta: {
    marginTop: SPACING.xs,
    alignSelf: "stretch",
  },
});
