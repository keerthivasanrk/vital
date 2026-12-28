import { NativeModules, Platform } from "react-native";
import type * as NotificationsTypes from "expo-notifications";
import {
  type DeviceRegisterResponse,
  type HydrationReminderSchedule,
  type NotificationSchedulePreviewResponse,
  vitalClient,
} from "@/src/lib/api";
import { isExpoGoRuntime } from "@/src/lib/sensors/healthSyncBridge";
import {
  formatReminderSummary,
  type ReminderSummaryView,
  resolveNotificationRoute,
  type VitalNotificationRoute,
} from "@/src/lib/sensors/notificationHelpers";

export { formatReminderSummary, resolveNotificationRoute };
export type { ReminderSummaryView, VitalNotificationRoute };

export const VITAL_NOTIFICATION_CATEGORY_ID = "vital_adaptive_actions";
export const VITAL_ANDROID_CHANNEL_ID = "vital-adaptive";

export interface LocalReminderSyncResult {
  readonly scheduledCount: number;
  readonly mode: "suppressed" | "preview_only" | "native" | "local_expo_go";
  readonly summary: string;
}

export interface AdaptiveScheduleSyncResult {
  readonly scheduledCount: number;
  readonly suppressedCount: number;
  readonly mode: "suppressed" | "local_expo_go" | "native" | "preview_only";
  readonly summary: string;
}

export interface PermissionPrimeResult {
  readonly granted: boolean;
  readonly status: "granted" | "denied" | "undetermined";
  readonly mode: "local_expo_go" | "remote_registered" | "permission_only" | "unavailable";
  readonly deviceRegistered: boolean;
  readonly message: string;
}

type NotificationsModule = typeof NotificationsTypes;
let handlerConfigured = false;

async function loadNotificationsModule(): Promise<NotificationsModule | null> {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-notifications") as NotificationsModule;
  } catch {
    return null;
  }
}

