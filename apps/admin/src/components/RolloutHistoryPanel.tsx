"use client";

import {
  describeRolloutBudgetBreach,
  formatRolloutChannelLabel,
  formatRolloutStatusLabel,
  isRolloutBreachingBudget,
  rolloutStatusBadgeClass,
  type LaunchBudgetMetrics,
  type ReleaseRolloutItem,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";

export interface RolloutHistoryPanelProps {
  readonly rollouts: readonly ReleaseRolloutItem[];
  readonly budgets: LaunchBudgetMetrics;
}

export function RolloutHistoryPanel({ rollouts, budgets }: RolloutHistoryPanelProps) {
  return (
    <div className="stack-sm" aria-label="Recent rollout history">
      <div className="field-label" style={{ marginBottom: 0 }}>
        Recent Staged Rollout History
      </div>
      {rollouts.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          No staged rollouts evaluated yet.
        </p>
      ) : (
        rollouts.map((item) => {
          const breaching = isRolloutBreachingBudget(item, budgets);
          const isHalted = item.status === "halted" || breaching;
          const breachMessage = describeRolloutBudgetBreach(item, budgets);
          return (
            <article key={item.id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <div className="cluster">
                  <strong>v{item.version}</strong>
                  <span className="badge">{formatRolloutChannelLabel(item.channel)}</span>
                  <span className="badge">{item.rollout_pct}%</span>
                </div>
                <span className={rolloutStatusBadgeClass(item.status, breaching)}>
                  {isHalted ? "Halted" : formatRolloutStatusLabel(item.status)}
                </span>
              </div>
              <div className="card-meta">
                Crash-Free {item.crash_free_rate_pct.toFixed(2)}% · p95 Read{" "}
                {item.p95_read_ms.toFixed(1)} ms · p95 Write {item.p95_write_ms.toFixed(1)} ms ·{" "}
                {formatUtcTimestamp(item.updated_at ?? item.created_at)}
              </div>
              {breachMessage && (
                <div
                  role="status"
                  className="preview-box"
                  style={{
                    borderColor:
                      item.status === "halted" ? "var(--danger-text)" : "var(--warning)",
                    color: item.status === "halted" ? "var(--danger-text)" : "var(--warning)",
                    fontSize: "0.8125rem",
                  }}
                >
                  <strong>Halt Reason:</strong> {breachMessage}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
