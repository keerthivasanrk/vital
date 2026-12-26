import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { AlertCircle, BookOpen, ShieldCheck, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE, type VitalPalette } from "@/src/theme/tokens";

export type ChatRole = "user" | "assistant" | "coach" | "system";

export interface ChatBubbleProps {
  readonly role: ChatRole;
  readonly message: string;
  readonly timestamp?: string;
  readonly toolStatus?: string;
  readonly citationLabel?: string;
  readonly loading?: boolean;
  readonly error?: string;
  readonly onRetry?: () => void;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly focused?: boolean;
  readonly richFooter?: React.ReactNode;
  readonly testID?: string;
}

interface RoleStyleSpec {
  readonly alignSelf: "flex-end" | "flex-start" | "center";
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly textColor: string;
  readonly textAlign: "left" | "center";
}

function assertNever(value: never): never {
  throw new Error(`Unhandled chat role: ${String(value)}`);
}

function resolveRoleSpec(role: ChatRole, palette: VitalPalette, hasError: boolean): RoleStyleSpec {
  if (hasError) {
    return {
      alignSelf: role === "user" ? "flex-end" : role === "system" ? "center" : "flex-start",
      backgroundColor: palette.errorSoft,
      borderColor: palette.error,
      textColor: palette.textPrimary,
      textAlign: role === "system" ? "center" : "left",
    };
  }
  const userBorder = palette.mode === "dark" ? "rgba(184, 243, 107, 0.38)" : "rgba(63, 98, 18, 0.32)";
  switch (role) {
    case "user":
      return { alignSelf: "flex-end", backgroundColor: palette.accentLimeSoft, borderColor: userBorder, textColor: palette.textPrimary, textAlign: "left" };
    case "assistant":
      return { alignSelf: "flex-start", backgroundColor: palette.surfaceElevated, borderColor: palette.accentAI, textColor: palette.textPrimary, textAlign: "left" };
    case "coach":
      return { alignSelf: "flex-start", backgroundColor: palette.surfaceElevated, borderColor: palette.accentCyan, textColor: palette.textPrimary, textAlign: "left" };
    case "system":
      return { alignSelf: "center", backgroundColor: palette.surfaceMuted, borderColor: palette.borderSubtle, textColor: palette.textSecondary, textAlign: "center" };
    default:
      return assertNever(role);
  }
}

function TypingDot({ delayMs, color, reducedMotion }: { readonly delayMs: number; readonly color: string; readonly reducedMotion: boolean }) {
  const opacity = useSharedValue(reducedMotion ? 0.7 : 0.35);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(opacity);
      opacity.set(0.7);
      return;
    }
    opacity.set(0.35);
    const pulse = withSequence(withTiming(1, { duration: 360 }), withTiming(0.35, { duration: 360 }));
    opacity.set(withDelay(delayMs, withRepeat(pulse, -1, true)));
    return () => cancelAnimation(opacity);
  }, [delayMs, opacity, reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, animStyle]} />;
}

