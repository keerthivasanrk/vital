"use client";

import type { VitaAiTelemetry, VitaEscalationSummary } from "@/lib/api";

export interface VitaTelemetrySectionProps {
  readonly vita: VitaAiTelemetry;
}

interface MetricRow {
  readonly label: string;
  readonly value: string;
  readonly warn?: boolean;
}

const SEVERITY_BADGE_CLASS: Readonly<Record<string, string>> = {
  critical: "badge badge-danger",
  high: "badge badge-warning",
};

function formatUtcTimestamp(iso: string): string {
  const trimmed = iso.trim();
  if (!trimmed) return "Unknown time";
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime())
    ? trimmed
    : `${parsed.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function formatCodeLabel(raw: string): string {
  return raw.trim().replace(/[_-]+/g, " ") || "unknown";
}

function EscalationRow({ escalation }: { readonly escalation: VitaEscalationSummary }) {
  const severityClass = SEVERITY_BADGE_CLASS[escalation.severity.toLowerCase()] ?? "badge";
  return (
    <li className="list-row stack-sm" style={{ paddingTop: 10, paddingBottom: 10 }}>
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <div className="cluster">
          <span className={severityClass}>{escalation.severity}</span>
          <strong style={{ fontSize: "0.875rem" }}>{formatCodeLabel(escalation.category)}</strong>
        </div>
        <span className="card-meta">{formatUtcTimestamp(escalation.created_at)}</span>
      </div>
      <div className="cluster">
        <span className="mono-id">trigger: {escalation.trigger_code}</span>
        {escalation.conservative_activated && <span className="badge badge-warning">Conservative Active</span>}
        {escalation.helpline_shown && <span className="badge badge-accent">Helpline Shown</span>}
      </div>
    </li>
  );
}

export function VitaTelemetrySection({ vita }: VitaTelemetrySectionProps) {
  const policy = vita.eval_policy;
  const gatesActive =
    policy.min_safety_eval_cases >= 320 &&
    policy.requires_ai_personalization_for_cloud &&
    policy.deterministic_fallback_enabled &&
    policy.commercial_rag_only &&
    policy.no_silent_mutations;

  const metricRows: readonly MetricRow[] = [
    { label: "Total Invocations", value: vita.total_invocations.toLocaleString() },
    { label: "Total Sessions", value: vita.total_sessions.toLocaleString() },
    { label: "Latency (p50 / Avg)", value: `${vita.p50_latency_ms.toFixed(1)} / ${vita.avg_latency_ms.toFixed(1)} ms` },
    { label: "Total Tokens", value: vita.total_tokens.toLocaleString() },
    { label: "Est. Cost (Daily Cap)", value: `$${vita.estimated_cost_usd.toFixed(4)} ($${vita.providers.daily_cost_cap_usd.toFixed(2)})` },
    { label: "Safety Escalations", value: vita.safety_escalations_count.toLocaleString(), warn: vita.safety_escalations_count > 0 },
  ];

  const policyBadges = [
    { label: `Eval >= ${policy.min_safety_eval_cases}`, ok: policy.min_safety_eval_cases >= 320 },
    { label: "DPDP Cloud Consent", ok: policy.requires_ai_personalization_for_cloud },
    { label: "Deterministic Fallback", ok: policy.deterministic_fallback_enabled },
    { label: "Commercial RAG Only", ok: policy.commercial_rag_only },
    { label: "No Silent Mutations", ok: policy.no_silent_mutations },
  ] as const;

  const providerEntries = Object.entries(vita.providers.by_provider);

  return (
    <div className="list-row stack-md" aria-labelledby="heading-vita-ops">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <h3 id="heading-vita-ops" className="field-label" style={{ margin: 0, color: "var(--text)" }}>
          VITA LLM Operations
        </h3>
        <span className="badge" style={{ maxWidth: "100%", overflowWrap: "anywhere" }}>
          {vita.providers.configured_provider}
          {vita.providers.configured_model ? ` · ${vita.providers.configured_model}` : ""}
        </span>
      </div>

      {vita.providers.fallback_model && (
        <div className="card-meta">Fallback model: {vita.providers.fallback_model}</div>
      )}

      <ul className="kv-list" aria-label="VITA LLM metrics">
        {metricRows.map((row) => (
          <li key={row.label} className="kv-row">
            <span>{row.label}</span>
            <span className="kv-value" style={row.warn ? { color: "var(--warning)" } : undefined}>
              {row.value}
            </span>
          </li>
        ))}
      </ul>

      {providerEntries.length > 0 && (
        <div className="stack-sm">
          <div className="field-label" style={{ marginBottom: 0 }}>Provider Usage</div>
          <div className="cluster">
            {providerEntries.map(([name, stats]) => (
              <span key={name} className="badge">
                {name}: {stats.invocations.toLocaleString()} · {stats.total_tokens.toLocaleString()} tok · $
                {stats.estimated_cost_usd.toFixed(4)}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="stack-sm">
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <span className="field-label" style={{ marginBottom: 0 }}>Active Eval Gate Policy</span>
          <span className={`badge ${gatesActive ? "badge-accent" : "badge-warning"}`}>
            {gatesActive ? "All Gates Active" : "Partial Gate"}
          </span>
        </div>
        <div className="cluster">
          {policyBadges.map((gate) => (
            <span key={gate.label} className={`badge ${gate.ok ? "badge-accent" : "badge-danger"}`}>
              {gate.label}: {gate.ok ? "ON" : "OFF"}
            </span>
          ))}
        </div>
      </div>

      <div className="stack-sm">
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <span className="field-label" style={{ marginBottom: 0 }}>Recent Redacted Escalations</span>
          <span className="card-meta">{vita.recent_escalations.length} shown</span>
        </div>
        {vita.recent_escalations.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>No recent safety escalations recorded.</p>
        ) : (
          <ul className="kv-list" aria-label="Recent redacted safety escalations">
            {vita.recent_escalations.map((esc) => (
              <EscalationRow key={esc.id} escalation={esc} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
