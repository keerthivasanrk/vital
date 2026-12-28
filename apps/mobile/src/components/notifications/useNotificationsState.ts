import { useCallback, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type HydrationReminderSchedule,
  type NotificationActionType,
  type NotificationItemV2,
  type NotificationPreferencesResponse,
  type NotificationPreferencesUpdateInput,
  type NotificationSchedulePreviewResponse,
  vitalClient,
} from "@/src/lib/api";
import { isExpoGoRuntime } from "@/src/lib/sensors/healthSyncBridge";
import {
  getNotificationPermissionStatus,
  requestNotificationPermissionInContext,
  resolveNotificationRoute,
  scheduleAdaptiveReminders,
  type VitalNotificationRoute,
} from "@/src/lib/sensors/notificationBridge";

function safeOptional<T>(call?: () => Promise<T>): Promise<T | null> {
  if (!call) return Promise.resolve(null);
  return call().catch(() => null);
}

export function useNotificationsState() {
  const toast = useOptionalToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [priming, setPriming] = useState(false);
  const [busyNotifId, setBusyNotifId] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [primeDismissed, setPrimeDismissed] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [items, setItems] = useState<NotificationItemV2[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreferencesResponse | null>(null);
  const [preview, setPreview] = useState<NotificationSchedulePreviewResponse | null>(null);
  const [hydrationWindow, setHydrationWindow] = useState<HydrationReminderSchedule | null>(null);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [notifRes, prefsRes, previewRes, hydRes, permRes] = await Promise.all([
        vitalClient.getNotifications(),
        vitalClient.getNotificationPreferences(),
        vitalClient.getNotificationSchedulePreview(),
        safeOptional(() => vitalClient.getNotificationHydrationWindow(false)),
        getNotificationPermissionStatus(),
      ]);
      setItems(notifRes);
      setPrefs(prefsRes);
      setPreview(previewRes);
      setHydrationWindow(hydRes);
      setPermissionGranted(permRes.granted);
      const syncRes = await scheduleAdaptiveReminders(previewRes);
      setSyncSummary(syncRes.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  async function handleEnablePrime(): Promise<void> {
    if (priming) return;
    setPriming(true);
    setErrorMsg(null);
    try {
      const res = await requestNotificationPermissionInContext();
      const updated = await vitalClient.updateNotificationPreferences({
        prime_prompt_shown: true,
        push_enabled: res.granted,
      });
      setPrefs(updated);
      setPermissionGranted(res.granted);
      setPrimeDismissed(true);
      toast?.showToast({ tone: res.granted ? "success" : "info", message: res.message });
      if (preview) {
        const syncRes = await scheduleAdaptiveReminders(preview);
        setSyncSummary(syncRes.summary);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update reminder permission.");
    } finally {
      setPriming(false);
    }
  }

  async function handleDismissPrime(): Promise<void> {
    setPrimeDismissed(true);
    try {
      const updated = await vitalClient.updateNotificationPreferences({ prime_prompt_shown: true });
      setPrefs(updated);
    } catch {
      setPrefs((prev) => (prev ? { ...prev, prime_prompt_shown: true } : prev));
    }
  }

  async function handleSavePrefs(patch: NotificationPreferencesUpdateInput): Promise<void> {
    if (savingPrefs) return;
    setSavingPrefs(true);
    setErrorMsg(null);
    try {
      const updated = await vitalClient.updateNotificationPreferences(patch);
      setPrefs(updated);
      setPrefsOpen(false);
      const nextPreview = await safeOptional(() => vitalClient.getNotificationSchedulePreview());
      if (nextPreview) {
        setPreview(nextPreview);
        const syncRes = await scheduleAdaptiveReminders(nextPreview);
        setSyncSummary(syncRes.summary);
      }
      toast?.showToast({ tone: "success", message: "Notification preferences saved." });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save notification preferences.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleMarkAllRead(): Promise<void> {
    setErrorMsg(null);
    try {
      await vitalClient.markAllNotificationsRead();
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      toast?.showToast({ tone: "success", message: "All notifications marked read." });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not mark notifications read.");
    }
  }

  async function handleQuickAction(notificationId: string, action: NotificationActionType): Promise<void> {
    if (busyNotifId) return;
    setBusyNotifId(notificationId);
    setErrorMsg(null);
    try {
      const res = await vitalClient.executeNotificationAction(notificationId, action);
      setItems((prev) => prev.map((n) => (n.id === notificationId ? res.notification : n)));
      const nextPreview = await safeOptional(() => vitalClient.getNotificationSchedulePreview());
      if (nextPreview) setPreview(nextPreview);
      const message =
        action === "add_water_250ml"
          ? "Logged 250 ml water."
          : action === "snooze_30m"
            ? "Snoozed for 30 minutes."
            : "Marked done.";
      toast?.showToast({ tone: "success", message });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not apply quick action.");
    } finally {
      setBusyNotifId(null);
    }
  }

  async function handleOpenNotification(item: NotificationItemV2): Promise<VitalNotificationRoute> {
    if (!item.is_read) {
      try {
        const updated = await vitalClient.markNotificationRead(item.id);
        setItems((prev) => prev.map((n) => (n.id === item.id ? updated : n)));
      } catch {
        setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      }
    }
    return resolveNotificationRoute(item.deep_link, item.category);
  }

  const showPrimeBanner =
    Boolean(prefs) && !primeDismissed && !permissionGranted && !prefs?.prime_prompt_shown;

  return {
    loading,
    refreshing,
    setRefreshing,
    savingPrefs,
    priming,
    busyNotifId,
    prefsOpen,
    setPrefsOpen,
    showPrimeBanner,
    expoGo: isExpoGoRuntime(),
    items,
    prefs,
    preview,
    hydrationWindow,
    syncSummary,
    errorMsg,
    loadAll,
    handleEnablePrime,
    handleDismissPrime,
    handleSavePrefs,
    handleMarkAllRead,
    handleQuickAction,
    handleOpenNotification,
  };
}
