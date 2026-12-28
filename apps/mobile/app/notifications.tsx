import React, { useCallback, useEffect } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, CheckCheck, SlidersHorizontal } from "lucide-react-native";
import { NotificationPrefsModal } from "@/src/components/notifications/NotificationPrefsModal";
import { NotificationScheduleCard } from "@/src/components/notifications/NotificationScheduleCard";
import { PermissionPrimeBanner } from "@/src/components/notifications/PermissionPrimeBanner";
import { useNotificationsState } from "@/src/components/notifications/useNotificationsState";
import { Badge } from "@/src/components/ui/Badge";
import { IconButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type NotificationActionButton, type NotificationActionType, type NotificationItemV2, vitalClient } from "@/src/lib/api";
import { formatNotificationCategory, formatNotificationTone } from "@/src/lib/copy";
import { attachNotificationResponseListener } from "@/src/lib/sensors/notificationBridge";
import { SPACING, TYPE } from "@/src/theme/tokens";

function resolveCardActions(item: NotificationItemV2): readonly NotificationActionButton[] {
  if (item.dismissed_at) return [];
  if (item.action_buttons && item.action_buttons.length > 0) {
    return item.action_buttons.filter((b) => b.action !== "dismiss");
  }
  const base: NotificationActionButton[] = [];
  if (item.category === "hydration") {
    base.push({ id: "add_water_250ml", label: "+250 ml", action: "add_water_250ml" });
  }
  base.push({ id: "mark_done", label: "Mark done", action: "mark_done" });
  base.push({ id: "snooze_30m", label: "Snooze 30m", action: "snooze_30m" });
  return base;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const state = useNotificationsState();
  const { loadAll } = state;

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    void attachNotificationResponseListener((route, actionId, notifId) => {
      if (notifId && (actionId === "add_water_250ml" || actionId === "mark_done" || actionId === "snooze_30m")) {
        void vitalClient.executeNotificationAction(notifId, actionId).then(() => loadAll());
        return;
      }
      router.push(route);
    }).then((unsub) => {
      if (active) cleanup = unsub;
      else unsub();
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [loadAll, router]);

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="notifications-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Notifications</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Adaptive rhythm, quiet hours &amp; quick actions
          </Text>
        </View>
        <VitalButton
          testID="notifications-mark-all-btn"
          label="Mark all read"
          variant="secondary"
          compact
          icon={<CheckCheck size={15} color={palette.accentLimeText} />}
          onPress={() => void state.handleMarkAllRead()}
        />
        <IconButton
          testID="notifications-settings-btn"
          variant="secondary"
          accessibilityLabel="Notification preferences"
          icon={<SlidersHorizontal size={18} color={palette.textPrimary} />}
          onPress={() => state.setPrefsOpen(true)}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={() => {
              state.setRefreshing(true);
              void loadAll();
            }}
            tintColor={palette.accentLimeText}
          />
        }
      >
        {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={() => void loadAll()} /> : null}

        <PermissionPrimeBanner
          visible={state.showPrimeBanner}
          loading={state.priming}
          expoGo={state.expoGo}
          onEnable={() => void state.handleEnablePrime()}
          onDismiss={() => void state.handleDismissPrime()}
        />

        <NotificationScheduleCard
          preview={state.preview}
          hydrationWindow={state.hydrationWindow}
          syncSummary={state.syncSummary}
        />

        {state.loading && state.items.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : state.items.length === 0 ? (
          <EmptyState
            testID="notifications-empty-state"
            title="All caught up"
            description="Gentle nudges and milestone updates appear here."
          />
        ) : (
          <View style={styles.list}>
            {state.items.map((item) => {
              const actions = resolveCardActions(item);
              const busy = state.busyNotifId === item.id;
              return (
                <VitalSurface key={item.id} elevated={!item.is_read} style={styles.card}>
                  <Pressable
                    testID={`notif-card-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}. ${item.body}`}
                    onPress={async () => {
                      const route = await state.handleOpenNotification(item);
                      router.push(route);
                    }}
                    style={styles.cardPress}
                  >
                    <View style={styles.badgeRow}>
                      <Badge tone="cyan" label={formatNotificationCategory(item.category)} />
                      {item.tone ? <Badge tone="neutral" label={formatNotificationTone(item.tone)} /> : null}
                      {!item.is_read ? <Badge tone="lime" label="Unread" /> : null}
                    </View>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{item.title}</Text>
                    <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{item.body}</Text>
                  </Pressable>

                  {actions.length > 0 ? (
                    <View style={styles.actionRow}>
                      {actions.map((btn) => (
                        <VitalButton
                          key={btn.id}
                          testID={`notif-action-${item.id}-${btn.action}`}
                          label={btn.label}
                          variant={btn.action === "add_water_250ml" ? "primary" : "secondary"}
                          compact
                          loading={busy}
                          onPress={() =>
                            void state.handleQuickAction(item.id, btn.action as NotificationActionType)
                          }
                        />
                      ))}
                    </View>
                  ) : null}
                </VitalSurface>
              );
            })}
          </View>
        )}
      </ScrollView>

      <NotificationPrefsModal
        visible={state.prefsOpen}
        prefs={state.prefs}
        saving={state.savingPrefs}
        onClose={() => state.setPrefsOpen(false)}
        onSave={(payload) => void state.handleSavePrefs(payload)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  headerText: { flex: 1, minWidth: 140, gap: 2 },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.md, paddingBottom: 40 },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
  list: { gap: SPACING.md },
  card: { gap: SPACING.sm },
  cardPress: { gap: 6, minHeight: 44 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2, marginTop: 2 },
});
