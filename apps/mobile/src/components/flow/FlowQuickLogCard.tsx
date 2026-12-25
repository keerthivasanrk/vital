import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GlassWater, Pencil, Plus } from "lucide-react-native";
import { Chip } from "@/src/components/ui/Chip";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { HydrationBeverageType, HydrationPresetItem } from "@/src/lib/api";
import { formatBeverageType } from "@/src/lib/copy";
import { formatHydrationChip, formatHydrationMl } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const QUICK_ADD_ML = [150, 250, 500] as const;

export interface FlowQuickLogCardProps {
  readonly selectedBeverage: HydrationBeverageType;
  readonly presets: readonly HydrationPresetItem[];
  readonly busy: boolean;
  readonly onQuickAddMl: (ml: number) => void;
  readonly onTapPreset: (preset: HydrationPresetItem) => void;
  readonly onOpenAddBottle: () => void;
  readonly onEditPreset: (preset: HydrationPresetItem) => void;
}

export function FlowQuickLogCard({
  selectedBeverage,
  presets,
  busy,
  onQuickAddMl,
  onTapPreset,
  onOpenAddBottle,
  onEditPreset,
}: FlowQuickLogCardProps) {
  const { palette } = useTheme();
  const actionBg = palette.mode === "dark" ? palette.accentCyan : palette.info;
  const actionInk = palette.mode === "dark" ? "#0A1017" : "#FFFFFF";

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("flow.quickAddTitle")} · {formatBeverageType(selectedBeverage)}
        </Text>
      </View>

      <View style={styles.chipRow}>
        {QUICK_ADD_ML.map((ml) => (
          <Pressable
            key={ml}
            testID={`flow-quick-ml-${ml}`}
            onPress={() => onQuickAddMl(ml)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Log ${formatHydrationChip(ml)} ${formatBeverageType(selectedBeverage)}`}
            style={({ pressed }) => [
              styles.quickChip,
              { backgroundColor: actionBg, opacity: busy ? 0.6 : pressed ? 0.84 : 1 },
            ]}
          >
            <Text style={[TYPE.callout, TABULAR_NUMS, { color: actionInk, fontWeight: "700" }]}>
              {formatHydrationChip(ml)}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.bottlesHeader}>
        <View style={styles.titleIconRow}>
          <GlassWater size={16} color={palette.textSecondary} />
          <Text style={[TYPE.callout, { color: palette.textPrimary, fontWeight: "600" }]}>
            {i18n.t("flow.myBottlesTitle")}
          </Text>
        </View>
        <Pressable
          testID="flow-manage-bottles-btn"
          onPress={onOpenAddBottle}
          accessibilityRole="button"
          accessibilityLabel={i18n.t("flow.manageBottles")}
          style={[styles.manageBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          <Plus size={14} color={palette.textPrimary} />
          <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
            {i18n.t("flow.manageBottles")}
          </Text>
        </Pressable>
      </View>

      <View style={styles.presetGrid}>
        {presets.map((preset) => (
          <View key={preset.id} style={styles.presetItem}>
            <Chip
              testID={`flow-preset-${preset.id}`}
              domain="flow"
              disabled={busy}
              label={`${preset.label} · ${formatHydrationMl(preset.volume_ml)}`}
              accessibilityLabel={`Log ${preset.label} ${formatHydrationMl(preset.volume_ml)}`}
              onPress={() => onTapPreset(preset)}
            />
            {preset.is_custom ? (
              <Pressable
                testID={`flow-edit-preset-${preset.id}`}
                onPress={() => onEditPreset(preset)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${preset.label}`}
                style={[styles.editBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Pencil size={14} color={palette.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  quickChip: {
    minWidth: 84,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  bottlesHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  titleIconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs },
  manageBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  presetGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  presetItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  editBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
