"use client";

import type {
  GuardrailMetrics,
  LaunchBudgetMetrics,
  NorthStarMetrics,
} from "@/lib/api";

export interface AnalyticsKpiCardProps {
  readonly northStar: NorthStarMetrics | null;
  readonly guardrails: GuardrailMetrics | null;
  readonly budgets: LaunchBudgetMetrics | null;
  readonly isLoading: boolean;
}

export function AnalyticsKpiCard({
  northStar,
  guardrails,
  budgets,
  isLoading,
}: AnalyticsKpiCardProps) {
  return (
    <section className="card stack-md" aria-labelledby="heading-phase10-kpis">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h2 id="heading-phase10-kpis" className="section-title">
            Phase 10 Launch KPIs &amp; Stability Budgets
          </h2>
          <p className="card-meta" style={{ margin: "2px 0 0" }}>
            North Star Weekly Healthy Days · Pseudonymous Product Telemetry · Launch SLAs
          </p>
        </div>
        {budgets && (
          <span
            className={`badge ${
              budgets.staged_rollout_gate_enabled ? "badge-accent" : "badge-warning"
            }`}
          >
            {budgets.staged_rollout_gate_enabled ? "Rollout Gate Active" : "Gate Bypassed"}
          </span>
        )}
      </div>

      {isLoading && !northStar ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading Phase 10 launch telemetry and KPIs...
        </p>
      ) : !northStar || !guardrails || !budgets ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Analytics KPI telemetry unavailable.
        </p>
      ) : (
        <>
          <div className="grid-kpi" style={{ marginBottom: 0 }}>
            <div className="preview-box">
              <div className="kpi-label">Weekly Healthy Days (North Star)</div>
              <div className="kpi-value">{northStar.weekly_healthy_days_avg.toFixed(2)}</div>
              <div className="card-meta">Avg healthy days per active user (7d)</div>
            </div>

            <div className="preview-box">
              <div className="kpi-label">Active Healthy Users (7d)</div>
              <div className="kpi-value">
                {northStar.active_healthy_users_7d.toLocaleString()}
              </div>
              <div className="card-meta">
                {northStar.total_healthy_days_7d.toLocaleString()} total healthy days logged
              </div>
            </div>

            <div className="preview-box">
              <div className="kpi-label">AI Cost / Active User</div>
              <div className="kpi-value">
                ${guardrails.ai_cost_per_active_user_usd.toFixed(4)}
              </div>
              <div className="card-meta">Estimated VITA LLM spend per active user</div>
            </div>
          </div>

          <ul className="kv-list" aria-label="Configured launch stability budgets">
            <li className="kv-row">
              <span>Crash-Free Rollout Halt Threshold</span>
              <span className="kv-value">
                &ge; {budgets.launch_crash_free_halt_pct.toFixed(1)}%
              </span>
            </li>
            <li className="kv-row">
              <span>API p95 Read Latency Budget</span>
              <span className="kv-value">&lt; {budgets.api_p95_read_budget_ms} ms</span>
            </li>
            <li className="kv-row">
              <span>API p95 Write Latency Budget</span>
              <span className="kv-value">&lt; {budgets.api_p95_write_budget_ms} ms</span>
            </li>
            <li className="kv-row">
              <span>Pseudonymous Telemetry Retention</span>
              <span className="kv-value">{budgets.telemetry_retention_days}d retention</span>
            </li>
          </ul>
        </>
      )}
    </section>
  );
}
