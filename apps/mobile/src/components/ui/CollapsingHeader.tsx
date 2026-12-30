import React from "react";
import {
  PixelRatio,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export const COLLAPSING_COMPACT_HEIGHT = 56;
export const COLLAPSING_EXPANDED_DELTA = 52;
const COLLAPSE_DISTANCE = 56;

export interface CollapsingHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly scrollY?: SharedValue<number>;
  readonly leftAction?: React.ReactNode;
  readonly rightActions?: React.ReactNode;
  readonly overlay?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: React.ReactNode;
}

export function useCollapsingHeaderScroll() {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = Math.max(0, event.contentOffset.y);
    },
  });
  return { scrollY, onScroll };
}

export function CollapsingHeader({
  title,
  subtitle,
  scrollY: externalScrollY,
  leftAction,
  rightActions,
  overlay = false,
  testID,
  style,
  children,
}: CollapsingHeaderProps) {
  const insets = useSafeAreaInsets();
  const { palette, reducedMotion } = useTheme();
  const internalScroll = useCollapsingHeaderScroll();
  const scrollY = externalScrollY ?? internalScroll.scrollY;

  const textScale = Math.min(2.2, Math.max(1, PixelRatio.getFontScale()));
  const compactBarHeight = Math.round(COLLAPSING_COMPACT_HEIGHT * Math.min(1.5, textScale));
  const extraHeight = Math.round(
    (subtitle ? COLLAPSING_EXPANDED_DELTA + 22 : COLLAPSING_EXPANDED_DELTA) * textScale
  );
  const compactHeight = insets.top + compactBarHeight;
  const expandedHeight = compactHeight + extraHeight;

  const containerStyle = useAnimatedStyle(() => {
    const height = interpolate(
      scrollY.value,
      [0, COLLAPSE_DISTANCE],
      [expandedHeight, compactHeight],
      Extrapolation.CLAMP
    );
    return { height };
  });

  const compactTitleStyle = useAnimatedStyle(() => {
    const opacity = reducedMotion
      ? scrollY.value >= COLLAPSE_DISTANCE * 0.5
        ? 1
        : 0
      : interpolate(
          scrollY.value,
          [COLLAPSE_DISTANCE * 0.45, COLLAPSE_DISTANCE],
          [0, 1],
          Extrapolation.CLAMP
        );
    return { opacity };
  });

  const largeTitleStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return {
        opacity: scrollY.value >= COLLAPSE_DISTANCE * 0.5 ? 0 : 1,
        transform: [{ translateY: 0 }],
      };
    }
    const opacity = interpolate(
      scrollY.value,
      [0, COLLAPSE_DISTANCE * 0.7],
      [1, 0],
      Extrapolation.CLAMP
    );
    const translateY = interpolate(
      scrollY.value,
      [0, COLLAPSE_DISTANCE],
      [0, -14],
      Extrapolation.CLAMP
    );
    return { opacity, transform: [{ translateY }] };
  });

  const isOverlay = overlay || Boolean(children);

  const headerBar = (
    <Animated.View
      testID={testID}
      style={[
        styles.headerBase,
        isOverlay ? styles.headerOverlay : undefined,
        {
          paddingTop: insets.top,
          backgroundColor: palette.background,
          borderBottomColor: palette.borderSubtle,
        },
        containerStyle,
        style,
      ]}
    >
      <View style={styles.compactRow}>
        {leftAction ? <View style={styles.sideSlot}>{leftAction}</View> : null}
        <Animated.View style={[styles.compactTitleWrap, compactTitleStyle]}>
          <Text
            numberOfLines={1}
            style={[TYPE.h3, { color: palette.textPrimary }]}
          >
            {title}
          </Text>
        </Animated.View>
        {rightActions ? <View style={styles.rightSlot}>{rightActions}</View> : null}
      </View>

      <Animated.View style={[styles.expandedWrap, largeTitleStyle]}>
        <Text
          accessibilityRole="header"
          style={[TYPE.h1, styles.headerText, { color: palette.textPrimary }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[TYPE.secondary, styles.headerText, { color: palette.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </Animated.View>
    </Animated.View>
  );

  if (!children) {
    return headerBar;
  }

  return (
    <View style={[styles.layoutRoot, { backgroundColor: palette.background }]}>
      <Animated.ScrollView
        onScroll={internalScroll.onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: expandedHeight }}
      >
        {children}
      </Animated.ScrollView>
      {headerBar}
    </View>
  );
}

const styles = StyleSheet.create({
  layoutRoot: {
    flex: 1,
  },
  headerBase: {
    paddingHorizontal: SPACING.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  headerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  compactRow: {
    minHeight: COLLAPSING_COMPACT_HEIGHT,
    paddingVertical: SPACING.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  sideSlot: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
  },
  compactTitleWrap: {
    flex: 1,
    flexShrink: 1,
    justifyContent: "center",
  },
  rightSlot: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    flexShrink: 0,
  },
  expandedWrap: {
    flexShrink: 1,
    justifyContent: "flex-end",
    paddingBottom: SPACING.sm,
    gap: 2,
  },
  headerText: {
    flexShrink: 1,
  },
});
