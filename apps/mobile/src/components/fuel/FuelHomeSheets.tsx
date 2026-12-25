import React from "react";
import { FuelBarcodeOcrSheet } from "@/src/components/fuel/FuelBarcodeOcrSheet";
import { FuelCustomFoodSheet } from "@/src/components/fuel/FuelCustomFoodSheet";
import { FuelFoodErrorSheet } from "@/src/components/fuel/FuelFoodErrorSheet";
import { FuelNextMealSheet } from "@/src/components/fuel/FuelNextMealSheet";
import { FuelTargetsSheet } from "@/src/components/fuel/FuelTargetsSheet";
import type { FuelQuickSheetId } from "@/src/components/fuel/fuelTypes";
import { FuelUtensilsSheet } from "@/src/components/fuel/FuelUtensilsSheet";
import { FuelVoiceParseSheet } from "@/src/components/fuel/FuelVoiceParseSheet";
import type { useFuelQuickTools } from "@/src/components/fuel/useFuelQuickTools";
import type { useFuelSettingsTools } from "@/src/components/fuel/useFuelSettingsTools";
import type { FoodDetailResponse, TargetMode } from "@/src/lib/api";

interface FuelHomeSheetsProps {
  readonly activeSheet: FuelQuickSheetId;
  readonly onClose: () => void;
  readonly targetMode: TargetMode;
  readonly noNumbersMode: boolean;
  readonly conservativeMode: boolean;
  readonly quickTools: ReturnType<typeof useFuelQuickTools>;
  readonly settingsTools: ReturnType<typeof useFuelSettingsTools>;
  readonly onCustomFoodSaved: (food: FoodDetailResponse) => void;
}

export function FuelHomeSheets({
  activeSheet,
  onClose,
  targetMode,
  noNumbersMode,
  conservativeMode,
  quickTools,
  settingsTools,
  onCustomFoodSaved,
}: FuelHomeSheetsProps) {
  return (
    <>
      <FuelVoiceParseSheet
        visible={activeSheet === "voice"}
        voiceText={quickTools.voiceText}
        onChangeVoiceText={quickTools.setVoiceText}
        loading={quickTools.voiceLoading}
        saving={quickTools.voiceSaving}
        result={quickTools.voiceResult}
        items={quickTools.voiceItems}
        noNumbersMode={noNumbersMode}
        onParse={() => void quickTools.runVoiceParse()}
        onAdjustGrams={quickTools.adjustVoiceItemGrams}
        onRemoveItem={quickTools.removeVoiceItem}
        onConfirmLog={(mt) => {
          void quickTools.confirmAndLogVoiceMeal(mt).then((ok) => {
            if (ok) onClose();
          });
        }}
        onClose={onClose}
      />

      <FuelBarcodeOcrSheet
        visible={activeSheet === "barcode"}
        barcodeInput={quickTools.barcodeInput}
        onChangeBarcodeInput={quickTools.setBarcodeInput}
        barcodeLoading={quickTools.barcodeLoading}
        barcodeResult={quickTools.barcodeResult}
        ocrText={quickTools.ocrText}
        onChangeOcrText={quickTools.setOcrText}
        ocrLoading={quickTools.ocrLoading}
        ocrResult={quickTools.ocrResult}
        noNumbersMode={noNumbersMode}
        onLookupBarcode={() => void quickTools.runBarcodeLookup()}
        onAddBarcodeToBuilder={quickTools.addBarcodeItemToBuilder}
        onParseOcr={() => void quickTools.runOcrParse()}
        onPrefillCustomFood={settingsTools.prefillCustomFoodFromOcr}
        onClose={onClose}
      />

      <FuelNextMealSheet
        visible={activeSheet === "next_meal"}
        slot={quickTools.nextMealSlot}
        loading={quickTools.nextMealLoading}
        data={quickTools.nextMealData}
        noNumbersMode={noNumbersMode}
        onSelectSlot={(s) => void quickTools.loadNextMeal(s)}
        onAddOption={(opt) => void quickTools.onAddNextMealToBuilder(opt)}
        onClose={onClose}
      />

      <FuelTargetsSheet
        visible={activeSheet === "targets"}
        targetMode={targetMode}
        noNumbersMode={noNumbersMode}
        conservativeMode={conservativeMode}
        customKcal={settingsTools.customKcal}
        onChangeCustomKcal={settingsTools.setCustomKcal}
        customProtein={settingsTools.customProtein}
        onChangeCustomProtein={settingsTools.setCustomProtein}
        saving={settingsTools.savingTargets}
        onSaveCustom={() => {
          void settingsTools.saveCustomTargets().then((ok) => {
            if (ok) onClose();
          });
        }}
        onResetRecommended={() => {
          void settingsTools.resetToRecommendedTargets().then((ok) => {
            if (ok) onClose();
          });
        }}
        onClose={onClose}
      />

      <FuelUtensilsSheet
        visible={activeSheet === "utensils"}
        drafts={settingsTools.utensilDrafts}
        onChangeDraft={settingsTools.setUtensilDraft}
        saving={settingsTools.savingUtensils}
        onSave={() => {
          void settingsTools.saveUtensils().then((ok) => {
            if (ok) onClose();
          });
        }}
        onClose={onClose}
      />

      <FuelCustomFoodSheet
        visible={activeSheet === "custom_food"}
        draft={settingsTools.customFoodDraft}
        onChangeDraft={settingsTools.setCustomFoodDraft}
        saving={settingsTools.savingCustomFood}
        onSubmit={() => {
          void settingsTools.submitCustomFood().then((created) => {
            if (created) onCustomFoodSaved(created);
          });
        }}
        onClose={onClose}
      />

      <FuelFoodErrorSheet
        visible={activeSheet === "report_error"}
        foodName={settingsTools.reportTarget?.name ?? null}
        submitting={settingsTools.submittingReport}
        onSubmit={(issueType, description) => {
          if (!settingsTools.reportTarget) return;
          void settingsTools
            .submitFoodErrorReport(settingsTools.reportTarget.id, {
              issue_type: issueType,
              description,
              suggested_correction: {},
            })
            .then((ok) => {
              if (ok) onClose();
            });
        }}
        onClose={onClose}
      />
    </>
  );
}
