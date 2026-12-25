import React from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING } from "@/src/theme/tokens";

export interface VitalSurfaceProps {
  readonly children: React.ReactNode;
  readonly elevated?: boolean;
  readonly padded?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function VitalSurface({
  children,
  elevated = false,
  padded = true,
  testID,
  style,
}: VitalSurfaceProps) {
  const { palette } = useTheme();
  return (
    <View
      testID={testID}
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
