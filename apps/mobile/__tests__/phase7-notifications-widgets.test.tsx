import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import AccountCentreScreen from "@/app/account-centre";
import NotificationsScreen from "@/app/notifications";
import WidgetsPreviewScreen from "@/app/widgets-preview";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  requestNotificationPermissionInContext,
  resolveNotificationRoute,
  scheduleAdaptiveReminders,
} from "@/src/lib/sensors/notificationBridge";
import { syncWidgetSnapshotCache } from "@/src/lib/sensors/widgetBridge";
import {
  SAMPLE_ACCOUNT_CENTRE_DATA,
  SAMPLE_HYDRATION_WINDOW,
  SAMPLE_NOTIFICATION_PREFS,
  SAMPLE_NOTIFICATIONS_V2,
  SAMPLE_SCHEDULE_PREVIEW,
  SAMPLE_WIDGET_SNAPSHOT,
  SAMPLE_WIDGET_SNAPSHOT_NO_NUMBERS,
} from "./fixtures/phase7NotificationsFixtures";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => { cb(); }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({
    userId: "u-1", token: "tok-1", displayName: "Aarav Patel",
    me: { id: "u-1", display_name: "Aarav Patel", username: "aarav", is_demo: false },
    signOut: jest.fn().mockResolvedValue(undefined),
  }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>{ui}</ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Phase 7 Stage C2-B Adaptive Notifications, Widgets Studio & Account Wiring", () => {
  const constantsMutable = Constants as unknown as { executionEnvironment?: ExecutionEnvironment };
  const origEnv = constantsMutable.executionEnvironment;

  beforeEach(() => {
    jest.clearAllMocks();
    constantsMutable.executionEnvironment = ExecutionEnvironment.StoreClient;
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    constantsMutable.executionEnvironment = origEnv;
    jest.restoreAllMocks();
  });

  it("primes permissions in Expo Go without remote push APIs, renders schedule suppression, and triggers quick actions + deep-links", async () => {
    jest.spyOn(vitalClient, "getNotifications").mockResolvedValue([...SAMPLE_NOTIFICATIONS_V2]);
    jest.spyOn(vitalClient, "getNotificationPreferences").mockResolvedValue(SAMPLE_NOTIFICATION_PREFS);
    jest.spyOn(vitalClient, "getNotificationSchedulePreview").mockResolvedValue(SAMPLE_SCHEDULE_PREVIEW);
    jest.spyOn(vitalClient, "getNotificationHydrationWindow").mockResolvedValue(SAMPLE_HYDRATION_WINDOW);
    const updatePrefsSpy = jest.spyOn(vitalClient, "updateNotificationPreferences").mockResolvedValue({ ...SAMPLE_NOTIFICATION_PREFS, prime_prompt_shown: true });
    const actionSpy = jest.spyOn(vitalClient, "executeNotificationAction").mockImplementation(async (id, action) => ({
      action,
      applied: true,
      notification: { ...SAMPLE_NOTIFICATIONS_V2[0], id, is_read: true, dismissed_at: "2026-12-28T10:05:00Z" },
    }));
    const markAllSpy = jest.spyOn(vitalClient, "markAllNotificationsRead").mockResolvedValue({ updated_count: 2 });
    const readOneSpy = jest.spyOn(vitalClient, "markNotificationRead").mockResolvedValue({ ...SAMPLE_NOTIFICATIONS_V2[1], is_read: true });
    const regDeviceSpy = jest.spyOn(vitalClient, "registerNotificationDevice").mockResolvedValue({
      device_id: "d-1", platform: "android", push_token_registered: true, health_provider: null, integrity_verified: false, last_seen_at: "2026-12-28T10:00:00Z",
    });

    const view = await renderWithProviders(<NotificationsScreen />);
    await waitFor(() => expect(view.getByTestId("permission-prime-banner")).toBeTruthy());
    expect(view.getByText("Hydration logged recently")).toBeTruthy();
    expect(view.getByText("Quiet hours active")).toBeTruthy();
    expect(view.getByText("16:00")).toBeTruthy();

    await fireEvent.press(view.getByTestId("prime-enable-btn"));
    await waitFor(() => expect(updatePrefsSpy).toHaveBeenCalledWith({ prime_prompt_shown: true, push_enabled: true }));
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(regDeviceSpy).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId("notif-action-n-hyd-1-add_water_250ml"));
    await waitFor(() => expect(actionSpy).toHaveBeenCalledWith("n-hyd-1", "add_water_250ml"));

    await fireEvent.press(view.getByTestId("notif-card-n-wrk-2"));
    await waitFor(() => expect(readOneSpy).toHaveBeenCalledWith("n-wrk-2"));
    expect(mockPush).toHaveBeenCalledWith("/train");

    await fireEvent.press(view.getByTestId("notifications-mark-all-btn"));
    await waitFor(() => expect(markAllSpy).toHaveBeenCalledTimes(1));
  });

  it("dismisses PermissionPrimeBanner via Not now and triggers Mark done + Snooze 30m actions", async () => {
    jest.spyOn(vitalClient, "getNotifications").mockResolvedValue([...SAMPLE_NOTIFICATIONS_V2]);
    jest.spyOn(vitalClient, "getNotificationPreferences").mockResolvedValue(SAMPLE_NOTIFICATION_PREFS);
    jest.spyOn(vitalClient, "getNotificationSchedulePreview").mockResolvedValue(SAMPLE_SCHEDULE_PREVIEW);
    jest.spyOn(vitalClient, "getNotificationHydrationWindow").mockResolvedValue(SAMPLE_HYDRATION_WINDOW);
    const dismissSpy = jest.spyOn(vitalClient, "updateNotificationPreferences").mockResolvedValue({ ...SAMPLE_NOTIFICATION_PREFS, prime_prompt_shown: true });
    const actionSpy = jest.spyOn(vitalClient, "executeNotificationAction").mockImplementation(async (id, action) => ({
      action, applied: true, notification: { ...SAMPLE_NOTIFICATIONS_V2[0], id, is_read: true, dismissed_at: "2026-12-28T10:05:00Z" },
    }));

    const view = await renderWithProviders(<NotificationsScreen />);
    await waitFor(() => expect(view.getByTestId("prime-dismiss-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("prime-dismiss-btn"));
    await waitFor(() => expect(dismissSpy).toHaveBeenCalledWith({ prime_prompt_shown: true }));
    expect(view.queryByTestId("permission-prime-banner")).toBeNull();

    await fireEvent.press(view.getByTestId("notif-action-n-hyd-1-snooze_30m"));
    await waitFor(() => expect(actionSpy).toHaveBeenCalledWith("n-hyd-1", "snooze_30m"));
    await fireEvent.press(view.getByTestId("notif-action-n-wrk-2-mark_done"));
    await waitFor(() => expect(actionSpy).toHaveBeenCalledWith("n-wrk-2", "mark_done"));
  });

  it("saves category toggles, tone, daily cap stepper, quiet hours, and smart suppression in NotificationPrefsModal", async () => {
    jest.spyOn(vitalClient, "getNotifications").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getNotificationPreferences").mockResolvedValue({ ...SAMPLE_NOTIFICATION_PREFS, prime_prompt_shown: true });
    jest.spyOn(vitalClient, "getNotificationSchedulePreview").mockResolvedValue(SAMPLE_SCHEDULE_PREVIEW);
    jest.spyOn(vitalClient, "getNotificationHydrationWindow").mockResolvedValue(SAMPLE_HYDRATION_WINDOW);
    const saveSpy = jest.spyOn(vitalClient, "updateNotificationPreferences").mockResolvedValue({
      ...SAMPLE_NOTIFICATION_PREFS, preferred_tone: "direct", daily_cap: 5, weekly_weighin_reminders: true, smart_suppression_enabled: false, quiet_hours_start: "23:00",
    });

    const view = await renderWithProviders(<NotificationsScreen />);
    await waitFor(() => expect(view.getByTestId("notifications-settings-btn")).toBeTruthy());
    expect(view.queryByTestId("permission-prime-banner")).toBeNull();

    await fireEvent.press(view.getByTestId("notifications-settings-btn"));
    await waitFor(() => expect(view.getByTestId("notification-prefs-modal")).toBeTruthy());
    await fireEvent.press(view.getByText("Direct"));
    await fireEvent.press(view.getByLabelText("Increase Daily Cap"));
    await fireEvent.changeText(view.getByTestId("pref-quiet-start-input"), "23:00");
    await fireEvent(view.getByTestId("pref-smart-suppression-toggle"), "valueChange", false);
    await fireEvent(view.getByTestId("pref-toggle-weekly_weighin_reminders"), "valueChange", true);
    await fireEvent.press(view.getByTestId("pref-save-btn"));

    await waitFor(() =>
      expect(saveSpy).toHaveBeenCalledWith(expect.objectContaining({
        preferred_tone: "direct", daily_cap: 5, quiet_hours_start: "23:00", smart_suppression_enabled: false, weekly_weighin_reminders: true,
      }))
    );
  });

  it("guards StoreClient push tokens in notificationBridge, registers device in standalone builds, and resolves deep-links", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "granted", granted: true });
    const expoRes = await requestNotificationPermissionInContext();
    expect(expoRes.mode).toBe("local_expo_go");
    expect(expoRes.deviceRegistered).toBe(false);
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();

    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "granted", granted: true });
    const schedExpo = await scheduleAdaptiveReminders(SAMPLE_SCHEDULE_PREVIEW);
    expect(schedExpo.mode).toBe("local_expo_go");
    expect(schedExpo.scheduledCount).toBe(1);
    expect(schedExpo.suppressedCount).toBe(2);

    constantsMutable.executionEnvironment = ExecutionEnvironment.Standalone;
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "granted", granted: true });
    const regSpy = jest.spyOn(vitalClient, "registerNotificationDevice").mockResolvedValue({
      device_id: "d-2", platform: "ios", push_token_registered: true, health_provider: null, integrity_verified: false, last_seen_at: "2026-12-28T10:00:00Z",
    });
    const standaloneRes = await requestNotificationPermissionInContext();
    expect(standaloneRes.mode).toBe("remote_registered");
    expect(standaloneRes.deviceRegistered).toBe(true);
    expect(regSpy).toHaveBeenCalledWith(expect.objectContaining({ push_token: "ExponentPushToken[mock]" }));

    expect(resolveNotificationRoute("/(tabs)/today?focus=hydration", "hydration")).toBe("/flow");
    expect(resolveNotificationRoute("/(tabs)/pulse?tab=battles", "battles")).toBe("/battles");
    expect(resolveNotificationRoute(null, "coach_messages")).toBe("/vita");
  });

  it("renders WidgetsPreviewScreen, masks figures in No-Numbers Mode, and wires Account Centre rows", async () => {
    const snapSpy = jest.spyOn(vitalClient, "getWidgetSnapshot").mockResolvedValue(SAMPLE_WIDGET_SNAPSHOT);
    const hydSpy = jest.spyOn(vitalClient, "logHydration").mockResolvedValue({});

    const widgetsView = await renderWithProviders(<WidgetsPreviewScreen />);
    await waitFor(() => expect(widgetsView.getByTestId("widget-live-activity-card")).toBeTruthy());
    expect(widgetsView.getByTestId("widgets-dev-build-badge")).toBeTruthy();
    expect(widgetsView.getByText("EAS Dev Build Required for OS Extensions")).toBeTruthy();
    expect(widgetsView.getByText("75% Momentum")).toBeTruthy();
    expect(widgetsView.getByText("1,500 ml / 2,500 ml")).toBeTruthy();

    await fireEvent.press(widgetsView.getByTestId("live-activity-water-pill"));
    await waitFor(() => expect(hydSpy).toHaveBeenCalledWith(250, "Live Activity Quick Pill"));
    await fireEvent.press(widgetsView.getByTestId("live-activity-workout-pill"));
    expect(mockPush).toHaveBeenCalledWith("/train");
    await widgetsView.unmount();

    snapSpy.mockResolvedValueOnce(SAMPLE_WIDGET_SNAPSHOT_NO_NUMBERS);
    const cachedMasked = await syncWidgetSnapshotCache(SAMPLE_WIDGET_SNAPSHOT_NO_NUMBERS);
    expect(cachedMasked.mediumWidget.momentumPct).toBeNull();
    expect(cachedMasked.mediumWidget.hydrationLabel).toContain("Numbers hidden");

    const maskedView = await renderWithProviders(<WidgetsPreviewScreen />);
    await waitFor(() => expect(maskedView.getByTestId("widgets-no-numbers-banner")).toBeTruthy());
    expect(maskedView.queryByText(/1,500 ml/)).toBeNull();
    expect(maskedView.getByText("Calm progress · Numbers masked")).toBeTruthy();
    await maskedView.unmount();

    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue(SAMPLE_ACCOUNT_CENTRE_DATA);
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue({ plan_code: "free", price_inr: 0, status: "active" });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getNotificationPreferences").mockResolvedValue(SAMPLE_NOTIFICATION_PREFS);

    const acView = await renderWithProviders(<AccountCentreScreen />);
    await waitFor(() => expect(acView.getByTestId("account-notifications-row")).toBeTruthy());
    await fireEvent.press(acView.getByTestId("account-notifications-row"));
    await fireEvent.press(acView.getByTestId("account-widgets-row"));
    expect(mockPush).toHaveBeenCalledWith("/notifications");
    expect(mockPush).toHaveBeenCalledWith("/widgets-preview");
  });
});
