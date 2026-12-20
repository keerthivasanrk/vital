import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Camera, Droplets, ShieldAlert } from "lucide-react-native";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { HydrationToday, vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function FlowScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [hydration, setHydration] = useState<HydrationToday | null>(null);
  const [hotClimate, setHotClimate] = useState(false);

  const loadFlow = useCallback(async () => {
    const res = await vitalClient.getHydrationToday(hotClimate);
    setHydration(res);
  }, [hotClimate]);

  useFocusEffect(
    useCallback(() => {
      loadFlow();
    }, [loadFlow])
  );

  const progress =
    hydration && hydration.target_ml > 0 ? hydration.logged_ml / hydration.target_ml : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.scroll}
    >
      <VitalSurface elevated style={styles.hero}>
        <ProgressRing
          size={112}
          progress={progress}
          color={palette.accentCyan}
          label={`${((hydration?.logged_ml ?? 0) / 1000).toFixed(2)} L`}
          sublabel={`/ ${((hydration?.target_ml ?? 2500) / 1000).toFixed(2)} L`}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>FLOW · HYDRATION</Text>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {hydration?.remaining_ml ?? 2500} ml remaining
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {hydration?.basis ?? "Personalized daily hydration guidance."}
          </Text>
          <VitalButton
            label="Log Water (Live Camera)"
            compact
            icon={<Camera size={16} color={palette.accentLimeInk} />}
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
          onValueChange={setHotClimate}
          trackColor={{ false: palette.surfaceElevated, true: palette.accentCyan }}
        />
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Hydration Timeline</Text>
        {(hydration?.timeline ?? []).length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            No hydration entries logged today. Tap Log Water to capture your bottle or glass.
          </Text>
        ) : (
          (hydration?.timeline ?? []).map((entry) => (
            <View key={entry.id} style={[styles.timelineRow, { borderColor: palette.divider }]}>
              <Droplets size={16} color={palette.accentCyan} />
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {entry.amount_ml} ml
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {new Date(entry.recorded_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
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
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 40 },
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.pill },
});
