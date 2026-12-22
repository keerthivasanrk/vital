import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import {
  DEFAULT_STORED_PREFERENCES,
  readStoredPreferences,
  type StoredUiPreferences,
  writeStoredPreferences,
} from "@/src/context/themePreferences";
import { setHapticsRuntimeConfig } from "@/src/lib/haptics";
import {
  DARK_PALETTE,
  LIGHT_PALETTE,
  type ThemeMode,
  type VitalPalette,
} from "@/src/theme/tokens";

export interface AccountThemeSettings {
  readonly themePreference: ThemeMode;
  readonly reducedMotion: boolean;
}

interface ThemeContextValue {
  readonly modePreference: ThemeMode;
  readonly setModePreference: (mode: ThemeMode) => void;
  readonly palette: VitalPalette;
  readonly reducedMotion: boolean;
  readonly setReducedMotionOverride: (val: boolean | null) => void;
  readonly hapticsEnabled: boolean;
  readonly setHapticsEnabled: (enabled: boolean) => void;
  readonly hydrateFromAccountSettings: (settings: AccountThemeSettings) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { readonly children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [modePreference, setModePreferenceState] = useState<ThemeMode>("dark");
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [reducedMotionOverride, setReducedMotionOverrideState] = useState<boolean | null>(null);
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);

  const latestPrefsRef = useRef<StoredUiPreferences>(DEFAULT_STORED_PREFERENCES);
  const didHydrateServerRef = useRef(false);
  const hapticsModifiedRef = useRef(false);
  const systemReducedMotionRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    setHapticsRuntimeConfig({ enabled: hapticsEnabled, reducedMotion });
  }, [hapticsEnabled, reducedMotion]);

  useEffect(() => {
    let active = true;

    const handleSystemMotion = (enabled: boolean) => {
      if (!active) return;
      systemReducedMotionRef.current = enabled;
      setSystemReducedMotion(enabled);
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .then(handleSystemMotion)
      .catch((error: unknown) => {
        if (error instanceof Error) return;
      });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", handleSystemMotion);

    void readStoredPreferences().then((stored) => {
      if (!active || !stored) return;
      const current = latestPrefsRef.current;
      const nextMode =
        !current.modeFromUser && stored.modePreference !== undefined
          ? stored.modePreference
          : current.modePreference;
      const nextMotion =
        !current.motionFromUser && stored.reducedMotionOverride !== undefined
          ? stored.reducedMotionOverride
          : current.reducedMotionOverride;
      const nextHaptics =
        !hapticsModifiedRef.current && stored.hapticsEnabled !== undefined
          ? stored.hapticsEnabled
          : current.hapticsEnabled;

      latestPrefsRef.current = {
        modePreference: nextMode,
        reducedMotionOverride: nextMotion,
        hapticsEnabled: nextHaptics,
        modeFromUser: current.modeFromUser || Boolean(stored.modeFromUser),
        motionFromUser: current.motionFromUser || Boolean(stored.motionFromUser),
      };

      if (nextMode !== current.modePreference) {
        setModePreferenceState(nextMode);
      }
      if (nextMotion !== current.reducedMotionOverride) {
        setReducedMotionOverrideState(nextMotion);
      }
      if (nextHaptics !== current.hapticsEnabled) {
        setHapticsEnabledState(nextHaptics);
      }
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const setModePreference = useCallback((mode: ThemeMode) => {
    const next: StoredUiPreferences = {
      ...latestPrefsRef.current,
      modePreference: mode,
      modeFromUser: true,
    };
    latestPrefsRef.current = next;
    setModePreferenceState(mode);
    void writeStoredPreferences(next);
  }, []);

  const setReducedMotionOverride = useCallback((val: boolean | null) => {
    const next: StoredUiPreferences = {
      ...latestPrefsRef.current,
      reducedMotionOverride: val,
      motionFromUser: true,
    };
    latestPrefsRef.current = next;
    const nextReducedMotion = val ?? systemReducedMotionRef.current;
    reducedMotionRef.current = nextReducedMotion;
    setReducedMotionOverrideState(val);
    setHapticsRuntimeConfig({ enabled: next.hapticsEnabled, reducedMotion: nextReducedMotion });
    void writeStoredPreferences(next);
  }, []);

  const setHapticsEnabled = useCallback((enabled: boolean) => {
    hapticsModifiedRef.current = true;
    const next: StoredUiPreferences = {
      ...latestPrefsRef.current,
      hapticsEnabled: enabled,
    };
    latestPrefsRef.current = next;
    setHapticsEnabledState(enabled);
    setHapticsRuntimeConfig({ enabled, reducedMotion: reducedMotionRef.current });
    void writeStoredPreferences(next);
  }, []);

  const hydrateFromAccountSettings = useCallback((settings: AccountThemeSettings) => {
    if (didHydrateServerRef.current) return;
    didHydrateServerRef.current = true;

    const current = latestPrefsRef.current;
    let changed = false;
    let nextMode = current.modePreference;
    let nextMotion = current.reducedMotionOverride;

    if (!current.modeFromUser && settings.themePreference !== current.modePreference) {
      nextMode = settings.themePreference;
      setModePreferenceState(nextMode);
      changed = true;
    }
    if (!current.motionFromUser && settings.reducedMotion && current.reducedMotionOverride !== true) {
      nextMotion = true;
      setReducedMotionOverrideState(true);
      changed = true;
    }

    if (changed) {
      const next: StoredUiPreferences = {
        ...current,
        modePreference: nextMode,
        reducedMotionOverride: nextMotion,
      };
      latestPrefsRef.current = next;
      void writeStoredPreferences(next);
    }
  }, []);

  const resolvedMode =
    modePreference === "system" ? (systemScheme === "light" ? "light" : "dark") : modePreference;
  const palette = resolvedMode === "light" ? LIGHT_PALETTE : DARK_PALETTE;

  return (
    <ThemeContext.Provider
      value={{
        modePreference,
        setModePreference,
        palette,
        reducedMotion,
        setReducedMotionOverride,
        hapticsEnabled,
        setHapticsEnabled,
        hydrateFromAccountSettings,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
