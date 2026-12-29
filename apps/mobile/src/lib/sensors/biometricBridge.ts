import Constants, { ExecutionEnvironment } from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { NativeModules, Platform } from "react-native";

export const BIOMETRIC_LOCK_STORAGE_KEY = "vital_biometric_app_lock_enabled";

export interface BiometricHardwareStatus {
  readonly expoGo: boolean;
  readonly hasHardware: boolean;
  readonly isEnrolled: boolean;
  readonly canAuthenticate: boolean;
  readonly requiresDevBuildForKeyInvalidation: boolean;
  readonly supportedTypes: readonly LocalAuthentication.AuthenticationType[];
  readonly masvsDisclosure: string;
}

export interface BiometricAuthResult {
  readonly success: boolean;
  readonly error: string | null;
  readonly message: string;
}

export interface PasskeyCapabilityStatus {
  readonly expoGo: boolean;
  readonly nativePasskeyModuleDetected: boolean;
  readonly canRegisterNativePasskey: boolean;
  readonly disclosure: string;
}

export function isExpoGoRuntime(): boolean {
  try {
    return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  } catch {
    return false;
  }
}

function buildMasvsDisclosure(expoGo: boolean): string {
  if (expoGo) {
    return (
      "Expo Go active: biometric prompt is an advisory device gate. Hardware-bound biometric " +
      "key invalidation and native FIDO2 react-native-passkeys require an EAS Development Build."
    );
  }
  return (
    "Device biometric lock protects local access on this phone. Hardware-bound biometric " +
    "keystore key invalidation and native FIDO2 react-native-passkeys require an EAS Development Build."
  );
}

export async function getBiometricHardwareStatus(): Promise<BiometricHardwareStatus> {
  const expoGo = isExpoGoRuntime();
  const masvsDisclosure = buildMasvsDisclosure(expoGo);
  if (
    Platform.OS === "web" ||
    typeof LocalAuthentication.hasHardwareAsync !== "function" ||
    typeof LocalAuthentication.isEnrolledAsync !== "function"
  ) {
    return {
      expoGo,
      hasHardware: false,
      isEnrolled: false,
      canAuthenticate: false,
      requiresDevBuildForKeyInvalidation: true,
      supportedTypes: [],
      masvsDisclosure,
    };
  }

  try {
    const [hasHardware, isEnrolled, supportedTypes] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      typeof LocalAuthentication.supportedAuthenticationTypesAsync === "function"
        ? LocalAuthentication.supportedAuthenticationTypesAsync()
        : Promise.resolve([] as LocalAuthentication.AuthenticationType[]),
    ]);
    return {
      expoGo,
      hasHardware: Boolean(hasHardware),
      isEnrolled: Boolean(isEnrolled),
      canAuthenticate: Boolean(hasHardware && isEnrolled),
      requiresDevBuildForKeyInvalidation: true,
      supportedTypes: Array.isArray(supportedTypes) ? supportedTypes : [],
      masvsDisclosure,
    };
  } catch {
    return {
      expoGo,
      hasHardware: false,
      isEnrolled: false,
      canAuthenticate: false,
      requiresDevBuildForKeyInvalidation: true,
      supportedTypes: [],
      masvsDisclosure,
    };
  }
}

export async function authenticateWithBiometrics(
  promptMessage = "Confirm your identity to update Biometric App Lock"
): Promise<BiometricAuthResult> {
  if (
    Platform.OS === "web" ||
    typeof LocalAuthentication.authenticateAsync !== "function"
  ) {
    return {
      success: false,
      error: "not_available",
      message: "Device biometric authentication is unavailable in this environment.",
    };
  }

  const status = await getBiometricHardwareStatus();
  if (!status.hasHardware || !status.isEnrolled) {
    return {
      success: false,
      error: "not_enrolled",
      message: "No biometric method or device passcode is enrolled on this device.",
    };
  }

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancel",
      disableDeviceFallback: false,
    });
    if (result.success) {
      return {
        success: true,
        error: null,
        message: "Identity verified on device.",
      };
    }
    return {
      success: false,
      error: result.error,
      message:
        result.error === "user_cancel" || result.error === "system_cancel"
          ? "Biometric verification was cancelled."
          : "Biometric verification did not complete. Please try again.",
    };
  } catch {
    return {
      success: false,
      error: "authentication_failed",
      message: "Biometric verification could not run on this device.",
    };
  }
}

export async function getBiometricAppLockPreference(): Promise<boolean> {
  if (typeof SecureStore.getItemAsync !== "function") {
    return false;
  }
  try {
    const raw = await SecureStore.getItemAsync(BIOMETRIC_LOCK_STORAGE_KEY);
    return raw === "true";
  } catch {
    return false;
  }
}

export async function setBiometricAppLockPreference(enabled: boolean): Promise<void> {
  if (typeof SecureStore.setItemAsync !== "function") {
    return;
  }
  try {
    await SecureStore.setItemAsync(BIOMETRIC_LOCK_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // Non-fatal fallback if secure storage is unavailable in test runtime
  }
}

export function getPasskeyCapabilityStatus(): PasskeyCapabilityStatus {
  const expoGo = isExpoGoRuntime();
  let nativePasskeyModuleDetected = false;
  if (!expoGo && (Platform.OS === "ios" || Platform.OS === "android")) {
    try {
      const mods = NativeModules as Record<string, unknown> | undefined;
      nativePasskeyModuleDetected = Boolean(mods?.ReactNativePasskeys || mods?.Passkeys);
    } catch {
      nativePasskeyModuleDetected = false;
    }
  }
  const canRegisterNativePasskey = !expoGo && nativePasskeyModuleDetected;
  const disclosure = expoGo
    ? "Expo Go active: native FIDO2 passkey creation (react-native-passkeys) requires an EAS Development Build. You can inspect and revoke existing passkeys here."
    : canRegisterNativePasskey
      ? "Native FIDO2 passkey bridge detected on this EAS Development Build."
      : "Native FIDO2 passkey creation via react-native-passkeys requires an EAS Development Build; you can still inspect and revoke existing passkeys.";
  return {
    expoGo,
    nativePasskeyModuleDetected,
    canRegisterNativePasskey,
    disclosure,
  };
}
