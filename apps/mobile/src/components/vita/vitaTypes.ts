import type { VitaOrbState } from "@/src/components/ui/VitaOrb";
import type {
  CoachActionPreview,
  CoachCitation,
  CoachPendingAction,
  CoachRichCard,
  CoachSafetyEscalation,
  CoachToolTrace,
  VitaLanguage,
  VitaTone,
} from "@/src/lib/api";

export interface VitaChatMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly toolStatus?: string;
  readonly citationLabel?: string;
  readonly loading?: boolean;
  readonly error?: string;
  readonly richCards?: readonly CoachRichCard[];
  readonly citations?: readonly CoachCitation[];
  readonly actionPreview?: CoachActionPreview | null;
  readonly pendingAction?: CoachPendingAction | null;
  readonly safetyEscalation?: CoachSafetyEscalation | null;
  readonly cancelledPreview?: boolean;
  readonly retryPrompt?: string;
}

export interface VitaPreviewDraftPatch {
  readonly title?: string;
  readonly payload: Record<string, unknown>;
}

export const VITA_TONE_OPTIONS: readonly VitaTone[] = ["gentle", "coach", "hype", "minimalist"];
export const VITA_LANGUAGE_OPTIONS: readonly VitaLanguage[] = ["en", "hi", "ta"];

export const QUICK_PROMPT_KEYS = [
  "eatNext",
  "calisthenicsWorkout",
  "noGymToday",
  "proteinRemaining",
  "sevenDayChallenge",
  "reviewProgress",
  "noEggs",
] as const;

export function normalizeVitaTone(raw?: string | null): VitaTone {
  const clean = (raw ?? "").trim().toLowerCase();
  if (clean === "direct" || clean === "coach") return "coach";
  if (clean === "quiet" || clean === "minimalist") return "minimalist";
  if (clean === "hype") return "hype";
  return "gentle";
}

export function normalizeVitaLanguage(raw?: string | null): VitaLanguage {
  const clean = (raw ?? "").trim().toLowerCase();
  if (clean === "hi" || clean === "ta") return clean;
  return "en";
}

const TOOL_STATUS_LABELS: Readonly<Record<string, string>> = {
  evaluating_safety_and_context: "Checking safety & daily context...",
  evaluate_input_safety: "Checking safety guardrails...",
  get_today_summary: "Reading today's targets & logs...",
  get_profile_and_targets: "Inspecting profile targets...",
  get_workout_plan: "Checking today's workout plan...",
  get_trends: "Reviewing sleep & readiness trends...",
  compute_hydration: "Calculating hydration target...",
  compute_targets: "Computing deterministic targets...",
  estimate_meal: "Estimating meal portions...",
  search_foods: "Searching food catalog...",
  retrieve_guidelines: "Checking scientific references...",
  propose_plan_change: "Preparing plan preview...",
  propose_target_change: "Validating target safety floor...",
  propose_reminder: "Checking quiet hours & reminder cap...",
  propose_battle: "Preparing challenge preview...",
  propose_memory: "Preparing memory approval preview...",
  propose_meal_log: "Preparing meal log preview...",
  progress_plan: "Evaluating 2-for-2 progression...",
  create_action_preview: "Preparing confirmation preview...",
};

export function formatToolStatusLabel(trace: CoachToolTrace): string {
  const toolKey = trace.tool ?? "";
  if (toolKey && TOOL_STATUS_LABELS[toolKey]) {
    return TOOL_STATUS_LABELS[toolKey];
  }
  if (TOOL_STATUS_LABELS[trace.status]) {
    return TOOL_STATUS_LABELS[trace.status];
  }
  if (trace.status === "refused") return "Safety check paused this change.";
  if (trace.status === "escalated" || trace.status === "blocked") {
    return "Safety guardrail active.";
  }
  return "Checking grounded VITA tools...";
}

export function formatCitationSummary(
  citations?: readonly CoachCitation[]
): string | undefined {
  if (!citations || citations.length === 0) return undefined;
  const first = citations[0];
  const base = `${first.title} (${first.year})`;
  return citations.length > 1 ? `${base} +${citations.length - 1}` : base;
}

export function applyPreviewPatchToCards(
  cards: readonly CoachRichCard[] | undefined,
  preview: CoachActionPreview
): readonly CoachRichCard[] | undefined {
  if (!cards) return cards;
  return cards.map((card) => {
    if (card.card_type === "PlanDiffCard" && card.preview_id === preview.id) {
      return { ...card, title: preview.title, summary: preview.summary, status: preview.status };
    }
    if (card.card_type === "ReminderCard" && card.preview_id === preview.id) {
      const nextTime =
        typeof preview.payload.scheduled_time === "string"
          ? preview.payload.scheduled_time
          : typeof preview.payload.time === "string"
            ? preview.payload.time
            : card.scheduled_time;
      return {
        ...card,
        title: preview.title,
        scheduled_time: nextTime,
        status: preview.status,
      };
    }
    if (card.card_type === "BattleCard" && card.preview_id === preview.id) {
      const nextDays =
        typeof preview.payload.duration_days === "number"
          ? preview.payload.duration_days
          : card.duration_days;
      return { ...card, title: preview.title, duration_days: nextDays, status: preview.status };
    }
    return card;
  });
}

export type VitaOrbVisualState = VitaOrbState;
