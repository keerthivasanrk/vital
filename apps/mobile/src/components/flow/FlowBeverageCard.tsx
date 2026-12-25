import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { CORE_BEVERAGE_ORDER } from "@/src/components/flow/flowDefaults";
import { Chip } from "@/src/components/ui/Chip";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationBeverageOption, HydrationBeverageType } from "@/src/lib/api";
import { formatBeverageType } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface FlowBeverageCardProps {
  readonly selectedBeverage: HydrationBeverageType;
  readonly catalog: Readonly<Record<string, HydrationBeverageOption>>;
  readonly sodiumMg: number;
  readonly potassiumMg: number;
  readonly onSelectBeverage: (bev: HydrationBeverageType) => void;
}

export function FlowBeverageCard({
  selectedBeverage,
  catalog,
  sodiumMg,
  potassiumMg,
  onSelectBeverage,
}: FlowBeverageCardProps) {
  const { palette } = useTheme();
  const activeSpec = catalog[selectedBeverage] ?? catalog.water;

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("flow.beveragesTitle")}
        </Text>
        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
          BHI {activeSpec ? `${activeSpec.factor.toFixed(2)}x` : "1.00x"}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
      >
        {CORE_BEVERAGE_ORDER.map((bevKey) => {
          const spec = catalog[bevKey];
          const factorLabel = spec ? `${spec.factor.toFixed(2)}x` : "1.00x";
          return (
            <Chip
              key={bevKey}
              testID={`bev-pill-${bevKey}`}
              domain="flow"
              selected={selectedBeverage === bevKey}
              label={`${formatBeverageType(bevKey)} · ${factorLabel}`}
              accessibilityLabel={`${formatBeverageType(bevKey)} hydration factor ${factorLabel}`}
              onPress={() => onSelectBeverage(bevKey)}
            />
          );
        })}
      </ScrollView>

      <View
        testID="flow-electrolytes-card"
        style={[
          styles.electrolytesBox,
          { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
        ]}
      >
        <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
          {i18n.t("flow.electrolytesTitle")}
        </Text>
        <View style={styles.metricRow}>
          <View style={styles.metricCell}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {i18n.t("flow.sodiumLabel")}
            </Text>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatNumber(Math.round(sodiumMg))} mg
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: palette.divider }]} />
          <View style={styles.metricCell}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {i18n.t("flow.potassiumLabel")}
            </Text>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatNumber(Math.round(potassiumMg))} mg
            </Text>
          </View>
        </View>
        {activeSpec && (activeSpec.sodium_mg > 0 || activeSpec.potassium_mg > 0) ? (
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
            Per {activeSpec.reference_ml} mL {formatBeverageType(selectedBeverage)}:{" "}
            {formatNumber(activeSpec.sodium_mg)} mg Na · {formatNumber(activeSpec.potassium_mg)} mg K
          </Text>
        ) : null}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  pillRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
  electrolytesBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  metricRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  metricCell: { flex: 1, gap: 2 },
  divider: { width: 1, height: 28 },
});
