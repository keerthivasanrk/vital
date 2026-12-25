import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BookmarkPlus, Trash2 } from "lucide-react-native";
import { FuelFoodErrorSheet } from "@/src/components/fuel/FuelFoodErrorSheet";
import { FuelMealDetailItemsCard } from "@/src/components/fuel/FuelMealDetailItemsCard";
import { FuelMealDetailMetaCard } from "@/src/components/fuel/FuelMealDetailMetaCard";
import {
  DeleteMealConfirmModal,
  SaveAsRecipeSheet,
} from "@/src/components/fuel/FuelMealDetailSheets";
import { useMealDetailState } from "@/src/components/fuel/useMealDetailState";
import { SecondaryButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import { formatMealType } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function FuelMealDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const mealId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useMealDetailState(mealId);
  const { loadMeal } = state;

  const [showRecipeSheet, setShowRecipeSheet] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  useEffect(() => {
    void loadMeal();
  }, [loadMeal]);

  if (state.loading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.accentLimeText} size="large" />
      </View>
    );
  }

  const currentScale =
    Math.min(1, Math.max(0.01, state.consumedFraction)) / Math.max(1, state.sharedServings);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom + 24, 40) }]}
    >
      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={loadMeal} /> : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.successText }]}>{state.statusMsg}</Text>
      ) : null}

      {state.meal ? (
        <>
          <FuelMealDetailMetaCard
            meal={state.meal}
            noNumbersMode={state.noNumbersMode}
            mealType={state.mealType}
            onSelectMealType={state.setMealType}
            richness={state.richness}
            onSelectRichness={state.setRichness}
            sharedServings={state.sharedServings}
            onChangeSharedServings={state.setSharedServings}
            consumedFraction={state.consumedFraction}
            onChangeConsumedFraction={state.setConsumedFraction}
          />

          <FuelMealDetailItemsCard
            items={state.items}
            currentScale={currentScale}
            noNumbersMode={state.noNumbersMode}
            onAdjustGrams={state.adjustItemGrams}
            onAdjustOil={state.adjustItemOil}
            onReportError={(foodId, name) => state.setReportTarget({ id: foodId, name })}
          />

          <VitalButton
            testID="update-meal-btn"
            label={i18n.t("fuel.updateMeal")}
            loading={state.saving}
            onPress={() => void state.saveChanges()}
          />
          <SecondaryButton
            testID="save-as-recipe-btn"
            label={i18n.t("fuel.saveAsRecipe")}
            icon={<BookmarkPlus size={16} color={palette.textPrimary} />}
            onPress={() => setShowRecipeSheet(true)}
          />
          <VitalButton
            testID="delete-meal-btn"
            label={i18n.t("fuel.deleteMeal")}
            variant="danger"
            icon={<Trash2 size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
            onPress={() => setShowDeleteModal(true)}
          />
        </>
      ) : null}

      <SaveAsRecipeSheet
        visible={showRecipeSheet}
        defaultName={`${formatMealType(state.mealType)} Recipe`}
        defaultServings={state.sharedServings}
        saving={state.savingRecipe}
        onSave={(name, servings) => {
          void state.saveAsRecipe(name, servings).then((ok) => {
            if (ok) setShowRecipeSheet(false);
          });
        }}
        onClose={() => setShowRecipeSheet(false)}
      />

      <DeleteMealConfirmModal
        visible={showDeleteModal}
        deleting={state.deleting}
        onConfirm={() => void state.confirmDelete(() => router.back())}
        onCancel={() => setShowDeleteModal(false)}
      />

      <FuelFoodErrorSheet
        visible={Boolean(state.reportTarget)}
        foodName={state.reportTarget?.name ?? null}
        submitting={state.submittingReport}
        onSubmit={(issueType, description) => {
          void state.submitErrorReport({
            issue_type: issueType,
            description,
            suggested_correction: {},
          });
        }}
        onClose={() => state.setReportTarget(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
