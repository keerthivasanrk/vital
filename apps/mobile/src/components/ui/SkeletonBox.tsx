import React from "react";
import { View, ViewStyle } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII } from "@/src/theme/tokens";

export function SkeletonBox({
  height = 20,
  width = "100%",
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  style?: ViewStyle;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        {
          height,
          width,
          borderRadius: RADII.md,
          backgroundColor: palette.surfaceElevated,
          opacity: 0.7,
        },
        style,
      ]}
    />
  );
}
