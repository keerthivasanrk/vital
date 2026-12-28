import * as SecureStore from "expo-secure-store";
import { NativeModules, Platform } from "react-native";
import type { WidgetSnapshotResponse } from "@/src/lib/api";
import { formatWorkoutStatus } from "@/src/lib/copy";
import { formatHydrationMl, formatNumber } from "@/src/lib/format";
import { isExpoGoRuntime } from "@/src/lib/sensors/healthSyncBridge";

const WIDGET_CACHE_KEY = "vital_widget_snapshot_v1";
export type LiveActivityState = "idle" | "active_workout" | "recovery_day";

export interface WidgetExtensionStatus {
  readonly platform: string;
  readonly expoGo: boolean;
  readonly requiresDevBuild: boolean;
  readonly nativeBridgeReady: boolean;
  readonly badgeLabel: string;
  readonly disclosure: string;
}

export interface SanitizedWidgetPayload {
  readonly localDate: string;
  readonly noNumbersMode: boolean;
  readonly isPlannedRecoveryDay: boolean;
  readonly widgetsEnabledFlag: boolean;
  readonly extensionStatus: WidgetExtensionStatus;
  readonly smallWidget: { readonly title: string; readonly momentumLabel: string; readonly rhythmLabel: string; readonly statusSummary: string };
  readonly mediumWidget: { readonly title: string; readonly momentumPct: number | null; readonly rhythmDays: number | null; readonly recoveryPassesRemaining: number | null; readonly hydrationLabel: string; readonly activeWorkoutLabel: string };
  readonly liveActivity: { readonly state: LiveActivityState; readonly headline: string; readonly subheadline: string; readonly quickActionLabel: string; readonly statusLabel: string };
  readonly cachedAt: string;
}

let memoryCachedPayload: SanitizedWidgetPayload | null = null;

function hasNativeWidgetModule(): boolean {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  try {
    const mods = NativeModules as Record<string, unknown> | undefined;
    return Boolean(mods?.VitalWidgetBridge || mods?.VitalLiveActivityModule);
  } catch {
    return false;
  }
}

export function getWidgetExtensionStatus(): WidgetExtensionStatus {
  const expoGo = isExpoGoRuntime();
  const nativeBridgeReady = expoGo ? false : hasNativeWidgetModule();
  const requiresDevBuild = expoGo || !nativeBridgeReady;
  return {
    platform: Platform.OS,
    expoGo,
    requiresDevBuild,
    nativeBridgeReady,
    badgeLabel: nativeBridgeReady ? "Native Widget Bridge Ready" : "EAS Dev Build Required for OS Extensions",
    disclosure: expoGo
      ? "Interactive preview active in Expo Go. Native iOS WidgetKit, Live Activities, and Android AppWidgets require an EAS Dev Build."
      : nativeBridgeReady
        ? "OS WidgetKit / Live Activity bridge connected."
        : "OS Widget extension target requires an EAS Dev Build with native widget entitlements.",
  };
}

export function buildSanitizedWidgetPayload(snapshot: WidgetSnapshotResponse): SanitizedWidgetPayload {
  const maskNumbers = Boolean(snapshot.no_numbers_mode);
  const extensionStatus = getWidgetExtensionStatus();
  const momentumPct = maskNumbers ? null : snapshot.momentum_pct;
  const rhythmDays = maskNumbers ? null : snapshot.rhythm_days;
  const passes = maskNumbers ? null : snapshot.recovery_passes_remaining;
  const workoutStatusText = snapshot.active_workout_status
    ? formatWorkoutStatus(snapshot.active_workout_status)
    : snapshot.is_planned_recovery_day ? "Planned Recovery Day" : "Ready";
  const hydrationLabel =
    maskNumbers || snapshot.hydration_ml === null || snapshot.hydration_target_ml === null
      ? "Steady hydration · Numbers hidden"
      : `${formatHydrationMl(snapshot.hydration_ml)} / ${formatHydrationMl(snapshot.hydration_target_ml)}`;
  const smallMomentumLabel = maskNumbers
    ? snapshot.is_planned_recovery_day ? "Planned Recovery" : "Calm Momentum"
    : momentumPct !== null ? `${formatNumber(momentumPct)}% Momentum` : "Momentum Ready";
  const smallRhythmLabel = maskNumbers
    ? "Numbers hidden"
    : rhythmDays !== null ? `${formatNumber(rhythmDays)}d Rhythm` : "Rhythm Ready";
  const liveState: LiveActivityState = snapshot.active_workout_title
    ? "active_workout"
    : snapshot.is_planned_recovery_day ? "recovery_day" : "idle";

  return {
    localDate: snapshot.local_date,
    noNumbersMode: maskNumbers,
    isPlannedRecoveryDay: snapshot.is_planned_recovery_day,
    widgetsEnabledFlag: snapshot.widgets_live_activities_enabled,
    extensionStatus,
    smallWidget: { title: "Aura Rhythm", momentumLabel: smallMomentumLabel, rhythmLabel: smallRhythmLabel, statusSummary: snapshot.status_summary },
    mediumWidget: {
      title: "Daily Progress",
      momentumPct,
      rhythmDays,
      recoveryPassesRemaining: passes,
      hydrationLabel,
      activeWorkoutLabel: snapshot.active_workout_title ? `${snapshot.active_workout_title} · ${workoutStatusText}` : "No active session scheduled",
    },
    liveActivity: {
      state: liveState,
      headline: snapshot.active_workout_title ?? (snapshot.is_planned_recovery_day ? "Planned Recovery Day" : "Daily Aura Active"),
      subheadline: maskNumbers ? "Calm progress · Numbers masked" : snapshot.status_summary,
      quickActionLabel: "+250 ml",
      statusLabel: workoutStatusText,
    },
    cachedAt: new Date().toISOString(),
  };
}

export async function syncWidgetSnapshotCache(snapshot: WidgetSnapshotResponse): Promise<SanitizedWidgetPayload> {
  const payload = buildSanitizedWidgetPayload(snapshot);
  memoryCachedPayload = payload;
  try { await SecureStore.setItemAsync(WIDGET_CACHE_KEY, JSON.stringify(payload)); } catch { /* non-fatal */ }
  return payload;
}

export async function getCachedWidgetPayload(): Promise<SanitizedWidgetPayload | null> {
  if (memoryCachedPayload) return memoryCachedPayload;
  try {
    const raw = await SecureStore.getItemAsync(WIDGET_CACHE_KEY);
    if (!raw) return null;
    memoryCachedPayload = JSON.parse(raw) as SanitizedWidgetPayload;
    return memoryCachedPayload;
  } catch {
    return null;
  }
}
