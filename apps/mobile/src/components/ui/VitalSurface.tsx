import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING } from "@/src/theme/tokens";

interface VitalSurfaceProps {
  children: React.ReactNode;
  elevated?: boolean;
  padded?: boolean;
  style?: ViewStyle;
}

export function VitalSurface({
  children,
  elevated = false,
  padded = true,
  style,
}: VitalSurfaceProps) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: elevated ? palette.surfaceElevated : palette.surface,
          borderColor: palette.borderSubtle,
          padding: padded ? SPACING.lg : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
