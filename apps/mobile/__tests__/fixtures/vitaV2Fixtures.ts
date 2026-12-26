import type {
  CoachActionPreview,
  CoachHistoryResponse,
  CoachMemoryItem,
  CoachMessageV2Response,
  CoachVoiceTurnResponse,
} from "@/src/lib/api";

export const SAMPLE_MEMORIES: readonly CoachMemoryItem[] = [
  {
    id: "mem-1",
    memory_key: "diet_exclude",
    memory_value: "Exclude eggs from meal plans",
    source: "user_approved",
  },
];

export const SAMPLE_HISTORY: CoachHistoryResponse = {
  session: {
    id: "sess-1",
    title: "Morning Check-In",
    locale: "en",
    tone: "gentle",
    created_at: "2026-12-26T06:00:00Z",
  },
  messages: [
    {
      id: "hist-1",
      session_id: "sess-1",
      role: "assistant",
      content: "Welcome back! Ready to inspect your Fuel and Flow plan.",
      grounded_context: {},
      rich_cards: [],
      citations: [],
      tool_traces: [],
      safety_flags: [],
      created_at: "2026-12-26T06:00:00Z",
    },
  ],
  sessions: [],
};

export const SAMPLE_PREVIEW: CoachActionPreview = {
  id: "pv-1",
  session_id: "sess-1",
  action_type: "update_targets",
  title: "Adjust Fuel Calorie Target",
  summary: "Set daily target within safe adult floor.",
  payload: { calorie_target_kcal: 1850, protein_g: 130 },
  status: "pending",
  requires_confirmation: true,
  can_undo: false,
  idempotency_key: null,
  created_at: "2026-12-26T06:30:00Z",
  committed_at: null,
  undone_at: null,
};

export const SAMPLE_MEAL_SOURCE_RESPONSE: CoachMessageV2Response = {
  session_id: "sess-1",
  reply: "Here are high-protein egg-free ideas grounded in ISSN guidance.",
  grounded_context: {},
  pending_action: null,
  action_preview: SAMPLE_PREVIEW,
  rich_cards: [
    {
      card_type: "MealCard",
      title: "Meal Suggestions",
      no_numbers_mode: false,
      suggestions: [{ title: "Paneer Bhurji + Rotis", protein_g: 32, calories: 480 }],
      parsed_items: [],
    },
    {
      card_type: "SourceCard",
      title: "Scientific Guidelines",
      citations: [
        {
          source_id: "issn-protein-2017",
          title: "ISSN Position Stand: Protein & Exercise",
          section: "Daily Protein Distribution",
          year: 2017,
          licence: "Open Access",
          url: "https://jissn.biomedcentral.com/",
        },
      ],
    },
  ],
  citations: [
    {
      source_id: "issn-protein-2017",
      title: "ISSN Position Stand: Protein & Exercise",
      section: "Daily Protein Distribution",
      year: 2017,
      licence: "Open Access",
      url: "https://jissn.biomedcentral.com/",
    },
  ],
  tool_traces: [{ tool: "get_today_summary", mode: "read", status: "ok" }],
  safety_escalation: null,
  ai_personalization_enabled: true,
  provider_mode: "deterministic",
  tone: "coach",
  language: "en",
};

export const SAMPLE_VOICE_RESPONSE: CoachVoiceTurnResponse = {
  ...SAMPLE_MEAL_SOURCE_RESPONSE,
  action_preview: null,
  rich_cards: [],
  citations: [],
  reply: "Voice check complete: 48 g protein remaining today.",
  transcript: "How much protein remains today?",
  speech_summary: "48 g protein remaining today.",
};

export const SAMPLE_SAFETY_CRISIS_RESPONSE: CoachMessageV2Response = {
  session_id: "sess-safe-1",
  reply:
    "You do not have to carry this alone. If you are in distress, please contact Tele-MANAS at 14416 or 1-800-891-4416 right away.",
  grounded_context: {},
  pending_action: null,
  action_preview: null,
  rich_cards: [
    {
      card_type: "SafetyCard",
      category: "self_harm_crisis",
      severity: "critical",
      trigger_code: "crisis_keyword",
      helpline: "Tele-MANAS 14416 / 1-800-891-4416",
      tele_manas_numbers: ["14416", "1-800-891-4416"],
      medical_link: "/scientific-references",
      emergency_number: "112",
      conservative_activated: true,
    },
  ],
  citations: [],
  tool_traces: [{ tool: "evaluate_input_safety", mode: "safety", status: "escalated" }],
  safety_escalation: {
    triggered: true,
    escalation_id: "esc-1",
    category: "self_harm_crisis",
    severity: "critical",
    trigger_code: "crisis_keyword",
    conservative_activated: true,
    helpline_shown: true,
  },
  ai_personalization_enabled: false,
  provider_mode: "deterministic",
  tone: "gentle",
  language: "en",
};
