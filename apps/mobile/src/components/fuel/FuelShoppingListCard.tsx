import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp, ShoppingBasket } from "lucide-react-native";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ShoppingListCategory } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelShoppingListCardProps {
  readonly shoppingList: Readonly<Record<string, ShoppingListCategory>> | undefined;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

const ORDERED_BUCKETS: readonly { readonly key: string; readonly labelKey: string }[] = [
  { key: "Grains & Dals", labelKey: "fuel.shoppingGrainsDals" },
  { key: "Dairy & Protein", labelKey: "fuel.shoppingDairyProtein" },
  { key: "Produce", labelKey: "fuel.shoppingProduce" },
  { key: "Pantry & Fats", labelKey: "fuel.shoppingPantryFats" },
];

export function FuelShoppingListCard({
  shoppingList,
  expanded,
  onToggle,
}: FuelShoppingListCardProps) {
  const { palette } = useTheme();
  if (!shoppingList) return null;

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Pressable
        testID="toggle-shopping-list-btn"
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel="Toggle weekly shopping list"
        accessibilityState={{ expanded }}
        style={styles.toggleRow}
      >
        <View style={styles.titleRow}>
          <ShoppingBasket size={18} color={palette.accentCyan} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {i18n.t("fuel.shoppingListTitle")}
          </Text>
        </View>
        <View style={styles.chevronRow}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            {expanded ? "Hide" : "Show"}
          </Text>
          {expanded ? (
            <ChevronUp size={18} color={palette.textSecondary} />
          ) : (
            <ChevronDown size={18} color={palette.textSecondary} />
          )}
        </View>
      </Pressable>

      {expanded ? (
        <View style={{ gap: SPACING.md }}>
          {ORDERED_BUCKETS.map((bucket) => {
            const entries = shoppingList[bucket.key] ?? [];
            return (
              <View
                key={bucket.key}
                testID={`shopping-bucket-${bucket.key}`}
                style={[styles.bucketBox, { backgroundColor: palette.surfaceElevated }]}
              >
                <Text style={[TYPE.bodyStrong, { color: palette.accentLimeText }]}>
                  {i18n.t(bucket.labelKey)}
                </Text>
                {entries.length === 0 ? (
                  <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                    No items needed in this section this week.
                  </Text>
                ) : (
                  entries.map((entry) => (
                    <View
                      key={`${bucket.key}-${entry.item_name}`}
                      style={[styles.itemRow, { borderColor: palette.divider }]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>
                          {entry.item_name}
                        </Text>
                        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                          Days {entry.days.map((d) => formatNumber(d + 1)).join(", ")}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 2 }}>
                        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
                          {formatNumber(entry.total_servings, { decimals: 1 })} servings
                        </Text>
                        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                          {i18n.t("fuel.estimatedCost", {
                            amount: formatNumber(entry.estimated_cost_inr),
                          })}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            );
          })}
        </View>
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  chevronRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  bucketBox: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  itemRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
