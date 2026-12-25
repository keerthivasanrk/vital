import Constants, { ExecutionEnvironment } from "expo-constants";
import { NativeModules, Platform } from "react-native";
import {
  vitalClient,
  type WearableSyncItemInput,
  type WearableSyncPayload,
  type WearableSyncResult,
} from "@/src/lib/api";

export interface HealthSyncAvailability {
  readonly platform: string;
  readonly expoGo: boolean;
  readonly requiresDevBuild: boolean;
  readonly nativeModuleDetected: boolean;
  readonly canUseNativeBridge: boolean;
  readonly statusLabel: string;
}

export interface BridgeSyncInputItem {
  readonly externalId?: string;
  readonly dataKind: WearableSyncItemInput["data_kind"];
  readonly recordedAt?: string;
  readonly durationMinutes?: number;
  readonly distanceKm?: number;
  readonly steps?: number;
  readonly hydrationMl?: number;
  readonly sleepHours?: number;
  readonly quality1To5?: number;
  readonly note?: string;
}

export function isExpoGoRuntime(): boolean {
  try {
    return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  } catch {
    return false;
  }
}

function detectNativeHealthBridge(platform: string): boolean {
  if (platform !== "ios" && platform !== "android") return false;
  try {
    const mods = NativeModules as Record<string, unknown> | undefined;
    if (!mods) return false;
    if (platform === "ios") {
      return Boolean(mods.AppleHealthKit || mods.RCTAppleHealthKit);
    }
    return Boolean(mods.HealthConnect || mods.RNHealthConnect);
  } catch {
    return false;
  }
}

export function getHealthSyncAvailability(): HealthSyncAvailability {
  const platform = Platform.OS;
  const expoGo = isExpoGoRuntime();
  const nativeModuleDetected = expoGo ? false : detectNativeHealthBridge(platform);
  const canUseNativeBridge = !expoGo && nativeModuleDetected;
  const requiresDevBuild = expoGo || !nativeModuleDetected;

  let statusLabel = "Manual import bridge ready";
  if (expoGo) {
    statusLabel = "Expo Go active: native OS Health sync requires EAS Dev Build; manual import ready.";
  } else if (canUseNativeBridge) {
    statusLabel =
      platform === "ios"
        ? "Apple HealthKit bridge detected"
        : "Android Health Connect bridge detected";
  }

  return {
    platform,
    expoGo,
    requiresDevBuild,
    nativeModuleDetected,
    canUseNativeBridge,
    statusLabel,
  };
}

export function buildWearableSyncPayload(
  provider: WearableSyncPayload["provider"],
  items: readonly BridgeSyncInputItem[]
): WearableSyncPayload {
  const normalized: WearableSyncItemInput[] = items.map((item, idx) => ({
    external_id:
      item.externalId?.trim() || `${provider}:${item.dataKind}:${item.recordedAt ?? idx}`,
    data_kind: item.dataKind,
    ...(item.recordedAt ? { recorded_at: item.recordedAt } : {}),
    duration_minutes: Math.max(0, Math.round(item.durationMinutes ?? 0)),
    distance_km: Math.max(0, Number(item.distanceKm ?? 0)),
    steps: Math.max(0, Math.round(item.steps ?? 0)),
    hydration_ml: Math.max(0, Math.round(item.hydrationMl ?? 0)),
    ...(item.sleepHours !== undefined ? { sleep_hours: item.sleepHours } : {}),
    quality_1_to_5: Math.min(5, Math.max(1, Math.round(item.quality1To5 ?? 3))),
    ...(item.note ? { note: item.note } : {}),
    gps_summary: {},
  }));

  return { provider, items: normalized };
}

export async function syncWearableFromBridge(
  provider: WearableSyncPayload["provider"],
  items: readonly BridgeSyncInputItem[]
): Promise<WearableSyncResult> {
  const payload = buildWearableSyncPayload(provider, items);
  return vitalClient.syncWearableEvents(payload);
}
