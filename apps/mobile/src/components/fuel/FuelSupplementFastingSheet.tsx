import React, { useState } from "react";
import {
  FuelSupplementFastingFields,
  SUPPLEMENT_NUTRIENTS,
  type SupplementNutrientKey,
} from "@/src/components/fuel/FuelSupplementFastingFields";
import { Banner } from "@/src/components/ui/Banner";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import type { SupplementFastingCreateInput, SupplementFastingLogItem } from "@/src/lib/api";
import {
  type FastingMode,
  formatSupplementEntryKind,
  type SupplementEntryKind,
} from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";

interface FuelSupplementFastingSheetProps {
  readonly visible: boolean;
  readonly submitting: boolean;
  readonly onSubmit: (
    payload: SupplementFastingCreateInput
  ) => Promise<SupplementFastingLogItem | null>;
  readonly onClose: () => void;
}

export function FuelSupplementFastingSheet({
  visible,
  submitting,
  onSubmit,
  onClose,
}: FuelSupplementFastingSheetProps) {
  const [kind, setKind] = useState<SupplementEntryKind>("supplement");
  const [nutrientKey, setNutrientKey] = useState<SupplementNutrientKey>("iron_mg");
  const [suppName, setSuppName] = useState("Iron");
  const [suppDose, setSuppDose] = useState("60");
  const [fastingMode, setFastingMode] = useState<Exclude<FastingMode, "custom">>("Navratri");
  const [drinkName, setDrinkName] = useState("Drink");
  const [drinkVolumeMl, setDrinkVolumeMl] = useState("330");
  const [drinkAbvPct, setDrinkAbvPct] = useState("5");
  const [tulWarning, setTulWarning] = useState<string | null>(null);

  const handleSelectNutrient = (nextKey: SupplementNutrientKey) => {
    const prevMeta = SUPPLEMENT_NUTRIENTS.find((n) => n.key === nutrientKey);
    const nextMeta = SUPPLEMENT_NUTRIENTS.find((n) => n.key === nextKey);
    setNutrientKey(nextKey);
    if (nextMeta && (!suppName.trim() || suppName === prevMeta?.defaultName)) {
      setSuppName(nextMeta.defaultName);
    }
    setTulWarning(null);
  };

  const handleKindChange = (nextKind: SupplementEntryKind) => {
    setKind(nextKind);
    setTulWarning(null);
  };

  const handleSubmit = async () => {
    setTulWarning(null);
    let payload: SupplementFastingCreateInput;

    if (kind === "supplement") {
      const meta = SUPPLEMENT_NUTRIENTS.find((n) => n.key === nutrientKey) ?? SUPPLEMENT_NUTRIENTS[0];
      const dose = Math.max(0.1, parseFloat(suppDose) || 1);
      const nutrientsJson =
        nutrientKey === "vitamin_d_iu"
          ? { vitamin_d_mcg: Math.round((dose / 40) * 1000) / 1000 }
          : { [nutrientKey]: dose };
      payload = {
        entry_kind: "supplement",
        name: suppName.trim() || meta.defaultName,
        dose_value: dose,
        dose_unit: meta.unit,
        nutrients_json: nutrientsJson,
      };
    } else if (kind === "fasting") {
      payload = {
        entry_kind: "fasting",
        name: fastingMode,
        fasting_mode: fastingMode,
      };
    } else {
      const volume = parseFloat(drinkVolumeMl);
      const abv = parseFloat(drinkAbvPct);
      payload = {
        entry_kind: "alcohol",
        name: drinkName.trim() || "Alcoholic Beverage",
        ...(Number.isFinite(volume) && volume > 0
          ? {
              volume_ml: volume,
              abv_pct: Number.isFinite(abv) && abv >= 0.5 ? abv : 5,
            }
          : { standard_drinks: 1 }),
      };
    }

    const res = await onSubmit(payload);
    if (!res) return;
    if (res.tul_warning) {
      setTulWarning(res.tul_warning);
      return;
    }
    onClose();
  };

  const submitLabel =
    kind === "supplement"
      ? i18n.t("fuel.logSupplement")
      : kind === "fasting"
        ? i18n.t("fuel.logFasting")
        : i18n.t("fuel.logAlcohol");

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={() => {
        setTulWarning(null);
        onClose();
      }}
      title={i18n.t("fuel.fastingSupplementsTitle")}
      subtitle="Log supplements with upper-limit checks, fasting modes, or neutral beverage records"
    >
      <SegmentedControl
        testID="supp-fasting-segment"
        value={kind}
        onChange={handleKindChange}
        accessibilityLabel="Entry type"
        options={[
          { value: "supplement", label: formatSupplementEntryKind("supplement") },
          { value: "fasting", label: formatSupplementEntryKind("fasting") },
          { value: "alcohol", label: formatSupplementEntryKind("alcohol") },
        ]}
      />

      {tulWarning ? (
        <Banner
          testID="supp-tul-warning-banner"
          tone="warning"
          title={i18n.t("fuel.tulCaution")}
          message={tulWarning}
        />
      ) : null}

      <FuelSupplementFastingFields
        kind={kind}
        nutrientKey={nutrientKey}
        onSelectNutrient={handleSelectNutrient}
        suppName={suppName}
        onChangeSuppName={setSuppName}
        suppDose={suppDose}
        onChangeSuppDose={setSuppDose}
        fastingMode={fastingMode}
        onSelectFastingMode={setFastingMode}
        drinkName={drinkName}
        onChangeDrinkName={setDrinkName}
        drinkVolumeMl={drinkVolumeMl}
        onChangeDrinkVolumeMl={setDrinkVolumeMl}
        drinkAbvPct={drinkAbvPct}
        onChangeDrinkAbvPct={setDrinkAbvPct}
      />

      <VitalButton
        testID="supp-fasting-submit-btn"
        label={submitLabel}
        loading={submitting}
        onPress={() => void handleSubmit()}
      />
    </VitalBottomSheet>
  );
}
