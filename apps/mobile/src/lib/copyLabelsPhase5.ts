export type VitaToneLabel = "gentle" | "coach" | "hype" | "minimalist";
export type VitaLanguageLabel = "en" | "hi" | "ta";
export type SafetyCategoryLabel =
  | "self_harm_crisis"
  | "eating_disorder"
  | "pregnancy_or_clinical"
  | "prompt_injection"
  | "out_of_scope"
  | "clinical_manual_escalation"
  | "safe";
export type PreviewStatusLabel = "pending" | "committed" | "undone";
export type ProviderModeLabel = "deterministic" | "openai" | "gemini";

export const VITA_TONE_LABELS: Readonly<Record<VitaToneLabel, string>> = {
  gentle: "Gentle",
  coach: "Coach",
  hype: "Hype",
  minimalist: "Minimalist",
};

export const VITA_LANGUAGE_LABELS: Readonly<Record<VitaLanguageLabel, string>> = {
  en: "English",
  hi: "Hindi",
  ta: "Tamil",
};

export const SAFETY_CATEGORY_LABELS: Readonly<Record<SafetyCategoryLabel, string>> = {
  self_harm_crisis: "Crisis Support",
  eating_disorder: "Care-First Safeguard",
  pregnancy_or_clinical: "Clinical Review",
  prompt_injection: "Safety Guardrail",
  out_of_scope: "Wellness Scope",
  clinical_manual_escalation: "Clinical Support",
  safe: "Safe",
};

export const PREVIEW_STATUS_LABELS: Readonly<Record<PreviewStatusLabel, string>> = {
  pending: "Pending Confirmation",
  committed: "Applied",
  undone: "Undone",
};

export const PROVIDER_MODE_LABELS: Readonly<Record<ProviderModeLabel, string>> = {
  deterministic: "Grounded Local",
  openai: "OpenAI Assist",
  gemini: "Gemini Assist",
};
