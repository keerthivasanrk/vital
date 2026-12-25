import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CheckSquare, Square } from "lucide-react-native";
import { Chip } from "@/src/components/ui/Chip";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { computeBarbellPlatesKg } from "@/src/lib/trainPlayerMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";
import type { SwapTarget } from "@/src/components/train/useWorkoutPlayer";

const PRESET_WEIGHTS_KG = [40, 60, 80, 100, 120] as const;
const CHECKLIST_ITEMS = [
  { key: "mob_1", phase: "Warm-Up", label: "3-min brisk pulse raiser & shoulder circles" },
  { key: "mob_2", phase: "Warm-Up", label: "2 light ramp-up sets focusing on control" },
  { key: "cool_1", phase: "Cool-Down", label: "2-min nasal breathing down-regulation" },
  { key: "cool_2", phase: "Cool-Down", label: "Gentle stretch for primary muscles trained" },
] as const;

export function PlateCalculatorSheet({
  visible,
  initialTargetKg,
  onClose,
}: {
  readonly visible: boolean;
  readonly initialTargetKg: number;
  readonly onClose: () => void;
}) {
  const { palette } = useTheme();
  const [targetText, setTargetText] = useState<string | null>(null);
  const [barKg, setBarKg] = useState<15 | 20>(20);
  const effectiveText = targetText ?? String(initialTargetKg > 20 ? initialTargetKg : 60);
  const parsed = parseFloat(effectiveText) || barKg;
  const breakdown = computeBarbellPlatesKg(parsed, barKg);

  function handleClose(): void {
    setTargetText(null);
    onClose();
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={handleClose}
      title="Barbell Plate Calculator"
      subtitle="Per-side breakdown using 20 / 15 / 10 / 5 / 2.5 / 1.25 kg plates"
    >
      <View style={styles.chipRow}>
        {[20, 15].map((b) => (
          <Chip
            key={b}
            domain="train"
            selected={barKg === b}
            label={`${b} kg Bar`}
            onPress={() => setBarKg(b as 15 | 20)}
          />
        ))}
        {PRESET_WEIGHTS_KG.map((w) => (
          <Chip
            key={w}
            domain="flow"
            selected={parsed === w}
            label={`${w} kg`}
            onPress={() => setTargetText(String(w))}
          />
        ))}
      </View>
      <VitalInput
        testID="plate-calc-input"
        label="Target Total Load (kg)"
        value={effectiveText}
        onChangeText={setTargetText}
        keyboardType="numeric"
      />
      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
          Loaded Total: {formatNumber(breakdown.achievedKg, { decimals: 2 })} kg
          {breakdown.remainderKg > 0
            ? ` (${formatNumber(breakdown.remainderKg, { decimals: 2 })} kg unallocated)`
            : ""}
        </Text>
        {breakdown.perSide.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Empty {barKg} kg barbell (no side plates needed).
          </Text>
        ) : (
          breakdown.perSide.map((p) => (
            <View key={p.weightKg} style={[styles.rowBetween, { borderBottomColor: palette.divider }]}>
              <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                {formatNumber(p.weightKg, { decimals: p.weightKg % 1 === 0 ? 0 : 2 })} kg plate
              </Text>
              <Text style={[TYPE.body, TABULAR_NUMS, { color: palette.textPrimary }]}>
                {formatNumber(p.count)} per side
              </Text>
            </View>
          ))
        )}
      </VitalSurface>
    </VitalBottomSheet>
  );
}

export function WarmupCooldownSheet({
  visible,
  onClose,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  const { palette } = useTheme();
  const [checked, setChecked] = useState<Readonly<Record<string, boolean>>>({});

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Warm-Up & Cool-Down"
      subtitle="Low-friction prep and post-session recovery checklist"
    >
      {CHECKLIST_ITEMS.map((item) => {
        const isDone = Boolean(checked[item.key]);
        return (
          <Pressable
            key={item.key}
            testID={`checklist-item-${item.key}`}
            onPress={() => setChecked((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isDone }}
            style={[
              styles.checkRow,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
            ]}
          >
            {isDone ? (
              <CheckSquare size={20} color={palette.accentLimeText} />
            ) : (
              <Square size={20} color={palette.textSecondary} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
                {item.phase}
              </Text>
              <Text style={[TYPE.body, { color: palette.textPrimary }]}>{item.label}</Text>
            </View>
          </Pressable>
        );
      })}
      <VitalButton label="Done" onPress={onClose} />
    </VitalBottomSheet>
  );
}

export function ExerciseSwapSheet({
  target,
  busy,
  onSelectAlternative,
  onClose,
}: {
  readonly target: SwapTarget | null;
  readonly busy: boolean;
  readonly onSelectAlternative: (index: number, altName: string) => void;
  readonly onClose: () => void;
}) {
  const { palette } = useTheme();
  return (
    <VitalBottomSheet
      visible={Boolean(target)}
      onClose={onClose}
      title={`Swap · ${target?.exerciseName ?? ""}`}
      subtitle="Choose an equipment-friendly alternative"
    >
      {target && target.alternatives.length > 0 ? (
        target.alternatives.map((alt) => (
          <VitalButton
            key={alt}
            label={alt}
            variant="secondary"
            disabled={busy}
            onPress={() => {
              onSelectAlternative(target.index, alt);
              onClose();
            }}
          />
        ))
      ) : (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          No preset alternatives listed for this movement.
        </Text>
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkRow: {
    minHeight: 52,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
});
