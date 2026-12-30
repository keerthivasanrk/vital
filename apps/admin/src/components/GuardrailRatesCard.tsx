"use client";

import { useState, type FormEvent } from "react";
import {
  DEFAULT_LAUNCH_BUDGETS,
  ROLLOUT_CHANNEL_OPTIONS,
  formatRolloutChannelLabel,
  type GuardrailMetrics,
  type LaunchBudgetMetrics,
  type ReleaseRolloutItem,
  type RolloutEvaluatePayload,
} from "@/lib/api";
import { RolloutHistoryPanel } from "./RolloutHistoryPanel";

export interface GuardrailRatesCardProps {
  readonly guardrails: GuardrailMetrics | null;
  readonly budgets: LaunchBudgetMetrics | null;
  readonly rollouts: readonly ReleaseRolloutItem[];
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onEvaluateRollout: (payload: RolloutEvaluatePayload) => Promise<ReleaseRolloutItem | null>;
}

export function GuardrailRatesCard({
  guardrails,
  budgets,
  rollouts,
  pendingKey,
  isLoading,
  onEvaluateRollout,
}: GuardrailRatesCardProps) {
  const [version, setVersion] = useState("1.0.0");
  const [channel, setChannel] = useState<string>("production");
  const [rolloutPct, setRolloutPct] = useState("25");
  const [crashFreePct, setCrashFreePct] = useState("99.8");
  const [p95ReadMs, setP95ReadMs] = useState("180");
  const [p95WriteMs, setP95WriteMs] = useState("260");
  const [formError, setFormError] = useState<string | null>(null);

  const activeBudgets = budgets ?? DEFAULT_LAUNCH_BUDGETS;
  const isEvaluating = pendingKey === "rolloutEvaluate";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanVersion = version.trim();
    const pctNum = Number(rolloutPct);
    const crashNum = Number(crashFreePct);
    const readNum = Number(p95ReadMs);
    const writeNum = Number(p95WriteMs);

    if (!cleanVersion) {
      setFormError("Enter a release version (e.g. 1.0.0).");
      return;
    }
    if (!Number.isFinite(pctNum) || pctNum < 0 || pctNum > 100) {
      setFormError("Rollout percentage must be between 0 and 100.");
      return;
    }
    if (!Number.isFinite(crashNum) || crashNum < 0 || crashNum > 100) {
      setFormError("Crash-free rate must be between 0 and 100.");
      return;
    }
    if (!Number.isFinite(readNum) || readNum < 0 || !Number.isFinite(writeNum) || writeNum < 0) {
      setFormError("p95 read and write latencies must be zero or positive numbers.");
      return;
    }
    setFormError(null);
    await onEvaluateRollout({
      version: cleanVersion,
      channel,
      rollout_pct: Math.round(pctNum),
      crash_free_rate_pct: crashNum,
      p95_read_ms: readNum,
      p95_write_ms: writeNum,
    });
  }

  return (
    <section className="card stack-md" aria-labelledby="heading-guardrails-rollouts">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-guardrails-rollouts" className="section-title">
          Ethical Guardrails &amp; Staged Rollout Gate
        </h2>
        <span className="badge">
          {rollouts.length} Rollout{rollouts.length === 1 ? "" : "s"}
        </span>
      </div>

      {isLoading && !guardrails ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading ethical guardrails and rollout history...
        </p>
      ) : guardrails ? (
        <>
          <ul className="kv-list" aria-label="Ethical and safety guardrails">
            <li className="kv-row">
              <span>Notification Opt-Out Rate</span>
              <span className="kv-value">
                {guardrails.notification_opt_out_rate_pct.toFixed(2)}%
              </span>
            </li>
            <li className="kv-row">
              <span>Moderation Report Rate</span>
              <span className="kv-value">{guardrails.moderation_report_rate_pct.toFixed(2)}%</span>
            </li>
            <li className="kv-row">
              <span>Enrollment Refund Rate</span>
              <span className="kv-value">{guardrails.enrollment_refund_rate_pct.toFixed(2)}%</span>
            </li>
            <li className="kv-row">
              <span>Safety Escalations</span>
              <span
                className="kv-value"
                style={
                  guardrails.safety_escalations_total > 0
                    ? { color: "var(--warning)" }
                    : undefined
                }
              >
                {guardrails.safety_escalations_total.toLocaleString()}
              </span>
            </li>
          </ul>

          <div className="preview-box stack-sm" aria-label="Opt-in Wellbeing Pulse summary">
            <div className="cluster" style={{ justifyContent: "space-between" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Wellbeing Pulse (Opt-In Calmness &amp; Energy)
              </span>
              <span className="badge">
                {guardrails.wellbeing_pulse_count.toLocaleString()} check-ins
              </span>
            </div>
            <div className="card-meta">
              Avg Energy: <strong>{guardrails.wellbeing_avg_energy.toFixed(2)} / 5</strong> · Avg
              Calmness: <strong>{guardrails.wellbeing_avg_calmness.toFixed(2)} / 5</strong>
            </div>
          </div>
        </>
      ) : (
        <p className="card-meta" style={{ margin: 0 }}>
          Guardrail metrics unavailable.
        </p>
      )}

      <form onSubmit={handleSubmit} className="preview-box stack-sm" aria-label="Staged Rollout Evaluator">
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <span className="field-label" style={{ marginBottom: 0 }}>
            Staged Rollout Evaluator
          </span>
          <span className="card-meta">
            Halts if crash-free &lt; {activeBudgets.launch_crash_free_halt_pct.toFixed(1)}% or p95 &gt;{" "}
            {activeBudgets.api_p95_read_budget_ms}/{activeBudgets.api_p95_write_budget_ms} ms
          </span>
        </div>

        <div className="grid-kpi" style={{ marginBottom: 0, gap: 10 }}>
          <div>
            <label className="field-label" htmlFor="rollout-version">Version</label>
            <input id="rollout-version" type="text" maxLength={32} className="input" value={version} onChange={(e) => setVersion(e.target.value)} disabled={isEvaluating} />
          </div>
          <div>
            <label className="field-label" htmlFor="rollout-channel">Channel</label>
            <select id="rollout-channel" className="input" value={channel} onChange={(e) => setChannel(e.target.value)} disabled={isEvaluating}>
              {ROLLOUT_CHANNEL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{formatRolloutChannelLabel(opt)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="rollout-pct">Rollout %</label>
            <input id="rollout-pct" type="number" min={0} max={100} step={1} className="input" value={rolloutPct} onChange={(e) => setRolloutPct(e.target.value)} disabled={isEvaluating} />
          </div>
          <div>
            <label className="field-label" htmlFor="rollout-crash-free">Crash-Free %</label>
            <input id="rollout-crash-free" type="number" min={0} max={100} step={0.01} className="input" value={crashFreePct} onChange={(e) => setCrashFreePct(e.target.value)} disabled={isEvaluating} />
          </div>
          <div>
            <label className="field-label" htmlFor="rollout-p95-read">p95 Read (ms)</label>
            <input id="rollout-p95-read" type="number" min={0} step={0.1} className="input" value={p95ReadMs} onChange={(e) => setP95ReadMs(e.target.value)} disabled={isEvaluating} />
          </div>
          <div>
            <label className="field-label" htmlFor="rollout-p95-write">p95 Write (ms)</label>
            <input id="rollout-p95-write" type="number" min={0} step={0.1} className="input" value={p95WriteMs} onChange={(e) => setP95WriteMs(e.target.value)} disabled={isEvaluating} />
          </div>
        </div>

        {formError && (
          <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem" }}>
            {formError}
          </div>
        )}

        <button type="submit" className="btn btn-primary" disabled={isEvaluating || isLoading}>
          {isEvaluating ? "Evaluating Rollout..." : "Evaluate Rollout Gate"}
        </button>
      </form>

      <RolloutHistoryPanel rollouts={rollouts} budgets={activeBudgets} />
    </section>
  );
}
