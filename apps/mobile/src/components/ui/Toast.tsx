import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { MOTION_DURATION } from "@/src/lib/motion";
import { getAuraElevation, RADII, SPACING, TYPE, type VitalPalette } from "@/src/theme/tokens";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastPayload {
  readonly tone?: ToastTone;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly durationMs?: number;
}

export interface ToastBannerProps {
  readonly tone?: ToastTone;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly onDismiss?: () => void;
  readonly testID?: string;
}

interface ToastContextValue {
  readonly showToast: (payload: ToastPayload) => void;
  readonly dismissToast: () => void;
}

interface ActiveToastState extends ToastPayload {
  readonly id: number;
  readonly tone: ToastTone;
}

type IconComponent = React.ComponentType<{ readonly size?: number; readonly color?: string }>;

interface ToastVisuals {
  readonly border: string;
  readonly accent: string;
  readonly Icon: IconComponent;
}

const DEFAULT_TOAST_DURATION_MS = 3600;
const ToastContext = createContext<ToastContextValue | null>(null);

function assertNever(value: never): never {
  throw new Error(`Unhandled toast tone: ${String(value)}`);
}

function resolveToastVisuals(tone: ToastTone, palette: VitalPalette): ToastVisuals {
  switch (tone) {
    case "success":
      return { border: palette.success, accent: palette.successText, Icon: CheckCircle2 };
    case "warning":
      return { border: palette.warning, accent: palette.warningText, Icon: AlertTriangle };
    case "error":
      return { border: palette.error, accent: palette.errorText, Icon: AlertCircle };
    case "info":
      return {
        border: palette.accentCyan,
        accent: palette.mode === "dark" ? palette.accentCyan : palette.info,
        Icon: Info,
      };
    default:
      return assertNever(tone);
  }
}

export function ToastBanner({
  tone = "info",
  message,
  actionLabel,
  onAction,
  onDismiss,
  testID,
}: ToastBannerProps) {
  const { palette, reducedMotion } = useTheme();
  const { border, accent, Icon } = resolveToastVisuals(tone, palette);

  return (
    <Animated.View
      testID={testID}
      entering={reducedMotion ? undefined : FadeInDown.duration(MOTION_DURATION.normal)}
      exiting={reducedMotion ? undefined : FadeOutDown.duration(MOTION_DURATION.fast)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        getAuraElevation(palette.mode, "floating"),
        { backgroundColor: palette.surfaceElevated, borderColor: border },
      ]}
    >
      <View style={styles.iconWrap} accessible={false}>
        <Icon size={18} color={accent} />
      </View>
      <Text style={[TYPE.callout, styles.message, { color: palette.textPrimary }]}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={() => {
            triggerHaptic("selection");
            onAction();
          }}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => [
            styles.actionBtn,
            { backgroundColor: palette.surface, opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Text style={[TYPE.caption, { color: accent, fontWeight: "700" }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          style={({ pressed }) => [styles.dismissBtn, { opacity: pressed ? 0.72 : 1 }]}
        >
          <X size={16} color={palette.textSecondary} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

export function ToastProvider({ children }: { readonly children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [activeToast, setActiveToast] = useState<ActiveToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    setActiveToast(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (payload: ToastPayload) => {
      clearTimer();
      idRef.current += 1;
      const durationMs = payload.durationMs ?? DEFAULT_TOAST_DURATION_MS;
      setActiveToast({ ...payload, id: idRef.current, tone: payload.tone ?? "info" });
      if (durationMs > 0) {
        timerRef.current = setTimeout(() => {
          setActiveToast(null);
          timerRef.current = null;
        }, durationMs);
      }
    },
    [clearTimer]
  );

  useEffect(() => clearTimer, [clearTimer]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {activeToast ? (
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { bottom: Math.max(insets.bottom + 84, 96) }]}
        >
          <ToastBanner
            key={activeToast.id}
            tone={activeToast.tone}
            message={activeToast.message}
            actionLabel={activeToast.actionLabel}
            onAction={() => {
              activeToast.onAction?.();
              dismissToast();
            }}
            onDismiss={dismissToast}
          />
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", left: SPACING.lg, right: SPACING.lg, zIndex: 50 },
  banner: {
    minHeight: 52,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  iconWrap: { width: 22, alignItems: "center" },
  message: { flex: 1 },
  actionBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  dismissBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
