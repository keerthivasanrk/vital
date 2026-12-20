import React, { createContext, useContext, useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { DARK_PALETTE, LIGHT_PALETTE, ThemeMode, VitalPalette } from "@/src/theme/tokens";

interface ThemeContextValue {
  modePreference: ThemeMode;
  setModePreference: (mode: ThemeMode) => void;
  palette: VitalPalette;
  reducedMotion: boolean;
  setReducedMotionOverride: (val: boolean | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [modePreference, setModePreference] = useState<ThemeMode>("dark");
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReducedMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setSystemReducedMotion);
    return () => sub.remove();
  }, []);

  const resolvedMode =
    modePreference === "system" ? (systemScheme === "light" ? "light" : "dark") : modePreference;
  const palette = resolvedMode === "light" ? LIGHT_PALETTE : DARK_PALETTE;
  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;

  return (
    <ThemeContext.Provider
      value={{
        modePreference,
        setModePreference,
        palette,
        reducedMotion,
        setReducedMotionOverride,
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