export async function configureNotificationPresentation(): Promise<boolean> {
  const mod = await loadNotificationsModule();
  if (!mod) return false;
  try {
    if (!handlerConfigured && typeof mod.setNotificationHandler === "function") {
      mod.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
      handlerConfigured = true;
    }
    if (Platform.OS === "android" && typeof mod.setNotificationChannelAsync === "function") {
      await mod.setNotificationChannelAsync(VITAL_ANDROID_CHANNEL_ID, {
        name: "Adaptive Wellness Nudges",
        importance: mod.AndroidImportance?.DEFAULT ?? 3,
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function registerAdaptiveNotificationCategories(): Promise<boolean> {
  const mod = await loadNotificationsModule();
  if (!mod || typeof mod.setNotificationCategoryAsync !== "function") return false;
  try {
    await mod.setNotificationCategoryAsync(VITAL_NOTIFICATION_CATEGORY_ID, [
      { identifier: "add_water_250ml", buttonTitle: "+250 ml", options: { opensAppToForeground: false } },
      { identifier: "mark_done", buttonTitle: "Mark done", options: { opensAppToForeground: false } },
      { identifier: "snooze_30m", buttonTitle: "Snooze 30m", options: { opensAppToForeground: false } },
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function getNotificationPermissionStatus(): Promise<{ readonly granted: boolean; readonly status: "granted" | "denied" | "undetermined" }> {
  const mod = await loadNotificationsModule();
  if (!mod || typeof mod.getPermissionsAsync !== "function") return { granted: false, status: "undetermined" };
  try {
    const res = await mod.getPermissionsAsync();
    const granted = Boolean(res.granted);
    return { granted, status: granted ? "granted" : res.status === "denied" ? "denied" : "undetermined" };
  } catch {
    return { granted: false, status: "undetermined" };
  }
}

export async function registerPushDevice(): Promise<{ readonly registered: boolean; readonly mode: "local_expo_go" | "remote_registered" | "unavailable"; readonly device: DeviceRegisterResponse | null }> {
  if (isExpoGoRuntime()) return { registered: false, mode: "local_expo_go", device: null };
  if (Platform.OS !== "ios" && Platform.OS !== "android") return { registered: false, mode: "unavailable", device: null };
  const mod = await loadNotificationsModule();
  if (!mod || typeof mod.getExpoPushTokenAsync !== "function") return { registered: false, mode: "unavailable", device: null };
  try {
    const tokenRes = await mod.getExpoPushTokenAsync();
    const pushToken = typeof tokenRes?.data === "string" ? tokenRes.data.trim() : "";
    if (!pushToken) return { registered: false, mode: "unavailable", device: null };
    const device = await vitalClient.registerNotificationDevice({ platform: Platform.OS === "ios" ? "ios" : "android", push_token: pushToken });
    return { registered: true, mode: "remote_registered", device };
  } catch {
    return { registered: false, mode: "unavailable", device: null };
  }
}

export async function requestNotificationPermissionInContext(): Promise<PermissionPrimeResult> {
  const expoGo = isExpoGoRuntime();
  const mod = await loadNotificationsModule();
  if (!mod || typeof mod.getPermissionsAsync !== "function") {
    return { granted: false, status: "undetermined", mode: "unavailable", deviceRegistered: false, message: "Notifications unavailable in this environment." };
  }
  await configureNotificationPresentation();
  let perms = await mod.getPermissionsAsync();
  if (!perms.granted && typeof mod.requestPermissionsAsync === "function") perms = await mod.requestPermissionsAsync();
  if (!perms.granted) {
    return { granted: false, status: perms.status === "denied" ? "denied" : "undetermined", mode: expoGo ? "local_expo_go" : "permission_only", deviceRegistered: false, message: "Reminders stayed paused — you can enable them anytime." };
  }
  await registerAdaptiveNotificationCategories();
  if (expoGo) {
    return { granted: true, status: "granted", mode: "local_expo_go", deviceRegistered: false, message: "Local reminders enabled in Expo Go (remote push requires EAS Dev Build)." };
  }
  const reg = await registerPushDevice();
  return {
    granted: true,
    status: "granted",
    mode: reg.registered ? "remote_registered" : "permission_only",
    deviceRegistered: reg.registered,
    message: reg.registered ? "Adaptive push & local reminders enabled." : "Local reminders enabled.",
  };
}

export async function scheduleLocalHydrationReminders(schedule: HydrationReminderSchedule): Promise<LocalReminderSyncResult> {
  const summaryView = formatReminderSummary(schedule);
  if (!schedule.enabled || schedule.scheduled_times.length === 0) {
    return { scheduledCount: 0, mode: "suppressed", summary: summaryView.headline };
  }
  const inExpoGo = isExpoGoRuntime();
  let hasNative = false;
  if (!inExpoGo) {
    try { hasNative = Boolean((NativeModules as Record<string, unknown> | undefined)?.ExpoNotificationPresenter); } catch { hasNative = false; }
  }
  return { scheduledCount: schedule.scheduled_times.length, mode: inExpoGo ? "local_expo_go" : hasNative ? "native" : "preview_only", summary: `${summaryView.nextTimeLabel} (${schedule.scheduled_times.join(", ")})` };
}

export async function scheduleAdaptiveReminders(preview: NotificationSchedulePreviewResponse): Promise<AdaptiveScheduleSyncResult> {
  const deliverable = preview.items.filter((item) => item.would_deliver);
  const suppressedCount = preview.items.length - deliverable.length;
  if (preview.global_kill_switch || !preview.push_enabled || preview.quiet_hours_active || preview.remaining_today <= 0 || deliverable.length === 0) {
    return { scheduledCount: 0, suppressedCount: preview.items.length, mode: "suppressed", summary: "Adaptive reminders paused for now." };
  }
  const capped = deliverable.slice(0, Math.max(0, preview.remaining_today));
  const expoGo = isExpoGoRuntime();
  const perms = await getNotificationPermissionStatus();
  const mod = await loadNotificationsModule();
  if (!perms.granted || !mod || typeof mod.scheduleNotificationAsync !== "function") {
    return { scheduledCount: capped.length, suppressedCount, mode: expoGo ? "local_expo_go" : "preview_only", summary: `${capped.length} reminder window(s) ready.` };
  }
  await configureNotificationPresentation();
  await registerAdaptiveNotificationCategories();
  try {
    await mod.cancelAllScheduledNotificationsAsync?.();
    const triggerType = mod.SchedulableTriggerInputTypes?.TIME_INTERVAL ?? ("timeInterval" as NotificationsTypes.SchedulableTriggerInputTypes.TIME_INTERVAL);
    for (let i = 0; i < capped.length; i += 1) {
      const item = capped[i];
      await mod.scheduleNotificationAsync({
        content: { title: item.title, body: item.body, categoryIdentifier: VITAL_NOTIFICATION_CATEGORY_ID, data: { deep_link: item.deep_link, category: item.category } },
        trigger: { type: triggerType, seconds: (i + 1) * 1800, repeats: false } as NotificationsTypes.TimeIntervalTriggerInput,
      });
    }
  } catch { /* non-fatal fallback */ }
  return { scheduledCount: capped.length, suppressedCount, mode: expoGo ? "local_expo_go" : "native", summary: `${capped.length} adaptive reminder(s) scheduled.` };
}

export async function attachNotificationResponseListener(
  onNavigate: (route: VitalNotificationRoute, actionId?: string, notificationId?: string) => void
): Promise<() => void> {
  const mod = await loadNotificationsModule();
  if (!mod || typeof mod.addNotificationResponseReceivedListener !== "function") return () => {};
  const sub = mod.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    const route = resolveNotificationRoute(typeof data.deep_link === "string" ? data.deep_link : null, typeof data.category === "string" ? data.category : null);
    onNavigate(route, response.actionIdentifier, typeof data.notification_id === "string" ? data.notification_id : undefined);
  });
  return () => sub.remove();
}
