import * as Haptics from "expo-haptics";

export type HapticKind =
  | "selection"
  | "light"
  | "medium"
  | "success"
  | "warning"
  | "levelUp";

export interface HapticsRuntimeConfig {
  readonly enabled: boolean;
  readonly reducedMotion: boolean;
}

let runtimeConfig: HapticsRuntimeConfig = {
  enabled: true,
  reducedMotion: false,
};

export function setHapticsRuntimeConfig(config: HapticsRuntimeConfig): void {
  runtimeConfig = {
    enabled: Boolean(config.enabled),
    reducedMotion: Boolean(config.reducedMotion),
  };
}

export function getHapticsRuntimeConfig(): HapticsRuntimeConfig {
  return runtimeConfig;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled haptic kind: ${String(value)}`);
}

function ignoreUnavailableHapticError(error: unknown): void {
  if (error instanceof Error) {
    return;
  }
}

export function triggerHaptic(kind: HapticKind = "light"): void {
  if (!runtimeConfig.enabled) {
    return;
  }

  try {
    switch (kind) {
      case "selection":
        void Haptics.selectionAsync().catch(ignoreUnavailableHapticError);
        return;
      case "light":
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
          ignoreUnavailableHapticError
        );
        return;
      case "medium":
        void Haptics.impactAsync(
          runtimeConfig.reducedMotion
            ? Haptics.ImpactFeedbackStyle.Light
            : Haptics.ImpactFeedbackStyle.Medium
        ).catch(ignoreUnavailableHapticError);
        return;
      case "success":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          ignoreUnavailableHapticError
        );
        return;
      case "warning":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
          ignoreUnavailableHapticError
        );
        return;
      case "levelUp":
        if (runtimeConfig.reducedMotion) {
          void Haptics.selectionAsync().catch(ignoreUnavailableHapticError);
          return;
        }
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
          ignoreUnavailableHapticError
        );
        return;
      default:
        assertNever(kind);
    }
  } catch (error: unknown) {
    ignoreUnavailableHapticError(error);
  }
}
