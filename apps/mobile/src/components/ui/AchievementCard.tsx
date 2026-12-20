import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface AchievementCardProps {
  title: string;
  metric: string;
  subtitle?: string;
  accent?: "lime" | "cyan" | "ai";
}

export function AchievementCard({
  title,
  metric,
  subtitle,
  accent = "lime",
}: AchievementCardProps) {
  const { palette } = useTheme();
  const color =
    accent === "ai"
      ? palette.accentAI
      : accent === "cyan"
      ? palette.accentCyan
      : palette.accentLime;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surfaceElevated,
          borderLeftColor: color,
          borderColor: palette.borderSubtle,
        },
      ]}
    >
      <View style={styles.header}>
        <Award size={16} color={color} />
        <Text style={[TYPE.caption, { color, letterSpacing: 0.8 }]}>{title.toUpperCase()}</Text>
      </View>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{metric}</Text>
      {subtitle ? (
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    padding: SPACING.md,
    gap: 4,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
});
