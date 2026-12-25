import React, { useEffect } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { NutrientDetailRow } from "@/src/components/fuel/NutrientDetailRow";
import { NutrientSummaryCard } from "@/src/components/fuel/NutrientSummaryCard";
import {
  NUTRIENT_CATEGORY_TABS,
  useNutrientsState,
} from "@/src/components/fuel/useNutrientsState";
import { SecondaryButton } from "@/src/components/ui/Button";
import { Chip } from "@/src/components/ui/Chip";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING } from "@/src/theme/tokens";

export default function FuelNutrientsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useNutrientsState();
  const { loadNutrients } = state;

  useEffect(() => {
    void loadNutrients();
  }, [loadNutrients]);

  if (state.loading && !state.summary) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.accentLimeText} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {state.errorMsg ? (
        <ErrorBanner message={state.errorMsg} onRetry={() => void loadNutrients()} />
      ) : null}

      <NutrientSummaryCard
        coveragePct={state.coveragePct}
        unmeasuredCount={state.unmeasuredCount}
        hasTulWarnings={state.hasTulWarnings}
        tulWarnings={state.tulWarnings}
        summaryNotice={state.summary?.summary_notice}
        singleDayDisclaimer={state.disclaimer}
        noNumbersMode={state.noNumbersMode}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {NUTRIENT_CATEGORY_TABS.map((tab) => (
          <Chip
            key={tab.id}
            testID={`nutrient-cat-${tab.id}`}
            label={tab.label}
            domain="fuel"
            selected={state.category === tab.id}
            onPress={() => state.setCategory(tab.id)}
          />
        ))}
      </ScrollView>

      {state.filteredNutrients.length === 0 ? (
        <EmptyState
          title="No nutrient entries in this view"
          description={i18n.t("fuel.emptyMicros")}
          actionLabel="Back to FUEL"
          onAction={() => router.back()}
          accent="cyan"
        />
      ) : (
        state.filteredNutrients.map((item) => (
          <NutrientDetailRow
            key={item.key}
            item={item}
            noNumbersMode={state.noNumbersMode}
          />
        ))
      )}

      <SecondaryButton label="Back to FUEL" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  filterRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
});
