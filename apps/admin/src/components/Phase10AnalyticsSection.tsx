"use client";

import type { UseAdminPhase10Result } from "@/hooks/useAdminPhase10";
import {
  formatRolloutChannelLabel,
  formatRolloutStatusLabel,
  isRolloutBreachingBudget,
} from "@/lib/api";
import { AnalyticsKpiCard } from "./AnalyticsKpiCard";
import { GuardrailRatesCard } from "./GuardrailRatesCard";
import { RetentionFunnelsCard } from "./RetentionFunnelsCard";

export interface Phase10AnalyticsSectionProps {
  readonly isAdmin: boolean;
  readonly isLoading: boolean;
  readonly pendingKey: string | null;
  readonly phase10: UseAdminPhase10Result;
}

export function Phase10AnalyticsSection({
  isAdmin,
  isLoading,
  pendingKey,
  phase10,
}: Phase10AnalyticsSectionProps) {
  if (!isAdmin) {
    return null;
  }

  const effectiveLoading = isLoading || phase10.isLoadingPhase10;
  const dash = phase10.analyticsDashboard;
  const lastRollout = phase10.lastEvaluatedRollout;
  const lastHalted =
    lastRollout !== null &&
    (lastRollout.status === "halted" ||
      (dash !== null && isRolloutBreachingBudget(lastRollout, dash.budgets)));

  return (
    <section
      aria-label="Launch Analytics, Activation Funnels, Cohort Retention, and Staged Rollout Gate"
      className="stack-md"
      style={{ marginTop: 16 }}
    >
      {phase10.phase10Error && (
        <div className="card alert-error" role="alert" style={{ marginBottom: 0 }}>
          <span className="alert-title">Launch Analytics Error:</span>
          <span>{phase10.phase10Error}</span>
        </div>
      )}

      {lastRollout && (
        <div
          className="card"
          role="status"
          style={{
            marginBottom: 0,
            borderColor: lastHalted ? "var(--danger-text)" : "var(--accent)",
          }}
        >
          <span className="alert-title">
            Rollout v{lastRollout.version} ({formatRolloutChannelLabel(lastRollout.channel)}):
          </span>
          <span>
            {lastHalted ? "Halted" : formatRolloutStatusLabel(lastRollout.status)} at{" "}
            {lastRollout.rollout_pct}%
            {lastRollout.halt_reason ? ` — ${lastRollout.halt_reason}` : ""}
          </span>
        </div>
      )}

      <AnalyticsKpiCard
        northStar={dash?.north_star ?? null}
        guardrails={dash?.guardrails ?? null}
        budgets={dash?.budgets ?? null}
        isLoading={effectiveLoading}
      />

      <div className="moderation-grid" style={{ marginTop: 0 }}>
        <RetentionFunnelsCard
          funnels={dash?.funnels ?? null}
          retention={dash?.retention ?? null}
          isLoading={effectiveLoading}
        />

        <GuardrailRatesCard
          guardrails={dash?.guardrails ?? null}
          budgets={dash?.budgets ?? null}
          rollouts={dash?.rollouts ?? []}
          pendingKey={pendingKey}
          isLoading={effectiveLoading}
          onEvaluateRollout={phase10.handleEvaluateRollout}
        />
      </div>
    </section>
  );
}
