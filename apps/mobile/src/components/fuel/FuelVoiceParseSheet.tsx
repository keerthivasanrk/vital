import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { VoiceMealParseResponse, VoiceParsedItem } from "@/src/lib/api";
import { formatFoodUnit, formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelVoiceParseSheetProps {
  readonly visible: boolean;
  readonly voiceText: string;
  readonly onChangeVoiceText: (text: string) => void;
  readonly loading: boolean;
  readonly saving: boolean;
  readonly result: VoiceMealParseResponse | null;
  readonly items: readonly VoiceParsedItem[];
  readonly noNumbersMode: boolean;
  readonly onParse: () => void;
  readonly onAdjustGrams: (idx: number, deltaG: number) => void;
  readonly onRemoveItem: (idx: number) => void;
  readonly onConfirmLog: (mealType: "breakfast" | "lunch" | "snack" | "dinner") => void;
  readonly onClose: () => void;
}

export function FuelVoiceParseSheet(props: FuelVoiceParseSheetProps) {
  const { palette } = useTheme();
  const [mealType, setMealType] = useState<"breakfast" | "lunch" | "snack" | "dinner">("lunch");

  return (
    <VitalBottomSheet
      visible={props.visible}
      onClose={props.onClose}
      title={i18n.t("fuel.voiceParseTitle")}
      subtitle="Type or dictate natural servings (katori, roti, tbsp, glass)"
    >
      <VitalInput
        testID="voice-parse-input"
        label="Meal description"
        placeholder={i18n.t("fuel.voiceParsePlaceholder")}
        value={props.voiceText}
        onChangeText={props.onChangeVoiceText}
        multiline
      />
      <VitalButton
        testID="voice-parse-submit-btn"
        label="Parse Meal"
        loading={props.loading}
        onPress={props.onParse}
      />

      {props.result && props.result.unmatched_segments.length > 0 ? (
        <Banner
          tone="warning"
          title={i18n.t("fuel.voiceUnmatched")}
          message={props.result.unmatched_segments.join(", ")}
        />
      ) : null}

      {props.result?.attribution ? (
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>{props.result.attribution}</Text>
      ) : null}

      {props.items.map((it, idx) => (
        <View
          key={`${it.canonical_name}-${idx}`}
          style={[styles.itemCard, { backgroundColor: palette.surfaceElevated }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {it.canonical_name}
            </Text>
            {props.noNumbersMode ? (
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {formatFoodUnit(it.unit)}
              </Text>
            ) : (
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatGrams(it.quantity_g, 0)} ({formatFoodUnit(it.unit)}) ·{" "}
                {formatCalories(it.calories)} · {formatGrams(it.protein_g)} P
              </Text>
            )}
          </View>
          <View style={styles.stepRow}>
            <Pressable
              onPress={() => props.onAdjustGrams(idx, -25)}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${it.canonical_name} by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Minus size={14} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => props.onAdjustGrams(idx, 25)}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${it.canonical_name} by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Plus size={14} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => props.onRemoveItem(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${it.canonical_name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Trash2 size={14} color={palette.errorText} />
            </Pressable>
          </View>
        </View>
      ))}

      {props.items.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {(["breakfast", "lunch", "snack", "dinner"] as const).map((mt) => (
              <Pressable
                key={mt}
                onPress={() => setMealType(mt)}
                accessibilityRole="button"
                accessibilityState={{ selected: mealType === mt }}
                accessibilityLabel={`Select ${formatMealType(mt)}`}
                style={[
                  styles.chipPill,
                  {
                    backgroundColor:
                      mealType === mt ? palette.accentCyan : palette.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: mealType === mt ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatMealType(mt)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <VitalButton
            testID="voice-parse-confirm-btn"
            label={i18n.t("fuel.voiceParseConfirm")}
            loading={props.saving}
            onPress={() => props.onConfirmLog(mealType)}
          />
        </View>
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  itemCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  stepRow: { flexDirection: "row", gap: 6 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: { flexDirection: "row", gap: 8 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
