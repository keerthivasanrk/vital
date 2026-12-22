import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  type AuraDomain,
  type AuraElevationLevel,
  getAuraDomainTokens,
  getAuraElevation,
  RADII,
  SPACING,
  TYPE,
} from "@/src/theme/tokens";

export type CardVariant = "hero" | "standard" | "compact";

export interface CardProps {
  readonly children?: React.ReactNode;
  readonly variant?: CardVariant;
  readonly domain?: AuraDomain;
  readonly elevated?: boolean;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface VariantLayout {
  readonly padding: number;
  readonly radius: number;
  readonly elevation: AuraElevationLevel;
  readonly surfaceRole: "surface" | "elevated";
}

function assertNever(value: never): never {
  throw new Error(`Unhandled card variant: ${String(value)}`);
}

function resolveVariantLayout(variant: CardVariant, elevated: boolean): VariantLayout {
  switch (variant) {
    case "hero":
      return {
        padding: SPACING.xl,
        radius: RADII.lg,
        elevation: elevated ? "floating" : "elevated",
        surfaceRole: "elevated",
      };
    case "standard":
      return {
        padding: SPACING.lg,
        radius: RADII.lg,
        elevation: elevated ? "elevated" : "card",
        surfaceRole: elevated ? "elevated" : "surface",
      };
    case "compact":
      return {
        padding: SPACING.md,
        radius: RADII.md,
        elevation: elevated ? "elevated" : "card",
        surfaceRole: elevated ? "elevated" : "surface",
      };
    default:
      return assertNever(variant);
  }
}

export function Card({
  children,
  variant = "standard",
  domain,
  elevated = false,
  onPress,
  disabled = false,
  loading = false,
  error = false,
  focused = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: CardProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const layout = resolveVariantLayout(variant, elevated);
  const elevationStyle = getAuraElevation(palette.mode, layout.elevation);
  const domainTokens = domain ? getAuraDomainTokens(palette.mode, domain) : null;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const isFocused = focused || internalFocused;
  const isBlocked = disabled || loading;

  const baseBg =
    layout.surfaceRole === "elevated" ? palette.surfaceElevated : palette.surface;
  const backgroundColor = hasError ? palette.errorSoft : baseBg;
  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : elevationStyle.borderColor;
  const borderWidth = isFocused || hasError ? 1.5 : elevationStyle.borderWidth ?? 1;

  const innerContent = (
    <View
      style={[
        styles.inner,
        {
          borderRadius: layout.radius,
          padding: layout.padding,
        },
      ]}
    >
      {domainTokens && !hasError ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.domainTint,
              { backgroundColor: domainTokens.soft, opacity: 0.42 },
            ]}
          />
          <View
            pointerEvents="none"
            style={[styles.domainRail, { backgroundColor: domainTokens.accent }]}
          />
        </>
      ) : null}

      {children}

      {errorMessage ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}
        >
          {errorMessage}
        </Text>
      ) : null}

      {loading ? (
        <View
          pointerEvents="none"
          style={[styles.loadingOverlay, { backgroundColor: backgroundColor, opacity: 0.72 }]}
        >
          <ActivityIndicator
            size="small"
            color={domainTokens ? domainTokens.accent : palette.accentLimeText}
          />
        </View>
      ) : null}
    </View>
  );

  const shellStyle: StyleProp<ViewStyle> = [
    elevationStyle,
    styles.shell,
    {
      backgroundColor,
      borderRadius: layout.radius,
      borderColor,
      borderWidth,
      opacity: disabled ? 0.5 : 1,
    },
    style,
  ];

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={loading ? { busy: true } : undefined}
        style={shellStyle}
      >
        {innerContent}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (isBlocked) return;
        triggerHaptic("light");
        onPress();
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [
        styles.pressableBase,
        shellStyle,
        pressed && !isBlocked ? styles.pressed : undefined,
      ]}
    >
      {innerContent}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: "relative",
  },
  pressableBase: {
    minWidth: 44,
    minHeight: 44,
  },
  pressed: {
    opacity: 0.88,
  },
  inner: {
    overflow: "hidden",
    position: "relative",
  },
  domainTint: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  domainRail: {
    position: "absolute",
    top: 10,
    bottom: 10,
    left: 0,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  errorText: {
    marginTop: SPACING.xs,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
