import * as SecureStore from "expo-secure-store";
import type { ThemeMode } from "@/src/theme/tokens";

const PREFERENCES_STORAGE_KEY = "vital_aura_ui_preferences";

export interface StoredUiPreferences {
  readonly modePreference: ThemeMode;
  readonly reducedMotionOverride: boolean | null;
  readonly hapticsEnabled: boolean;
  readonly modeFromUser: boolean;
  readonly motionFromUser: boolean;
}

export const DEFAULT_STORED_PREFERENCES: StoredUiPreferences = {
  modePreference: "dark",
  reducedMotionOverride: null,
  hapticsEnabled: true,
  modeFromUser: false,
  motionFromUser: false,
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "dark" || value === "light";
}

export function parseStoredPreferences(raw: string | null): Partial<StoredUiPreferences> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Readonly<Record<string, unknown>>;
    return {
      ...(isThemeMode(record.modePreference) ? { modePreference: record.modePreference } : {}),
      ...(record.reducedMotionOverride === null || typeof record.reducedMotionOverride === "boolean"
        ? { reducedMotionOverride: record.reducedMotionOverride }
        : {}),
      ...(typeof record.hapticsEnabled === "boolean"
        ? { hapticsEnabled: record.hapticsEnabled }
        : {}),
      ...(typeof record.modeFromUser === "boolean"
        ? { modeFromUser: record.modeFromUser }
        : {}),
      ...(typeof record.motionFromUser === "boolean"
        ? { motionFromUser: record.motionFromUser }
        : {}),
    };
  } catch (error: unknown) {
    if (error instanceof Error) {
      return null;
    }
    return null;
  }
}

export async function readStoredPreferences(): Promise<Partial<StoredUiPreferences> | null> {
  if (typeof SecureStore.getItemAsync !== "function") {
    return null;
  }
  try {
    const raw = await SecureStore.getItemAsync(PREFERENCES_STORAGE_KEY);
    return parseStoredPreferences(raw);
  } catch (error: unknown) {
    if (error instanceof Error) {
      return null;
    }
    return null;
  }
}

export async function writeStoredPreferences(prefs: StoredUiPreferences): Promise<void> {
  if (typeof SecureStore.setItemAsync !== "function") {
    return;
  }
  try {
    await SecureStore.setItemAsync(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch (error: unknown) {
    if (error instanceof Error) {
      return;
    }
  }
}
