import React from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "@/src/context/ThemeContext";
import { TYPE } from "@/src/theme/tokens";

interface ProgressRingProps {
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly progress: number;
  readonly color?: string;
  readonly label?: string;
  readonly sublabel?: string;
}

export function ProgressRing({
  size = 112,
  strokeWidth = 10,
  progress,
  color,
  label,
  sublabel,
}: ProgressRingProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const ringScale = fontScale > 1.25 ? Math.min(1.4, 1 + (fontScale - 1.25) * 0.5) : 1;
  const effectiveSize = Math.round(size * ringScale);

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const radius = (effectiveSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);
  const strokeColor = color ?? palette.accentLime;
  const pct = Math.round(clamped * 100);

  return (
    <View
      style={[styles.wrap, { minWidth: effectiveSize, minHeight: effectiveSize }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={sublabel ?? label ?? "Progress"}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <Svg width={effectiveSize} height={effectiveSize}>
        <Circle
          cx={effectiveSize / 2}
          cy={effectiveSize / 2}
          r={radius}
          stroke={palette.borderSubtle}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={effectiveSize / 2}
          cy={effectiveSize / 2}
          r={radius}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${effectiveSize / 2} ${effectiveSize / 2})`}
          fill="none"
        />
      </Svg>
      <View
        style={[
          styles.center,
          {
            paddingHorizontal: strokeWidth + 4,
            maxWidth: effectiveSize,
          },
        ]}
      >
        {label ? (
          <Text
            style={[
              TYPE.h3,
              styles.tabular,
              { color: palette.textPrimary, textAlign: "center" },
            ]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {label}
          </Text>
        ) : null}
        {sublabel ? (
          <Text
            style={[
              TYPE.caption,
              styles.tabular,
              { color: palette.textSecondary, textAlign: "center" },
            ]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  center: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
});
