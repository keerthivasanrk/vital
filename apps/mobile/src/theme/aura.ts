import type { TextStyle, ViewStyle } from "react-native";

export type AuraThemeMode = "dark" | "light";
export type AuraDomain = "fuel" | "flow" | "train" | "rest" | "vita";
export type AuraElevationLevel = "card" | "elevated" | "floating";

export interface AuraDomainTokens {
  readonly gradient: readonly [string, string];
  readonly accent: string;
  readonly soft: string;
}

export const AURA_FONTS = {
  displayBold: "PlusJakartaSans_700Bold",
  displaySemiBold: "PlusJakartaSans_600SemiBold",
  bodyRegular: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemiBold: "Inter_600SemiBold",
  bodyBold: "Inter_700Bold",
} as const;

export const TABULAR_NUMS = {
  fontVariant: ["tabular-nums"],
} as const satisfies TextStyle;

export const AURA_GRADIENTS: Readonly<
  Record<AuraThemeMode, Readonly<Record<AuraDomain, readonly [string, string]>>>
> = {
  dark: {
    fuel: ["#B8F36B", "#F59E0B"],
    flow: ["#4CC9F0", "#3B82F6"],
    train: ["#FF7A59", "#A99AFF"],
    rest: ["#818CF8", "#4F46E5"],
    vita: ["#A99AFF", "#4CC9F0"],
  },
  light: {
    fuel: ["#65A30D", "#D97706"],
    flow: ["#0284C7", "#2563EB"],
    train: ["#EA580C", "#6D5AE6"],
    rest: ["#4F46E5", "#4338CA"],
    vita: ["#6D5AE6", "#0284C7"],
  },
} as const;

export const AURA_DOMAINS: Readonly<
  Record<AuraThemeMode, Readonly<Record<AuraDomain, AuraDomainTokens>>>
> = {
  dark: {
    fuel: {
      gradient: AURA_GRADIENTS.dark.fuel,
      accent: "#B8F36B",
      soft: "rgba(184, 243, 107, 0.14)",
    },
    flow: {
      gradient: AURA_GRADIENTS.dark.flow,
      accent: "#4CC9F0",
      soft: "rgba(76, 201, 240, 0.14)",
    },
    train: {
      gradient: AURA_GRADIENTS.dark.train,
      accent: "#FF7A59",
      soft: "rgba(255, 122, 89, 0.15)",
    },
    rest: {
      gradient: AURA_GRADIENTS.dark.rest,
      accent: "#818CF8",
      soft: "rgba(129, 140, 248, 0.16)",
    },
    vita: {
      gradient: AURA_GRADIENTS.dark.vita,
      accent: "#A99AFF",
      soft: "rgba(169, 154, 255, 0.16)",
    },
  },
  light: {
    fuel: {
      gradient: AURA_GRADIENTS.light.fuel,
      accent: "#3F6212",
      soft: "rgba(132, 204, 22, 0.14)",
    },
    flow: {
      gradient: AURA_GRADIENTS.light.flow,
      accent: "#0284C7",
      soft: "rgba(2, 132, 199, 0.12)",
    },
    train: {
      gradient: AURA_GRADIENTS.light.train,
      accent: "#C2410C",
      soft: "rgba(234, 88, 12, 0.12)",
    },
    rest: {
      gradient: AURA_GRADIENTS.light.rest,
      accent: "#4338CA",
      soft: "rgba(79, 70, 229, 0.12)",
    },
    vita: {
      gradient: AURA_GRADIENTS.light.vita,
      accent: "#6D5AE6",
      soft: "rgba(109, 90, 230, 0.12)",
    },
  },
} as const;

export const AURA_ELEVATION: Readonly<
  Record<AuraThemeMode, Readonly<Record<AuraElevationLevel, ViewStyle>>>
> = {
  dark: {
    card: {
      borderWidth: 1,
      borderColor: "rgba(245, 247, 250, 0.09)",
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 2,
    },
    elevated: {
      borderWidth: 1,
      borderColor: "rgba(245, 247, 250, 0.14)",
      shadowColor: "#7DCBFF",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 5,
    },
    floating: {
      borderWidth: 1,
      borderColor: "rgba(169, 154, 255, 0.28)",
      shadowColor: "#A99AFF",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.28,
      shadowRadius: 20,
      elevation: 8,
    },
  },
  light: {
    card: {
      borderWidth: 1,
      borderColor: "rgba(19, 25, 33, 0.07)",
      shadowColor: "#131921",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 2,
    },
    elevated: {
      borderWidth: 1,
      borderColor: "rgba(19, 25, 33, 0.09)",
      shadowColor: "#131921",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
      elevation: 4,
    },
    floating: {
      borderWidth: 1,
      borderColor: "rgba(19, 25, 33, 0.1)",
      shadowColor: "#131921",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.14,
      shadowRadius: 24,
      elevation: 8,
    },
  },
} as const;

export function getAuraDomainTokens(
  mode: AuraThemeMode,
  domain: AuraDomain
): AuraDomainTokens {
  return AURA_DOMAINS[mode][domain];
}

export function getAuraElevation(
  mode: AuraThemeMode,
  level: AuraElevationLevel
): ViewStyle {
  return AURA_ELEVATION[mode][level];
}
