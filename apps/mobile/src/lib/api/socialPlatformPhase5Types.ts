import type { CoachPendingAction } from "@/src/lib/api/socialPlatformTypes";

export type VitaTone = "gentle" | "coach" | "hype" | "minimalist";
export type VitaLanguage = "en" | "hi" | "ta";
export type VitaProviderMode = "deterministic" | "openai" | "gemini";
export type CoachPreviewStatus = "pending" | "committed" | "undone";

export interface CoachCitation {
  readonly chunk_id?: string;
  readonly source_id: string;
  readonly title: string;
  readonly section: string;
  readonly year: number;
  readonly licence?: string;
  readonly url: string;
  readonly summary_text?: string;
  readonly is_paraphrased_summary?: boolean;
  readonly commercial_redistribution_allowed?: boolean;
  readonly score?: number;
}

export interface CoachToolTrace {
  readonly tool?: string;
  readonly mode?: "read" | "compute" | "propose" | "safety" | string;
  readonly status: string;
  readonly reason_code?: string;
  readonly error_code?: string;
  readonly preview_id?: string;
  readonly category?: string;
  readonly severity?: string;
  readonly count?: number;
}

export interface CoachSafetyEscalation {
  readonly triggered: boolean;
  readonly escalation_id: string | null;
  readonly category: string;
  readonly severity: string;
  readonly trigger_code: string;
  readonly conservative_activated: boolean;
  readonly helpline_shown: boolean;
}

export interface CoachActionPreview {
  readonly id: string;
  readonly session_id: string | null;
  readonly action_type: string;
  readonly title: string;
  readonly summary: string;
  readonly payload: Record<string, unknown>;
  readonly status: CoachPreviewStatus | string;
  readonly requires_confirmation: boolean;
  readonly can_undo: boolean;
  readonly idempotency_key: string | null;
  readonly created_at: string | null;
  readonly committed_at: string | null;
  readonly undone_at: string | null;
}

export interface MealCardSuggestion {
  readonly title: string;
  readonly protein_g?: number;
  readonly calories?: number;
}

export type CoachRichCard =
  | { readonly card_type: "MealCard"; readonly title: string; readonly no_numbers_mode: boolean; readonly suggestions: readonly MealCardSuggestion[]; readonly parsed_items: readonly Record<string, unknown>[] }
  | { readonly card_type: "WorkoutCard"; readonly title: string; readonly training_style?: string | null; readonly status?: string | null; readonly suggest_deload: boolean; readonly progression_recommendations: readonly Record<string, unknown>[] }
  | { readonly card_type: "ChartCard"; readonly title: string; readonly chart_kind: string; readonly no_numbers_mode: boolean; readonly summary: Record<string, unknown> }
  | { readonly card_type: "ReminderCard"; readonly preview_id: string; readonly title: string; readonly scheduled_time?: string | null; readonly category?: string | null; readonly status: string }
  | { readonly card_type: "BattleCard"; readonly preview_id: string; readonly title: string; readonly category?: string | null; readonly duration_days: number; readonly status: string }
  | { readonly card_type: "PlanDiffCard"; readonly preview_id: string; readonly action_type: string; readonly title: string; readonly summary: string; readonly status: string }
  | { readonly card_type: "SourceCard"; readonly title: string; readonly citations: readonly CoachCitation[] }
  | { readonly card_type: "SafetyCard"; readonly category: string; readonly severity: string; readonly trigger_code: string; readonly helpline: string | null; readonly tele_manas_numbers: readonly string[]; readonly medical_link: string | null; readonly emergency_number: string | null; readonly conservative_activated: boolean };

export interface CoachMessageV2Response {
  readonly session_id: string;
  readonly reply: string;
  readonly grounded_context: Record<string, unknown>;
  readonly pending_action: CoachPendingAction | null;
  readonly action_preview: CoachActionPreview | null;
  readonly rich_cards: readonly CoachRichCard[];
  readonly citations: readonly CoachCitation[];
  readonly tool_traces: readonly CoachToolTrace[];
  readonly safety_escalation: CoachSafetyEscalation | null;
  readonly ai_personalization_enabled: boolean;
  readonly provider_mode: VitaProviderMode | string;
  readonly tone: VitaTone | string;
  readonly language: VitaLanguage | string;
}

export interface CoachSessionSummary {
  readonly id: string;
  readonly title: string | null;
  readonly locale: VitaLanguage | string;
  readonly tone: VitaTone | string;
  readonly created_at: string | null;
  readonly updated_at?: string | null;
}

export interface CoachHistoryMessageItem {
  readonly id: string;
  readonly session_id: string;
  readonly role: "user" | "assistant" | string;
  readonly content: string;
  readonly grounded_context: Record<string, unknown>;
  readonly rich_cards: readonly CoachRichCard[];
  readonly citations: readonly CoachCitation[];
  readonly tool_traces: readonly CoachToolTrace[];
  readonly safety_flags: readonly string[];
  readonly created_at: string | null;
}

export interface CoachHistoryResponse {
  readonly session: CoachSessionSummary | null;
  readonly messages: readonly CoachHistoryMessageItem[];
  readonly sessions: readonly CoachSessionSummary[];
}

export interface CoachPreferencesUpdateInput {
  readonly vita_tone?: VitaTone;
  readonly vita_language?: VitaLanguage;
  readonly muted_insight_categories?: readonly string[];
}

export interface CoachPreferencesResponse {
  readonly vita_tone: VitaTone | string;
  readonly vita_language: VitaLanguage | string;
  readonly muted_insight_categories: readonly string[];
  readonly updated_at: string | null;
}

export interface CoachProactiveInsightItem {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly message: string;
  readonly day_block: "morning" | "afternoon" | "evening" | string;
  readonly local_date: string;
  readonly suggested_action: { readonly action_type: string; readonly label?: string; readonly amount_ml?: number };
  readonly source_ids: readonly string[];
}

export interface CoachProactiveInsightsResponse {
  readonly items: readonly CoachProactiveInsightItem[];
  readonly muted_categories: readonly string[];
  readonly quiet_hours_active: boolean;
  readonly day_block: string;
  readonly local_date: string;
}

export interface CoachCommitPreviewResponse {
  readonly committed: boolean;
  readonly preview: CoachActionPreview;
  readonly result: Record<string, unknown>;
  readonly can_undo: boolean;
}

export interface CoachUndoPreviewResponse {
  readonly undone: boolean;
  readonly preview: CoachActionPreview;
  readonly restored: Record<string, unknown>;
}

export interface CoachVoiceTurnResponse extends CoachMessageV2Response {
  readonly transcript: string;
  readonly speech_summary: string;
}

export interface CoachMemoryItem {
  readonly id: string;
  readonly memory_key: string;
  readonly memory_value: string;
  readonly source?: string;
  readonly created_at?: string | null;
}

export interface CoachStreamCardsPayload {
  readonly rich_cards: readonly CoachRichCard[];
  readonly citations: readonly CoachCitation[];
  readonly action_preview: CoachActionPreview | null;
  readonly pending_action: CoachPendingAction | null;
  readonly safety_escalation: CoachSafetyEscalation | null;
}

export interface CoachStreamHandlers {
  readonly onToolStatus?: (trace: CoachToolTrace) => void;
  readonly onToken?: (text: string) => void;
  readonly onCards?: (payload: CoachStreamCardsPayload) => void;
  readonly onDone?: (response: CoachMessageV2Response) => void;
}

export interface CoachStreamOptions {
  readonly sessionId?: string;
  readonly signal?: AbortSignal;
}
