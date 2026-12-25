import { NativeModules, Platform } from "react-native";
import type { CardioModality, TrackPoint } from "@/src/lib/runCycleMath";
import { isExpoGoRuntime } from "@/src/lib/sensors/healthSyncBridge";

export interface ForegroundGpsAvailability {
  readonly available: boolean;
  readonly expoGo: boolean;
  readonly statusLabel: string;
}

export function getForegroundGpsAvailability(): ForegroundGpsAvailability {
  const expoGo = isExpoGoRuntime();
  let hasExpoLocation = false;
  if (Platform.OS === "ios" || Platform.OS === "android") {
    try {
      const mods = NativeModules as Record<string, unknown> | undefined;
      const expoMods = (
        globalThis as { readonly expo?: { readonly modules?: Record<string, unknown> } }
      )?.expo?.modules;
      hasExpoLocation = Boolean(mods?.ExpoLocation || expoMods?.ExpoLocation);
    } catch {
      hasExpoLocation = false;
    }
  }

  const available = !expoGo && hasExpoLocation;
  const statusLabel = available
    ? "Foreground GPS sensor ready"
    : "Foreground GPS unavailable here — enter distance manually or simulate route splits.";

  return { available, expoGo, statusLabel };
}

export function buildSimulatedTrackPoints(
  modality: CardioModality,
  baseLat = 12.9716,
  baseLng = 77.5946
): readonly TrackPoint[] {
  const now = Date.now();
  const secPerStep = modality === "cycling" ? 105_000 : modality === "walking" ? 390_000 : 210_000;
  return [
    { lat: baseLat, lng: baseLng, timestampMs: now },
    { lat: baseLat + 0.0068, lng: baseLng + 0.0022, timestampMs: now + secPerStep },
    { lat: baseLat + 0.0136, lng: baseLng + 0.0044, timestampMs: now + secPerStep * 2 },
    { lat: baseLat + 0.0195, lng: baseLng + 0.0061, timestampMs: now + secPerStep * 3 },
  ];
}
