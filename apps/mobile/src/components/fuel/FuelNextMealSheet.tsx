import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { MealSlot, NextMealResponse, NextMealSuggestion } from "@/src/lib/api";
import { formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelNextMealSheetProps {
  readonly visible: boolean;
  readonly slot: MealSlot;
  readonly loading: boolean;
  readonly data: NextMealResponse | null;
  readonly noNumbersMode: boolean;
  readonly onSelectSlot: (slot: MealSlot) => void;
  readonly onAddOption: (opt: NextMealSuggestion) => void;
  readonly onClose: () => void;
}

const SLOTS: readonly MealSlot[] = ["breakfast", "lunch", "snack", "dinner"];

export function FuelNextMealSheet(props: FuelNextMealSheetProps) {
  const { palette } = useTheme();
  const effectiveNoNumbers = props.noNumbersMode || Boolean(props.data?.no_numbers_mode);

  return (
    <VitalBottomSheet
      visible={props.visible}
      onClose={props.onClose}
      title="What Should I Eat Next?"
      subtitle={`${i18n.t("fuel.bestFitPlan")} · Adults 18+ non-diagnostic wellness`}
    >
      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
        {props.data?.headline || "Best-fit options for today"}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {SLOTS.map((s) => (
          <Pressable
            key={s}
            onPress={() => props.onSelectSlot(s)}
            accessibilityRole="button"
            accessibilityState={{ selected: props.slot === s }}
            accessibilityLabel={`Suggest ${formatMealType(s)} options`}
            style={[
              styles.chipPill,
              { backgroundColor: props.slot === s ? palette.accentLime : palette.surfaceElevated },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                {
                  color: props.slot === s ? palette.accentLimeInk : palette.textPrimary,
                  fontWeight: "700",
                },
              ]}
            >
              {formatMealType(s)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {!effectiveNoNumbers && props.data?.remaining ? (
        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
          Remaining today: {formatCalories(props.data.remaining.calories)} ·{" "}
          {formatGrams(props.data.remaining.protein_g)} protein
        </Text>
      ) : null}

      {props.loading ? (
        <ActivityIndicator color={palette.accentLimeText} size="small" />
      ) : (
        (props.data?.options ?? []).map((opt) => (
          <View
            key={opt.option_id}
            style={[styles.optionCard, { backgroundColor: palette.surfaceElevated }]}
          >
            <View style={styles.optionHeader}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {opt.title}
              </Text>
              <Badge tone="cyan" label={`~${formatNumber(opt.prep_minutes)} min`} />
            </View>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {opt.why_this_fits}
            </Text>
            {!effectiveNoNumbers ? (
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                {opt.serving_label} · {formatCalories(opt.calories)} · {formatGrams(opt.protein_g)} P
              </Text>
            ) : (
              <Text style={[TYPE.caption, { color: palette.textMuted }]}>{opt.serving_label}</Text>
            )}
            <VitalButton
              compact
              label="Add to Meal Builder"
              icon={<Plus size={15} color={palette.accentLimeInk} />}
              onPress={() => props.onAddOption(opt)}
            />
          </View>
        ))
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", gap: 8 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  optionCard: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  optionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
});
