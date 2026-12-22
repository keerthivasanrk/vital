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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/src/context/ThemeContext";
import { type HapticKind, triggerHaptic } from "@/src/lib/haptics";
import { MOTION_SPRINGS } from "@/src/lib/motion";
import { RADII, SPACING, TYPE, type VitalPalette } from "@/src/theme/tokens";

export type AuraButtonVariant = "primary" | "secondary" | "ai" | "ghost" | "danger";

export interface AuraButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly icon?: React.ReactNode;
  readonly compact?: boolean;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly testID?: string;
  readonly hapticKind?: HapticKind;
  readonly style?: StyleProp<ViewStyle>;
}

export interface IconButtonProps extends Omit<AuraButtonProps, "label" | "icon"> {
  readonly icon: React.ReactNode;
  readonly accessibilityLabel: string;
  readonly label?: string;
  readonly variant?: AuraButtonVariant;
  readonly size?: number;
}

export interface AuraButtonBaseProps extends Omit<AuraButtonProps, "label"> {
  readonly variant: AuraButtonVariant;
  readonly label?: string;
  readonly isIconOnly?: boolean;
  readonly size?: number;
}

interface ButtonColors {
  readonly background: string;
  readonly ink: string;
  readonly border: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function resolveButtonColors(
  variant: AuraButtonVariant,
  palette: VitalPalette,
  hasError: boolean
): ButtonColors {
  if (hasError && (variant === "ghost" || variant === "secondary")) {
    return { background: palette.errorSoft, ink: palette.textPrimary, border: palette.error };
  }
  const table: Readonly<Record<AuraButtonVariant, ButtonColors>> = {
    primary: { background: palette.accentLime, ink: palette.accentLimeInk, border: "transparent" },
    secondary: { background: palette.surfaceElevated, ink: palette.textPrimary, border: palette.borderSubtle },
    ai: { background: palette.accentAI, ink: palette.mode === "dark" ? "#0A1017" : "#FFFFFF", border: "transparent" },
    ghost: { background: "transparent", ink: palette.textPrimary, border: palette.borderSubtle },
    danger: { background: palette.error, ink: palette.mode === "dark" ? "#0A1017" : "#FFFFFF", border: "transparent" },
  };
  const base = table[variant];
  return hasError ? { ...base, border: palette.error } : base;
}

export function AuraButtonBase({
  variant,
  label,
  onPress,
  icon,
  compact = false,
  loading = false,
  disabled = false,
  error = false,
  focused = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  hapticKind = "light",
  isIconOnly = false,
  size,
  style,
}: AuraButtonBaseProps) {
  const { palette, reducedMotion } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);

  const isBlocked = disabled || loading;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const isFocused = focused || internalFocused;
  const colors = resolveButtonColors(variant, palette, hasError);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const targetSize = Math.max(44, size ?? (compact ? 44 : 48));
  const resolvedBorderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : colors.border;

  const buttonNode = (
    <AnimatedPressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (isBlocked) return;
        triggerHaptic(hapticKind);
        onPress();
      }}
      onPressIn={() => {
        if (isBlocked) return;
        setPressed(true);
        if (!reducedMotion) {
          scale.set(withSpring(0.97, MOTION_SPRINGS.snappy));
        }
      }}
      onPressOut={() => {
        setPressed(false);
        scale.set(reducedMotion ? 1 : withSpring(1, MOTION_SPRINGS.snappy));
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={[
        styles.base,
        isIconOnly ? styles.iconOnly : undefined,
        {
          minHeight: targetSize,
          minWidth: isIconOnly ? targetSize : 44,
          paddingHorizontal: isIconOnly ? 0 : compact ? SPACING.md : SPACING.xl,
          paddingVertical: isIconOnly ? 0 : SPACING.sm,
          borderRadius: isIconOnly ? RADII.pill : RADII.md,
          backgroundColor: colors.background,
          borderColor: resolvedBorderColor,
          borderWidth: isFocused || hasError ? 2 : colors.border === "transparent" ? 0 : 1,
          opacity: disabled ? 0.45 : pressed ? 0.86 : 1,
        },
        animatedStyle,
        style,
      ]}
    >
      <View style={[styles.contentRow, loading ? styles.hiddenContent : undefined]}>
        {icon}
        {!isIconOnly && label ? (
          <Text
            style={[
              TYPE.bodyStrong,
              styles.labelText,
              { color: colors.ink, fontSize: compact ? 14 : 15 },
            ]}
          >
            {label}
          </Text>
        ) : null}
      </View>
      {loading ? (
        <View style={styles.loaderOverlay} pointerEvents="none">
          <ActivityIndicator color={colors.ink} size="small" />
        </View>
      ) : null}
    </AnimatedPressable>
  );

  if (!errorMessage) {
    return buttonNode;
  }

  return (
    <View style={styles.errorWrap}>
      {buttonNode}
      <Text
        accessibilityLiveRegion="polite"
        style={[TYPE.caption, { color: palette.errorText }]}
      >
        {errorMessage}
      </Text>
    </View>
  );
}

export function PrimaryButton(props: AuraButtonProps) {
  return <AuraButtonBase variant="primary" {...props} />;
}

export function SecondaryButton(props: AuraButtonProps) {
  return <AuraButtonBase variant="secondary" {...props} />;
}

export function GhostButton(props: AuraButtonProps) {
  return <AuraButtonBase variant="ghost" {...props} />;
}

export function IconButton({ variant = "secondary", size = 44, ...rest }: IconButtonProps) {
  return <AuraButtonBase variant={variant} isIconOnly size={size} {...rest} />;
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  iconOnly: {
    alignSelf: "flex-start",
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  hiddenContent: {
    opacity: 0,
  },
  labelText: {
    flexShrink: 1,
    textAlign: "center",
  },
  loaderOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  errorWrap: {
    gap: SPACING.xs,
  },
});
