import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatHydrationMl } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const WATER_PRESETS = [200, 300, 500, 750] as const;

interface WaterConfirmCardProps {
  readonly waterMl: number;
  readonly isDemo: boolean;
  readonly onSelectWaterMl: (ml: number) => void;
}

export function WaterConfirmCard({
  waterMl,
  isDemo,
  onSelectWaterMl,
}: WaterConfirmCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={styles.card}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Confirm Water Quantity</Text>
      {isDemo ? <DemoBadge visible /> : null}
      <Text style={[TYPE.h1, styles.tabular, { color: palette.accentCyan }]}>
        {formatHydrationMl(waterMl)}
      </Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Photo capture records container presence and user-confirmed volume; it does not prove swallowing.
      </Text>
      <View style={styles.presetRow}>
        {WATER_PRESETS.map((ml) => {
          const selected = waterMl === ml;
          return (
            <Pressable
              key={ml}
              onPress={() => onSelectWaterMl(ml)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Select ${formatHydrationMl(ml)}`}
              style={[
                styles.presetBtn,
                {
                  backgroundColor: selected ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: selected ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
                {formatHydrationMl(ml)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  presetBtn: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
