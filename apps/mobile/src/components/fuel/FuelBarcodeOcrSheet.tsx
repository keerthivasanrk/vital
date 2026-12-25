import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Banner } from "@/src/components/ui/Banner";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { BarcodeLookupResponse, LabelOcrParseResponse } from "@/src/lib/api";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const OFF_ODBL_DEFAULT =
  "Contains data from Open Food Facts, available under the Open Database License (ODbL).";

interface FuelBarcodeOcrSheetProps {
  readonly visible: boolean;
  readonly barcodeInput: string;
  readonly onChangeBarcodeInput: (text: string) => void;
  readonly barcodeLoading: boolean;
  readonly barcodeResult: BarcodeLookupResponse | null;
  readonly ocrText: string;
  readonly onChangeOcrText: (text: string) => void;
  readonly ocrLoading: boolean;
  readonly ocrResult: LabelOcrParseResponse | null;
  readonly noNumbersMode: boolean;
  readonly onLookupBarcode: () => void;
  readonly onAddBarcodeToBuilder: () => void;
  readonly onParseOcr: () => void;
  readonly onPrefillCustomFood: (ocr: LabelOcrParseResponse) => void;
  readonly onClose: () => void;
}

export function FuelBarcodeOcrSheet(props: FuelBarcodeOcrSheetProps) {
  const { palette } = useTheme();
  const [mode, setMode] = useState<"barcode" | "ocr">("barcode");
  const br = props.barcodeResult;
  const isOpenFoodFacts =
    br?.source_code === "OPEN_FOOD_FACTS" || br?.source?.code === "OPEN_FOOD_FACTS";
  const offNotice = br?.source_attribution || br?.source?.attribution || OFF_ODBL_DEFAULT;

  return (
    <VitalBottomSheet
      visible={props.visible}
      onClose={props.onClose}
      title="Barcode & Label OCR"
      subtitle="Look up packaged foods or extract nutrition label text"
    >
      <SegmentedControl
        value={mode}
        onChange={setMode}
        accessibilityLabel="Choose barcode lookup or label OCR"
        options={[
          { value: "barcode", label: "Barcode" },
          { value: "ocr", label: "Label OCR" },
        ]}
      />

      {mode === "barcode" ? (
        <View style={styles.section}>
          <VitalInput
            testID="barcode-input"
            label={i18n.t("fuel.barcodeLookup")}
            placeholder={i18n.t("fuel.barcodePlaceholder")}
            value={props.barcodeInput}
            onChangeText={props.onChangeBarcodeInput}
          />
          <VitalButton
            testID="barcode-lookup-btn"
            label={i18n.t("fuel.barcodeLookup")}
            loading={props.barcodeLoading}
            onPress={props.onLookupBarcode}
          />
          {br ? (
            <View style={[styles.resultBox, { backgroundColor: palette.surfaceElevated }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {br.canonical_name}
              </Text>
              {!props.noNumbersMode ? (
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {formatCalories(br.calories_per_100g)} · {formatGrams(br.protein_g_per_100g)} P ·{" "}
                  {formatGrams(br.carbs_g_per_100g ?? 0)} C · {formatGrams(br.fat_g_per_100g ?? 0)}{" "}
                  F per 100 g
                </Text>
              ) : null}
              {isOpenFoodFacts || br.source_attribution ? (
                <Banner tone="info" message={offNotice} />
              ) : null}
              <VitalButton
                testID="barcode-add-to-builder-btn"
                label="Add to Meal Builder"
                onPress={props.onAddBarcodeToBuilder}
              />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.section}>
          <VitalInput
            testID="ocr-raw-input"
            label={i18n.t("fuel.labelOcrTitle")}
            placeholder="Per 100g: Energy 380 kcal, Protein 12g, Carbs 60g, Fat 9g"
            value={props.ocrText}
            onChangeText={props.onChangeOcrText}
            multiline
          />
          <VitalButton
            testID="ocr-parse-btn"
            label="Parse Nutrition Label"
            loading={props.ocrLoading}
            onPress={props.onParseOcr}
          />
          {props.ocrResult ? (
            <View style={[styles.resultBox, { backgroundColor: palette.surfaceElevated }]}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {i18n.t("fuel.labelOcrConfirmNotice")}
              </Text>
              {props.ocrResult.confidence_flags.warnings.length > 0 ? (
                <Banner
                  tone="warning"
                  message={props.ocrResult.confidence_flags.warnings.join(" ")}
                />
              ) : null}
              {!props.noNumbersMode ? (
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
                  Per 100 g: {Math.round(props.ocrResult.per_100g.calories_per_100g ?? 0)} kcal ·{" "}
                  {props.ocrResult.per_100g.protein_g_per_100g ?? 0} g P ·{" "}
                  {props.ocrResult.per_100g.carbs_g_per_100g ?? 0} g C ·{" "}
                  {props.ocrResult.per_100g.fat_g_per_100g ?? 0} g F
                </Text>
              ) : null}
              <VitalButton
                testID="ocr-prefill-custom-btn"
                label="Review & Save as Custom Food"
                onPress={() => props.onPrefillCustomFood(props.ocrResult!)}
              />
            </View>
          ) : null}
        </View>
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  resultBox: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
});
