import type { HydrationReminderSchedule } from "@/src/lib/api/fitnessNutritionPhase4Types";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  DeviceRegisterInput,
  DeviceRegisterResponse,
  NotificationActionResponse,
  NotificationActionType,
  NotificationItemV2,
  NotificationPreferencesResponse,
  NotificationPreferencesUpdateInput,
  NotificationSchedulePreviewResponse,
} from "@/src/lib/api/notificationsPhase7Types";

export function createNotificationsPhase7Methods(transport: VitalHttpTransport) {
  return {
    getNotificationsV2() {
      return transport.request<NotificationItemV2[]>("/notifications");
    },

    markNotificationRead(notificationId: string) {
      return transport.request<NotificationItemV2>(
        `/notifications/${encodeURIComponent(notificationId)}/read`,
        { method: "POST" }
      );
    },

    markAllNotificationsRead() {
      return transport.request<{ updated_count: number }>("/notifications/read-all", {
        method: "POST",
      });
    },

    executeNotificationAction(notificationId: string, action: NotificationActionType) {
      return transport.request<NotificationActionResponse>(
        `/notifications/${encodeURIComponent(notificationId)}/action`,
        {
          method: "POST",
          body: JSON.stringify({ action }),
        }
      );
    },

    getNotificationPreferences() {
      return transport.request<NotificationPreferencesResponse>("/notifications/preferences");
    },

    updateNotificationPreferences(payload: NotificationPreferencesUpdateInput) {
      return transport.request<NotificationPreferencesResponse>("/notifications/preferences", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getNotificationSchedulePreview() {
      return transport.request<NotificationSchedulePreviewResponse>(
        "/notifications/schedule-preview"
      );
    },

    getNotificationHydrationWindow(hotClimate = false) {
      return transport.request<HydrationReminderSchedule>(
        `/notifications/hydration-window?hot_climate=${hotClimate ? "true" : "false"}`
      );
    },

    registerNotificationDevice(payload: DeviceRegisterInput) {
      return transport.request<DeviceRegisterResponse>("/notifications/register-device", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  };
}
