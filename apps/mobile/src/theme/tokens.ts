export type ThemeMode = "system" | "dark" | "light";

export interface VitalPalette {
  mode: "dark" | "light";
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentLime: string;
  accentLimeInk: string;
  accentLimeText: string;
  accentLimeSoft: string;
  accentCyan: string;
  accentCyanSoft: string;
  accentAI: string;
  accentAISoft: string;
  success: string;
  warning: string;
  error: string;
  borderSubtle: string;
  divider: string;
}

export const DARK_PALETTE: VitalPalette = {
  mode: "dark",
  background: "#0A1017",
  surface: "#111923",
  surfaceElevated: "#18232E",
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
  accentAISoft: "rgba(169, 154, 255, 0.16)",
  success: "#4ADE80",
  warning: "#FBBF24",
  error: "#F87171",
  borderSubtle: "rgba(245, 247, 250, 0.08)",
  divider: "rgba(245, 247, 250, 0.06)",
};

export const LIGHT_PALETTE: VitalPalette = {
  mode: "light",
  background: "#F7F6F2",
  surface: "#FFFFFF",
  surfaceElevated: "#EEF1EC",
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
  accentAISoft: "rgba(109, 90, 230, 0.12)",
  success: "#16A34A",
  warning: "#D97706",
  error: "#DC2626",
  borderSubtle: "rgba(19, 25, 33, 0.08)",
  divider: "rgba(19, 25, 33, 0.06)",
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADII = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const TYPE = {
  hero: { fontSize: 32, lineHeight: 38, fontWeight: "700" as const, letterSpacing: -0.6 },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const, letterSpacing: -0.4 },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: "700" as const, letterSpacing: -0.2 },
  h3: { fontSize: 18, lineHeight: 24, fontWeight: "600" as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" as const },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: "600" as const },
  secondary: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const },
} as const;
