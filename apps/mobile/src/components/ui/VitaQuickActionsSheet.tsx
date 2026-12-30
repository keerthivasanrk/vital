import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Camera, ChevronRight, Droplets, Dumbbell, Moon, Scale } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { trackTelemetryEvent } from "@/src/lib/telemetry";
import { type AuraDomain, getAuraDomainTokens, RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaQuickActionsSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
}

interface QuickActionDef {
  readonly id: "water" | "food" | "workout" | "rest" | "weigh_in";
  readonly label: string;
  readonly subtitle: string;
  readonly domain: AuraDomain;
  readonly Icon: typeof Droplets;
  readonly route?: string;
}

const QUICK_ACTIONS: readonly QuickActionDef[] = [
  { id: "water", label: "Log Water (+250 ml)", subtitle: "Quick hydration boost", domain: "flow", Icon: Droplets },
  {
    id: "food",
    label: "Scan Food",
    subtitle: "Camera portion & meal check",
    domain: "fuel",
    Icon: Camera,
    route: "/camera-verify?activityType=eating_lunch",
  },
  { id: "workout", label: "Start Workout", subtitle: "Open Train & active session", domain: "train", Icon: Dumbbell, route: "/train" },
  {
    id: "rest",
    label: "Recovery & Sleep Check-in",
    subtitle: "Readiness score, sleep & guided breathwork",
    domain: "rest",
    Icon: Moon,
    route: "/rest",
  },
  { id: "weigh_in", label: "Weigh-in", subtitle: "Update weight & metrics", domain: "vita", Icon: Scale, route: "/account-centre" },
];

export function VitaQuickActionsSheet({ visible, onClose }: VitaQuickActionsSheetProps) {
  const { palette } = useTheme();
  const router = useRouter();
  const toast = useOptionalToast();
  const [loggingWater, setLoggingWater] = useState(false);
  const [waterError, setWaterError] = useState<string | null>(null);
  const waterInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function handleClose(): void {
    setWaterError(null);
    onClose();
  }

  async function handleLogWater(): Promise<void> {
    if (waterInFlightRef.current) return;
    waterInFlightRef.current = true;
    setLoggingWater(true);
    setWaterError(null);
    triggerHaptic("light");

    try {
      await vitalClient.logHydration(250);
      trackTelemetryEvent("water_logged", { surface: "vita_quick_actions", source: "quick_action" });
      if (!mountedRef.current) return;
      triggerHaptic("success");
      onClose();
      toast?.showToast({ tone: "success", message: "Logged 250 ml water" });
    } catch (error: unknown) {
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : "Could not log 250 ml water.";
      triggerHaptic("warning");
      if (toast) {
        onClose();
        toast.showToast({ tone: "error", message });
      } else {
        setWaterError(message);
      }
    } finally {
      waterInFlightRef.current = false;
      if (mountedRef.current) {
        setLoggingWater(false);
      }
    }
  }

  function handleActionPress(action: QuickActionDef): void {
    if (action.route) {
      triggerHaptic("light");
      setWaterError(null);
      onClose();
      router.push(action.route);
      return;
    }
    void handleLogWater();
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={handleClose}
      title="Quick Actions"
      subtitle="Log fast or jump straight to your session"
    >
      {waterError ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
          {waterError}
        </Text>
      ) : null}

      <View style={styles.list}>
        {QUICK_ACTIONS.map((action) => {
          const domainTokens = getAuraDomainTokens(palette.mode, action.domain);
          const isBusy = action.id === "water" && loggingWater;
          const IconComponent = action.Icon;
          return (
            <Pressable
              key={action.id}
              disabled={isBusy}
              onPress={() => handleActionPress(action)}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              accessibilityHint={action.subtitle}
              accessibilityState={{ disabled: isBusy, busy: isBusy }}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.borderSubtle,
                  opacity: isBusy ? 0.65 : pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={[styles.iconBadge, { backgroundColor: domainTokens.soft }]}>
                <IconComponent size={20} color={domainTokens.accent} />
              </View>
              <View style={styles.textWrap}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{action.label}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{action.subtitle}</Text>
              </View>
              {isBusy ? (
                <ActivityIndicator size="small" color={domainTokens.accent} />
              ) : (
                <ChevronRight size={18} color={palette.textMuted} />
              )}
            </Pressable>
          );
        })}
      </View>
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  row: {
    minHeight: 56,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  iconBadge: { width: 40, height: 40, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
  textWrap: { flex: 1, gap: 2 },
});
