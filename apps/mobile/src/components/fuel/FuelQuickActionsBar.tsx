import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  Activity,
  CalendarDays,
  Copy,
  Mic,
  PlusCircle,
  ScanBarcode,
  Sparkles,
  Utensils,
} from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface FuelQuickActionsBarProps {
  readonly copyingYesterday: boolean;
  readonly onOpenVoice: () => void;
  readonly onOpenBarcode: () => void;
  readonly onOpenNextMeal: () => void;
  readonly onCopyYesterday: () => void;
  readonly onOpenNutrients: () => void;
  readonly onOpenPlan: () => void;
  readonly onOpenUtensils: () => void;
  readonly onOpenCustomFood: () => void;
}

interface QuickActionDef {
  readonly id: string;
  readonly label: string;
  readonly a11yLabel: string;
  readonly onPress: () => void;
  readonly loading?: boolean;
  readonly renderIcon: (color: string) => React.ReactNode;
}

export function FuelQuickActionsBar(props: FuelQuickActionsBarProps) {
  const { palette } = useTheme();

  const actions: readonly QuickActionDef[] = [
    {
      id: "voice",
      label: "Voice / NL Parse",
      a11yLabel: "Open voice or natural language meal parser",
      onPress: props.onOpenVoice,
      renderIcon: (c) => <Mic size={16} color={c} />,
    },
    {
      id: "barcode",
      label: "Barcode / OCR",
      a11yLabel: "Open barcode lookup and label OCR",
      onPress: props.onOpenBarcode,
      renderIcon: (c) => <ScanBarcode size={16} color={c} />,
    },
    {
      id: "next_meal",
      label: "What Should I Eat Next?",
      a11yLabel: "Get deterministic best-fit next meal suggestions",
      onPress: props.onOpenNextMeal,
      renderIcon: (c) => <Sparkles size={16} color={c} />,
    },
    {
      id: "copy_yesterday",
      label: "Copy Yesterday",
      a11yLabel: "Copy yesterday meals into today",
      onPress: props.onCopyYesterday,
      loading: props.copyingYesterday,
      renderIcon: (c) => <Copy size={16} color={c} />,
    },
    {
      id: "nutrients",
      label: "24 Nutrients",
      a11yLabel: "Open 24 nutrients breakdown",
      onPress: props.onOpenNutrients,
      renderIcon: (c) => <Activity size={16} color={c} />,
    },
    {
      id: "plan",
      label: "Plan & Challenges",
      a11yLabel: "Open weekly meal plan and challenges",
      onPress: props.onOpenPlan,
      renderIcon: (c) => <CalendarDays size={16} color={c} />,
    },
    {
      id: "utensils",
      label: "My Bowls",
      a11yLabel: "Calibrate household bowls and utensils",
      onPress: props.onOpenUtensils,
      renderIcon: (c) => <Utensils size={16} color={c} />,
    },
    {
      id: "custom_food",
      label: "Custom Food",
      a11yLabel: "Create custom private food",
      onPress: props.onOpenCustomFood,
      renderIcon: (c) => <PlusCircle size={16} color={c} />,
    },
  ];

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {actions.map((item) => (
          <Pressable
            key={item.id}
            testID={`fuel-quick-action-${item.id}`}
            disabled={item.loading}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.a11yLabel}
            accessibilityState={{ busy: Boolean(item.loading), disabled: Boolean(item.loading) }}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.borderSubtle,
                opacity: item.loading ? 0.65 : pressed ? 0.8 : 1,
              },
            ]}
          >
            {item.loading ? (
              <ActivityIndicator size="small" color={palette.accentLimeText} />
            ) : (
              item.renderIcon(palette.accentLimeText)
            )}
            <Text style={[TYPE.caption, styles.label, { color: palette.textPrimary }]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: -SPACING.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
  },
  pill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  label: {
    fontWeight: "600",
    flexShrink: 1,
  },
});
