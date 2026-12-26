import { isRecord } from "./problem";

export interface VitaEscalationSummary {
  readonly id: string;
  readonly category: string;
  readonly severity: string;
  readonly trigger_code: string;
  readonly conservative_activated: boolean;
  readonly helpline_shown: boolean;
  readonly created_at: string;
}

export interface VitaProviderUsage {
  readonly invocations: number;
  readonly total_tokens: number;
  readonly estimated_cost_usd: number;
}

export interface VitaProvidersSummary {
  readonly configured_provider: string;
  readonly configured_model: string;
  readonly fallback_model: string;
  readonly daily_cost_cap_usd: number;
  readonly by_provider: Readonly<Record<string, VitaProviderUsage>>;
}

export interface VitaEvalPolicy {
  readonly min_safety_eval_cases: number;
  readonly requires_ai_personalization_for_cloud: boolean;
  readonly deterministic_fallback_enabled: boolean;
  readonly commercial_rag_only: boolean;
  readonly no_silent_mutations: boolean;
}

export interface VitaAiTelemetry {
  readonly total_invocations: number;
  readonly total_sessions: number;
  readonly avg_latency_ms: number;
  readonly p50_latency_ms: number;
  readonly total_tokens: number;
  readonly estimated_cost_usd: number;
  readonly safety_escalations_count: number;
  readonly recent_escalations: readonly VitaEscalationSummary[];
  readonly providers: VitaProvidersSummary;
  readonly eval_policy: VitaEvalPolicy;
}

function readObj(obj: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = obj[key];
  return isRecord(value) ? value : {};
}

function readStr(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const value = obj[key];
  return typeof value === "string" ? value : fallback;
}

function readNum(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const value = obj[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const value = obj[key];
  return typeof value === "boolean" ? value : fallback;
}

function parseRecentEscalations(raw: unknown): readonly VitaEscalationSummary[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: VitaEscalationSummary[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = readStr(entry, "id").trim();
    if (!id) {
      continue;
    }
    items.push({
      id,
      category: readStr(entry, "category", "unknown"),
      severity: readStr(entry, "severity", "medium"),
      trigger_code: readStr(entry, "trigger_code", "unknown"),
      conservative_activated: readBool(entry, "conservative_activated", false),
      helpline_shown: readBool(entry, "helpline_shown", false),
      created_at: readStr(entry, "created_at"),
    });
  }
  return items;
}

function parseByProvider(raw: unknown): Readonly<Record<string, VitaProviderUsage>> {
  if (!isRecord(raw)) {
    return {};
  }
  const result: Record<string, VitaProviderUsage> = {};
  for (const [provider, stats] of Object.entries(raw)) {
    if (!isRecord(stats)) {
      continue;
    }
    result[provider] = {
      invocations: readNum(stats, "invocations"),
      total_tokens: readNum(stats, "total_tokens"),
      estimated_cost_usd: readNum(stats, "estimated_cost_usd"),
    };
  }
  return result;
}

function parseEvalPolicy(raw: Record<string, unknown>): VitaEvalPolicy {
  return {
    min_safety_eval_cases: readNum(raw, "min_safety_eval_cases"),
    requires_ai_personalization_for_cloud: readBool(raw, "requires_ai_personalization_for_cloud"),
    deterministic_fallback_enabled: readBool(raw, "deterministic_fallback_enabled"),
    commercial_rag_only: readBool(raw, "commercial_rag_only"),
    no_silent_mutations: readBool(raw, "no_silent_mutations"),
  };
}

export function parseVitaAiTelemetry(raw: unknown): VitaAiTelemetry {
  const src = isRecord(raw) ? raw : {};
  const providers = readObj(src, "providers");

  return {
    total_invocations: readNum(src, "total_invocations"),
    total_sessions: readNum(src, "total_sessions"),
    avg_latency_ms: readNum(src, "avg_latency_ms"),
    p50_latency_ms: readNum(src, "p50_latency_ms"),
    total_tokens: readNum(src, "total_tokens"),
    estimated_cost_usd: readNum(src, "estimated_cost_usd"),
    safety_escalations_count: readNum(src, "safety_escalations_count"),
    recent_escalations: parseRecentEscalations(src.recent_escalations),
    providers: {
      configured_provider: readStr(providers, "configured_provider", "deterministic"),
      configured_model: readStr(providers, "configured_model"),
      fallback_model: readStr(providers, "fallback_model"),
      daily_cost_cap_usd: readNum(providers, "daily_cost_cap_usd"),
      by_provider: parseByProvider(providers.by_provider),
    },
    eval_policy: parseEvalPolicy(readObj(src, "eval_policy")),
  };
}