export function ChatBubble({
  role,
  message,
  timestamp,
  toolStatus,
  citationLabel,
  loading = false,
  error,
  onRetry,
  onPress,
  disabled = false,
  focused = false,
  richFooter,
  testID,
}: ChatBubbleProps) {
  const { palette, reducedMotion } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const errorText = error?.trim() ? error.trim() : null;
  const hasError = Boolean(errorText);
  const spec = resolveRoleSpec(role, palette, hasError);
  const isFocused = focused || internalFocused;
  const isBlocked = disabled || loading;
  const cyanText = palette.mode === "dark" ? palette.accentCyan : palette.info;

  const body = (
    <>
      {role === "assistant" ? (
        <View style={styles.headerRow}>
          <Sparkles size={14} color={palette.accentAI} />
          <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>VITA</Text>
        </View>
      ) : null}
      {role === "coach" ? (
        <View style={styles.headerRow}>
          <Badge tone="cyan" label="Verified Coach" icon={<ShieldCheck size={13} color={cyanText} />} />
        </View>
      ) : null}
      {toolStatus ? (
        <View style={[styles.toolPill, { backgroundColor: palette.accentAISoft, borderColor: palette.accentAI }]}>
          {loading ? <ActivityIndicator size="small" color={palette.accentAI} /> : <Sparkles size={13} color={palette.accentAI} />}
          <Text style={[TYPE.caption, styles.toolText, { color: palette.textPrimary }]}>{toolStatus}</Text>
        </View>
      ) : null}
      {message.trim().length > 0 ? (
        <Text style={[TYPE.body, { color: spec.textColor, textAlign: spec.textAlign }]}>{message}</Text>
      ) : null}
      {loading ? (
        <View accessible accessibilityLabel="Typing" style={styles.typingRow}>
          <TypingDot delayMs={0} color={palette.accentAI} reducedMotion={reducedMotion} />
          <TypingDot delayMs={140} color={palette.accentAI} reducedMotion={reducedMotion} />
          <TypingDot delayMs={280} color={palette.accentAI} reducedMotion={reducedMotion} />
        </View>
      ) : null}
      {citationLabel ? (
        <View style={[styles.citationChip, { backgroundColor: palette.surface, borderColor: palette.borderSubtle }]}>
          <BookOpen size={13} color={palette.textSecondary} />
          <Text style={[TYPE.caption, styles.citationText, { color: palette.textSecondary }]}>{citationLabel}</Text>
        </View>
      ) : null}
      {richFooter ? <View style={styles.richFooter}>{richFooter}</View> : null}
      {errorText ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBlock}>
          <View style={styles.errorRow}>
            <AlertCircle size={15} color={palette.errorText} />
            <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>{errorText}</Text>
          </View>
          {onRetry ? (
            <Pressable
              disabled={isBlocked}
              onPress={() => {
                if (isBlocked) return;
                triggerHaptic("light");
                onRetry();
              }}
              accessibilityRole="button"
              accessibilityLabel="Retry message"
              style={({ pressed }) => [
                styles.retryBtn,
                { backgroundColor: palette.surface, borderColor: palette.error, opacity: isBlocked ? 0.45 : pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={[TYPE.caption, { color: palette.errorText, fontWeight: "700" }]}>Retry</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {timestamp ? (
        <Text style={[TYPE.caption, { color: palette.textMuted, textAlign: spec.textAlign }]}>{timestamp}</Text>
      ) : null}
    </>
  );

  const bubbleStyle = [
    styles.bubble,
    role === "system" ? styles.systemBubble : styles.standardBubble,
    {
      alignSelf: spec.alignSelf,
      backgroundColor: spec.backgroundColor,
      borderColor: isFocused ? palette.accentCyan : spec.borderColor,
      borderWidth: isFocused || hasError ? 2 : 1,
      opacity: disabled ? 0.45 : 1,
    },
  ];

  if (!onPress) {
    return (
      <View testID={testID} accessibilityState={{ busy: loading }} style={bubbleStyle}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (isBlocked) return;
        triggerHaptic("selection");
        onPress();
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [styles.pressable, bubbleStyle, pressed && !isBlocked ? styles.pressed : undefined]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: RADII.lg, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm + 2, gap: SPACING.xs + 2 },
  standardBubble: { maxWidth: "88%" },
  systemBubble: { maxWidth: "92%", borderRadius: RADII.md },
  pressable: { minWidth: 44, minHeight: 44 },
  pressed: { opacity: 0.88 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, flexWrap: "wrap" },
  toolPill: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2, borderRadius: RADII.pill, borderWidth: 1, paddingHorizontal: SPACING.sm + 2, paddingVertical: SPACING.xs, alignSelf: "flex-start" },
  toolText: { flexShrink: 1, fontWeight: "600" },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: SPACING.xs },
  dot: { width: 7, height: 7, borderRadius: 4 },
  citationChip: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, alignSelf: "flex-start", borderRadius: RADII.pill, borderWidth: 1, paddingHorizontal: SPACING.sm + 2, paddingVertical: SPACING.xs },
  citationText: { flexShrink: 1 },
  richFooter: { gap: SPACING.xs + 2, paddingTop: SPACING.xs },
  errorBlock: { gap: SPACING.xs, paddingTop: SPACING.xs },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.xs + 2 },
  errorText: { flex: 1, fontWeight: "600" },
  retryBtn: { minWidth: 44, minHeight: 44, alignSelf: "flex-start", paddingHorizontal: SPACING.md, borderRadius: RADII.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});