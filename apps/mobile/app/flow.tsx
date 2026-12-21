import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Camera, Droplets, ShieldAlert } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type HydrationToday, vitalClient } from "@/src/lib/api";
import { formatHydrationChip, formatHydrationMl, formatHydrationTotal } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { formatLocalTime } from "@/src/lib/timezone";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const QUICK_ADD_ML = [150, 250, 500] as const;

export default function FlowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackHero = fontScale >= 1.5;

  const [hydration, setHydration] = useState<HydrationToday | null>(null);
  const [hotClimate, setHotClimate] = useState(false);
  const [loggingMl, setLoggingMl] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFlow = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await vitalClient.getHydrationToday(hotClimate);
      setHydration(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load hydration data.");
    }
  }, [hotClimate]);

  useFocusEffect(
    useCallback(() => {
      void loadFlow();
    }, [loadFlow])
  );

  async function quickLogWater(ml: number): Promise<void> {
    if (loggingMl !== null) return;
    setLoggingMl(ml);
    setErrorMsg(null);
    try {
      triggerHaptic("light");
      await vitalClient.logHydration(ml);
      await loadFlow();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save hydration entry.");
    } finally {
      setLoggingMl(null);
    }
  }

  const progress =
    hydration && hydration.target_ml > 0 ? hydration.logged_ml / hydration.target_ml : 0;
  const switchColors = getSwitchColors(palette, palette.accentCyan);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom + 24, 40) }]}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadFlow} /> : null}

      <VitalSurface
        elevated
        style={{
          ...styles.hero,
          flexDirection: stackHero ? "column" : "row",
          alignItems: stackHero ? "stretch" : "center",
        }}
      >
        <View style={stackHero ? { alignSelf: "center" } : undefined}>
          <ProgressRing
            size={112}
            progress={progress}
            color={palette.accentCyan}
            label={formatHydrationTotal(hydration?.logged_ml ?? 0)}
            sublabel={`/ ${formatHydrationTotal(hydration?.target_ml ?? 2500)}`}
          />
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
            FLOW · HYDRATION
          </Text>
          <Text style={[TYPE.h3, styles.tabular, { color: palette.textPrimary }]}>
            {formatHydrationMl(hydration?.remaining_ml ?? 2500)} remaining
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {hydration?.basis ?? "Personalized daily hydration guidance."}
          </Text>

          <View style={styles.chipRow}>
            {QUICK_ADD_ML.map((ml) => (
              <Pressable
                key={ml}
                onPress={() => void quickLogWater(ml)}
                disabled={loggingMl !== null}
                accessibilityRole="button"
                accessibilityLabel={`Log ${formatHydrationChip(ml)}`}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor: palette.accentCyan,
                    opacity: loggingMl === ml ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[TYPE.caption, styles.tabular, { color: "#0A1017", fontWeight: "700" }]}>
                  {formatHydrationChip(ml)}
                </Text>
              </Pressable>
            ))}
          </View>

          <VitalButton
            label="Proof Sip (Live Camera)"
            variant="secondary"
            compact
            icon={<Camera size={16} color={palette.accentCyan} />}
            onPress={() =>
              router.push({ pathname: "/camera-verify", params: { activityType: "drinking_water" } })
            }
          />
        </View>
      </VitalSurface>

      <VitalSurface style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Warm / Humid Climate</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Adjusts fluid estimate (+350 ml) for heat &amp; sweat.
          </Text>
        </View>
        <Switch
          value={hotClimate}
          accessibilityLabel="Warm or humid climate hydration adjustment"
          onValueChange={setHotClimate}
          trackColor={switchColors.trackColor}
          thumbColor={switchColors.thumbColor}
          ios_backgroundColor={switchColors.ios_backgroundColor}
        />
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Hydration Timeline</Text>
        {(hydration?.timeline ?? []).length === 0 ? (
          <EmptyState
            title="No hydration entries logged today"
            description="Tap +150 ml, +250 ml, or +500 ml above to log your drink in one tap."
            actionLabel="Quick Add +250 ml"
            onAction={() => void quickLogWater(250)}
            accent="cyan"
          />
        ) : (
          (hydration?.timeline ?? []).map((entry) => (
            <View key={entry.id} style={[styles.timelineRow, { borderColor: palette.divider }]}>
              <Droplets size={16} color={palette.accentCyan} />
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, styles.tabular, { color: palette.textPrimary }]}>
                  {formatHydrationMl(entry.amount_ml)}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatLocalTime(entry.recorded_at)}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor:
                      entry.verification_label === "Photo Captured"
                        ? palette.accentCyanSoft
                        : palette.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    {
                      color:
                        entry.verification_label === "Photo Captured"
                          ? palette.accentCyan
                          : palette.textSecondary,
                    },
                  ]}
                >
                  {entry.verification_label}
                </Text>
              </View>
            </View>
          ))
        )}
      </VitalSurface>

      <VitalSurface style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <ShieldAlert size={18} color={palette.warning} />
        <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
          {hydration?.measurement_disclaimer ??
            "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing."}
        </Text>
      </VitalSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  hero: { gap: 16 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  quickChip: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.pill },
  tabular: { fontVariant: ["tabular-nums"] },
});
