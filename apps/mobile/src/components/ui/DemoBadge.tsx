import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { FlaskConical } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface DemoBadgeProps {
  readonly visible?: boolean;
  readonly label?: string;
}

export function DemoBadge({ visible = true, label = "Demo estimate" }: DemoBadgeProps) {
  const { palette } = useTheme();
  if (!visible) return null;

  const isDark = palette.mode === "dark";
  const textColor = isDark ? "#FDE68A" : "#92400E";
  const bgColor = isDark ? "rgba(251, 191, 36, 0.16)" : "rgba(217, 119, 6, 0.14)";
  const borderColor = isDark ? "rgba(251, 191, 36, 0.45)" : "rgba(217, 119, 6, 0.45)";

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}. Placeholder or non-production catalog estimate.`}
      style={[
        styles.pill,
        {
          backgroundColor: bgColor,
          borderColor,
        },
      ]}
    >
      <FlaskConical size={13} color={textColor} />
      <Text style={[TYPE.caption, { color: textColor, fontWeight: "700" }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
});
