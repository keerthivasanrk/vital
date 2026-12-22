import { AURA_FONTS } from "@/src/theme/aura";

export {
  AURA_DOMAINS,
  AURA_ELEVATION,
  AURA_FONTS,
  AURA_GRADIENTS,
  TABULAR_NUMS,
  getAuraDomainTokens,
  getAuraElevation,
} from "@/src/theme/aura";
export type {
  AuraDomain,
  AuraDomainTokens,
  AuraElevationLevel,
  AuraThemeMode,
} from "@/src/theme/aura";

export type ThemeMode = "system" | "dark" | "light";

export interface VitalPalette {
  readonly mode: "dark" | "light";
  readonly background: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceHighest: string;
  readonly surfaceMuted: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textMuted: string;
  readonly accentLime: string;
  readonly accentLimeInk: string;
  readonly accentLimeText: string;
  readonly accentLimeSoft: string;
  readonly accentCyan: string;
  readonly accentCyanSoft: string;
  readonly accentAI: string;
  readonly accentAIText: string;
  readonly accentAISoft: string;
  readonly info: string;
  readonly infoSoft: string;
  readonly success: string;
  readonly successText: string;
  readonly successSoft: string;
  readonly warning: string;
  readonly warningText: string;
  readonly warningSoft: string;
  readonly error: string;
  readonly errorText: string;
  readonly errorSoft: string;
  readonly borderSubtle: string;
  readonly divider: string;
}

export const DARK_PALETTE: VitalPalette = {
  mode: "dark",
  background: "#0A1017",
  surface: "#111923",
  surfaceElevated: "#18232E",
  surfaceHighest: "#202E3D",
  surfaceMuted: "#131D28",
  textPrimary: "#F5F7FA",
  textSecondary: "#9AA8B5",
  textMuted: "#8E9DAB",
  accentLime: "#B8F36B",
  accentLimeInk: "#0A1017",
  accentLimeText: "#B8F36B",
  accentLimeSoft: "rgba(184, 243, 107, 0.14)",
  accentCyan: "#7DCBFF",
  accentCyanSoft: "rgba(125, 203, 255, 0.14)",
  accentAI: "#A99AFF",
  accentAIText: "#A99AFF",
  accentAISoft: "rgba(169, 154, 255, 0.16)",
  info: "#38BDF8",
  infoSoft: "rgba(56, 189, 248, 0.14)",
  success: "#4ADE80",
  successText: "#4ADE80",
  successSoft: "rgba(74, 222, 128, 0.14)",
  warning: "#FBBF24",
  warningText: "#FBBF24",
  warningSoft: "rgba(251, 191, 36, 0.14)",
  error: "#F87171",
  errorText: "#F87171",
  errorSoft: "rgba(248, 113, 113, 0.14)",
  borderSubtle: "rgba(245, 247, 250, 0.08)",
  divider: "rgba(245, 247, 250, 0.06)",
};

export const LIGHT_PALETTE: VitalPalette = {
  mode: "light",
  background: "#F7F6F2",
  surface: "#FFFFFF",
  surfaceElevated: "#EEF1EC",
  surfaceHighest: "#E4E9E1",
  surfaceMuted: "#F1F3EF",
  textPrimary: "#131921",
  textSecondary: "#52606D",
  textMuted: "#52606D",
  accentLime: "#84CC16",
  accentLimeInk: "#0A1017",
  accentLimeText: "#3F6212",
  accentLimeSoft: "rgba(132, 204, 22, 0.14)",
  accentCyan: "#0284C7",
  accentCyanSoft: "rgba(2, 132, 199, 0.12)",
  accentAI: "#6D5AE6",
  accentAIText: "#553FD0",
  accentAISoft: "rgba(109, 90, 230, 0.12)",
  info: "#0369A1",
  infoSoft: "rgba(3, 105, 161, 0.12)",
  success: "#16A34A",
  successText: "#166534",
  successSoft: "rgba(22, 163, 74, 0.12)",
  warning: "#D97706",
  warningText: "#92400E",
  warningSoft: "rgba(217, 119, 6, 0.12)",
  error: "#DC2626",
  errorText: "#B91C1C",
  errorSoft: "rgba(220, 38, 38, 0.12)",
  borderSubtle: "rgba(19, 25, 33, 0.08)",
  divider: "rgba(19, 25, 33, 0.06)",
};

export const SPACING = {
  xxs: 4,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 40,
  heroGap: 56,
} as const;

export const RADII = {
  sm: 12,
  md: 16,
  lg: 24,
  xl: 28,
  pill: 999,
} as const;

export const TYPE = {
  display: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "700" as const,
    letterSpacing: -0.8,
    fontFamily: AURA_FONTS.displayBold,
  },
  hero: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700" as const,
    letterSpacing: -0.6,
    fontFamily: AURA_FONTS.displayBold,
  },
  h1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700" as const,
    letterSpacing: -0.4,
    fontFamily: AURA_FONTS.displayBold,
  },
  h2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700" as const,
    letterSpacing: -0.2,
    fontFamily: AURA_FONTS.displayBold,
  },
  h3: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600" as const,
    fontFamily: AURA_FONTS.displaySemiBold,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "400" as const,
    fontFamily: AURA_FONTS.bodyRegular,
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600" as const,
    fontFamily: AURA_FONTS.bodySemiBold,
  },
  callout: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500" as const,
    fontFamily: AURA_FONTS.bodyMedium,
  },
  secondary: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400" as const,
    fontFamily: AURA_FONTS.bodyRegular,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500" as const,
    fontFamily: AURA_FONTS.bodyMedium,
  },
} as const;
