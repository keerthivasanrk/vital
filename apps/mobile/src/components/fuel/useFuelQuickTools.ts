import { useCallback, useState } from "react";
import {
  type BarcodeLookupResponse,
  type LabelOcrParseResponse,
  type MealSlot,
  type NextMealResponse,
  type NextMealSuggestion,
  type VoiceMealParseResponse,
  type VoiceParsedItem,
  vitalClient,
} from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

interface UseFuelQuickToolsArgs {
  readonly onRefreshFuel: (statusMessage: string) => Promise<void>;
  readonly onError: (msg: string | null) => void;
  readonly onAddNextMealToBuilder: (option: NextMealSuggestion) => Promise<void>;
  readonly onAddBarcodeToBuilder: (food: BarcodeLookupResponse) => void;
}

export function useFuelQuickTools({
  onRefreshFuel,
  onError,
  onAddNextMealToBuilder,
  onAddBarcodeToBuilder,
}: UseFuelQuickToolsArgs) {
  const [voiceText, setVoiceText] = useState("");
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [voiceResult, setVoiceResult] = useState<VoiceMealParseResponse | null>(null);
  const [voiceItems, setVoiceItems] = useState<VoiceParsedItem[]>([]);

  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeResult, setBarcodeResult] = useState<BarcodeLookupResponse | null>(null);
  const [ocrText, setOcrText] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<LabelOcrParseResponse | null>(null);

  const [nextMealSlot, setNextMealSlot] = useState<MealSlot>("lunch");
  const [nextMealLoading, setNextMealLoading] = useState(false);
  const [nextMealData, setNextMealData] = useState<NextMealResponse | null>(null);
  const [copyingYesterday, setCopyingYesterday] = useState(false);

  const runVoiceParse = useCallback(async () => {
    if (!voiceText.trim() || voiceLoading) return;
    setVoiceLoading(true);
    onError(null);
    try {
      const res = await vitalClient.parseVoiceMeal(voiceText.trim());
      setVoiceResult(res);
      setVoiceItems([...res.parsed_items]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not parse meal text.");
    } finally {
      setVoiceLoading(false);
    }
  }, [onError, voiceLoading, voiceText]);

  const adjustVoiceItemGrams = useCallback((idx: number, deltaG: number) => {
    setVoiceItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const nextG = Math.max(10, Math.round(it.quantity_g + deltaG));
        const ratio = it.quantity_g > 0 ? nextG / it.quantity_g : 1;
        return {
          ...it,
          quantity_g: nextG,
          grams: nextG,
          calories: Math.round(it.calories * ratio * 10) / 10,
          protein_g: Math.round(it.protein_g * ratio * 10) / 10,
        };
      })
    );
  }, []);

  const removeVoiceItem = useCallback((idx: number) => {
    setVoiceItems((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const confirmAndLogVoiceMeal = useCallback(
    async (mealType: "breakfast" | "lunch" | "snack" | "dinner"): Promise<boolean> => {
      if (voiceItems.length === 0 || voiceSaving) return false;
      setVoiceSaving(true);
      onError(null);
      try {
        await vitalClient.logMeal({
          meal_type: mealType,
          input_method: "voice",
          items: voiceItems.map((it) => ({
            food_id: it.food_id,
            display_name: it.canonical_name,
            quantity_g: it.quantity_g,
            added_oil_g: it.added_oil_g,
          })),
        });
        trackTelemetryEvent("meal_saved", { surface: "fuel_voice", input_method: "voice" });
        setVoiceText("");
        setVoiceResult(null);
        setVoiceItems([]);
        await onRefreshFuel("Voice meal logged & daily targets updated.");
        return true;
      } catch (err) {
        onError(err instanceof Error ? err.message : "Could not save parsed meal.");
        return false;
      } finally {
        setVoiceSaving(false);
      }
    },
    [onError, onRefreshFuel, voiceItems, voiceSaving]
  );

  const runBarcodeLookup = useCallback(async () => {
    const cleaned = barcodeInput.trim();
    if (!cleaned || barcodeLoading) return;
    setBarcodeLoading(true);
    onError(null);
    try {
      const res = await vitalClient.lookupBarcode(cleaned);
      setBarcodeResult(res);
    } catch (err) {
      setBarcodeResult(null);
      onError(err instanceof Error ? err.message : "Barcode lookup failed.");
    } finally {
      setBarcodeLoading(false);
    }
  }, [barcodeInput, barcodeLoading, onError]);

  const runOcrParse = useCallback(async () => {
    if (!ocrText.trim() || ocrLoading) return;
    setOcrLoading(true);
    onError(null);
    try {
      const res = await vitalClient.parseLabelOcr(ocrText.trim());
      setOcrResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not parse nutrition label text.");
    } finally {
      setOcrLoading(false);
    }
  }, [ocrLoading, ocrText, onError]);

  const loadNextMeal = useCallback(
    async (slot?: MealSlot) => {
      setNextMealLoading(true);
      onError(null);
      try {
        if (slot) setNextMealSlot(slot);
        const res = await vitalClient.getNextMeal(slot);
        setNextMealData(res);
        if (
          !slot &&
          (res.slot === "breakfast" ||
            res.slot === "lunch" ||
            res.slot === "snack" ||
            res.slot === "dinner")
        ) {
          setNextMealSlot(res.slot);
        }
      } catch (err) {
        onError(err instanceof Error ? err.message : "Could not load meal suggestions.");
      } finally {
        setNextMealLoading(false);
      }
    },
    [onError]
  );

  const runCopyYesterday = useCallback(async () => {
    if (copyingYesterday) return;
    setCopyingYesterday(true);
    onError(null);
    try {
      const key = `copy-yesterday-${new Date().toISOString().slice(0, 10)}-${Date.now()}`;
      const res = await vitalClient.copyYesterdayMeals(null, key);
      const msg =
        res.copied_count > 0
          ? i18n.t("fuel.copyYesterdaySuccess", { count: res.copied_count })
          : i18n.t("fuel.copyYesterdayEmpty");
      await onRefreshFuel(msg);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not copy yesterday's meals.");
    } finally {
      setCopyingYesterday(false);
    }
  }, [copyingYesterday, onError, onRefreshFuel]);

  return {
    voiceText, setVoiceText, voiceLoading, voiceSaving, voiceResult, voiceItems,
    runVoiceParse, adjustVoiceItemGrams, removeVoiceItem, confirmAndLogVoiceMeal,
    barcodeInput, setBarcodeInput, barcodeLoading, barcodeResult, runBarcodeLookup,
    addBarcodeItemToBuilder: () => {
      if (barcodeResult) onAddBarcodeToBuilder(barcodeResult);
    },
    ocrText, setOcrText, ocrLoading, ocrResult, runOcrParse,
    nextMealSlot, nextMealLoading, nextMealData, loadNextMeal, onAddNextMealToBuilder,
    copyingYesterday, runCopyYesterday,
  };
}
