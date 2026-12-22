import React, { useEffect } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING } from "@/src/theme/tokens";

export type SkeletonVariant = "rect" | "circle" | "text";

export interface SkeletonProps {
  readonly width?: number | `${number}%`;
  readonly height?: number;
  readonly borderRadius?: number;
  readonly variant?: SkeletonVariant;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const STATIC_REDUCED_OPACITY = 0.6;
const SHIMMER_MIN_OPACITY = 0.45;
const SHIMMER_MAX_OPACITY = 1.0;
const SHIMMER_HALF_CYCLE_MS = 750;

function assertNever(value: never): never {
  throw new Error(`Unhandled skeleton variant: ${String(value)}`);
}

function resolveRadius(
  variant: SkeletonVariant,
  height: number,
  explicitRadius?: number
): number {
  if (explicitRadius !== undefined) {
    return explicitRadius;
  }
  switch (variant) {
    case "circle":
      return Math.round(height / 2);
    case "text":
      return RADII.pill;
    case "rect":
      return RADII.md;
    default:
      return assertNever(variant);
  }
}

export function Skeleton({
  width = "100%",
  height = 20,
  borderRadius,
  variant = "rect",
  testID,
  style,
}: SkeletonProps) {
  const { palette, reducedMotion } = useTheme();
  const opacity = useSharedValue(reducedMotion ? STATIC_REDUCED_OPACITY : SHIMMER_MAX_OPACITY);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(opacity);
      opacity.set(STATIC_REDUCED_OPACITY);
      return;
    }

    opacity.set(SHIMMER_MAX_OPACITY);
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(SHIMMER_MIN_OPACITY, { duration: SHIMMER_HALF_CYCLE_MS }),
          withTiming(SHIMMER_MAX_OPACITY, { duration: SHIMMER_HALF_CYCLE_MS })
        ),
        -1,
        true
      )
    );

    return () => {
      cancelAnimation(opacity);
    };
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const resolvedWidth = variant === "circle" && typeof width === "string" ? height : width;
  const resolvedRadius = resolveRadius(variant, height, borderRadius);

  return (
    <Animated.View
      testID={testID}
      accessible={false}
      style={[
        {
          width: resolvedWidth,
          height,
          borderRadius: resolvedRadius,
          backgroundColor: palette.surfaceElevated,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export interface SkeletonGroupProps {
  readonly lines?: number;
  readonly gap?: number;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function SkeletonGroup({
  lines = 3,
  gap = SPACING.sm,
  testID,
  style,
}: SkeletonGroupProps) {
  const count = Math.max(1, Math.min(8, Math.floor(lines)));

  return (
    <View testID={testID} style={[styles.group, { gap }, style]} accessible={false}>
      {Array.from({ length: count }, (_, idx) => (
        <Skeleton
          key={idx}
          variant="text"
          height={14}
          width={idx === count - 1 ? "68%" : "100%"}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    width: "100%",
  },
});
