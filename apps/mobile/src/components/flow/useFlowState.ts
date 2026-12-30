import { useCallback, useState } from "react";
import {
  DEFAULT_BEVERAGE_OPTIONS,
  DEFAULT_BOTTLE_PRESETS,
} from "@/src/components/flow/flowDefaults";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type HydrationBeverageOption,
  type HydrationBeverageType,
  type HydrationHistoryResponse,
  type HydrationPresetItem,
  type HydrationPresetUpsertInput,
  type HydrationReminderSchedule,
  type HydrationTodayV2,
  vitalClient,
} from "@/src/lib/api";
import { formatBeverageType } from "@/src/lib/copy";
import { formatHydrationMl } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { scheduleLocalHydrationReminders } from "@/src/lib/sensors/notificationBridge";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

export function useFlowState() {
  const toast = useOptionalToast();
  const [hydration, setHydration] = useState<HydrationTodayV2 | null>(null);
  const [history, setHistory] = useState<HydrationHistoryResponse | null>(null);
  const [reminders, setReminders] = useState<HydrationReminderSchedule | null>(null);
  const [hotClimate, setHotClimate] = useState(false);
  const [exerciseMinutes, setExerciseMinutes] = useState(0);
  const [selectedBeverage, setSelectedBeverage] = useState<HydrationBeverageType>("water");
  const [loggingBusy, setLoggingBusy] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [bottleSheetOpen, setBottleSheetOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<HydrationPresetItem | null>(null);
  const [remindersSheetOpen, setRemindersSheetOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFlow = useCallback(async () => {
    setErrorMsg(null);
    try {
      const historyPromise =
        vitalClient.getHydrationHistory?.(7)?.catch(() => null) ?? Promise.resolve(null);
      const [todayRes, historyRes] = await Promise.all([
        vitalClient.getHydrationToday(hotClimate, exerciseMinutes),
        historyPromise,
      ]);
      setHydration(todayRes);
      if (historyRes) setHistory(historyRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load hydration data.");
    }
  }, [exerciseMinutes, hotClimate]);

  async function quickLog(ml: number, beverageOverride?: HydrationBeverageType): Promise<void> {
    if (loggingBusy || ml < 25) return;
    const bev = beverageOverride ?? selectedBeverage;
    setLoggingBusy(true);
    setErrorMsg(null);
    try {
      triggerHaptic("light");
      await vitalClient.logHydration(ml, undefined, { beverage_type: bev });
      trackTelemetryEvent("water_logged", {
        surface: "flow",
        source: beverageOverride ? "preset" : "quick_log",
      });
      triggerHaptic("success");
      toast?.showToast({
        tone: "success",
        message: `Logged ${formatHydrationMl(ml)} ${formatBeverageType(bev)}`,
      });
      await loadFlow();
    } catch (err) {
      triggerHaptic("warning");
      setErrorMsg(err instanceof Error ? err.message : "Could not save hydration entry.");
    } finally {
      setLoggingBusy(false);
    }
  }

  async function logPreset(preset: HydrationPresetItem): Promise<void> {
    const rawBev = preset.beverage_type as HydrationBeverageType;
    const resolvedBev = rawBev in DEFAULT_BEVERAGE_OPTIONS ? rawBev : selectedBeverage;
    await quickLog(preset.volume_ml, resolvedBev);
  }

  async function undoEntry(entryId: string): Promise<void> {
    if (deletingEntryId) return;
    setDeletingEntryId(entryId);
    setErrorMsg(null);
    try {
      triggerHaptic("selection");
      const updated = await vitalClient.deleteHydrationLog(entryId);
      setHydration(updated);
      toast?.showToast({ tone: "info", message: "Hydration entry removed." });
      const historyRes = await (
        vitalClient.getHydrationHistory?.(7)?.catch(() => null) ?? Promise.resolve(null)
      );
      if (historyRes) setHistory(historyRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove hydration entry.");
    } finally {
      setDeletingEntryId(null);
    }
  }

  async function saveBottle(payload: HydrationPresetUpsertInput): Promise<void> {
    if (savingPreset) return;
    setSavingPreset(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.saveHydrationPreset(payload);
      setHydration((prev) => (prev ? { ...prev, presets: res.presets } : prev));
      setBottleSheetOpen(false);
      setEditingPreset(null);
      toast?.showToast({ tone: "success", message: `Saved bottle "${res.preset.label}"` });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save bottle preset.");
    } finally {
      setSavingPreset(false);
    }
  }

  async function deleteBottle(presetId: string): Promise<void> {
    if (savingPreset) return;
    setSavingPreset(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.deleteHydrationPreset(presetId);
      setHydration((prev) => (prev ? { ...prev, presets: res.presets } : prev));
      setBottleSheetOpen(false);
      setEditingPreset(null);
      toast?.showToast({ tone: "info", message: "Removed custom bottle." });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove bottle preset.");
    } finally {
      setSavingPreset(false);
    }
  }

  async function openReminders(): Promise<void> {
    setRemindersSheetOpen(true);
    setLoadingReminders(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.getHydrationReminders(hotClimate);
      setReminders(res);
      await scheduleLocalHydrationReminders(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load reminder schedule.");
    } finally {
      setLoadingReminders(false);
    }
  }

  const beverageCatalog: Readonly<Record<string, HydrationBeverageOption>> =
    hydration?.beverage_catalog ?? DEFAULT_BEVERAGE_OPTIONS;
  const presets: readonly HydrationPresetItem[] =
    hydration?.presets && hydration.presets.length > 0
      ? hydration.presets
      : DEFAULT_BOTTLE_PRESETS;

  return {
    hydration,
    history,
    reminders,
    beverageCatalog,
    presets,
    hotClimate,
    setHotClimate,
    exerciseMinutes,
    setExerciseMinutes,
    selectedBeverage,
    setSelectedBeverage,
    loggingBusy,
    deletingEntryId,
    savingPreset,
    loadingReminders,
    bottleSheetOpen,
    setBottleSheetOpen,
    editingPreset,
    setEditingPreset,
    remindersSheetOpen,
    setRemindersSheetOpen,
    errorMsg,
    loadFlow,
    quickLog,
    logPreset,
    undoEntry,
    saveBottle,
    deleteBottle,
    openReminders,
  };
}
