"use client";

import {
  formatModalityLabel,
  type FunnelMetrics,
  type RetentionMetrics,
} from "@/lib/api";

export interface RetentionFunnelsCardProps {
  readonly funnels: FunnelMetrics | null;
  readonly retention: RetentionMetrics | null;
  readonly isLoading: boolean;
}

interface FunnelStageRow {
  readonly label: string;
  readonly count: number;
  readonly pct: number;
}

function buildFunnelStages(funnels: FunnelMetrics): readonly FunnelStageRow[] {
  const reg = funnels.registered_users;
  const enrolledPct =
    reg > 0 ? Math.min(100, Math.round((funnels.coach_enrolled_users / reg) * 1000) / 10) : 0;
  return [
    { label: "Registered", count: reg, pct: reg > 0 ? 100 : 0 },
    { label: "Onboarded", count: funnels.onboarded_users, pct: funnels.onboarding_pct },
    { label: "First Meal", count: funnels.first_meal_users, pct: funnels.activation_meal_pct },
    {
      label: "First Workout",
      count: funnels.first_workout_users,
      pct: funnels.activation_workout_pct,
    },
    { label: "Coach Enrolled", count: funnels.coach_enrolled_users, pct: enrolledPct },
    { label: "Paid", count: funnels.paid_users, pct: funnels.paid_conversion_pct },
  ];
}

export function RetentionFunnelsCard({
  funnels,
  retention,
  isLoading,
}: RetentionFunnelsCardProps) {
  const modalityEntries = retention ? Object.entries(retention.modality_breakdown) : [];

  return (
    <section className="card stack-md" aria-labelledby="heading-retention-funnels">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-retention-funnels" className="section-title">
          Activation Funnel &amp; Cohort Retention
        </h2>
        {funnels && (
          <span className="badge badge-accent">
            {funnels.registered_users.toLocaleString()} Registered
          </span>
        )}
      </div>

      {isLoading && (!funnels || !retention) ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading activation funnel and cohort retention...
        </p>
      ) : !funnels || !retention ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Funnel and retention metrics unavailable.
        </p>
      ) : (
        <>
          <div className="stack-sm" aria-label="Activation and conversion funnel">
            <div className="field-label" style={{ marginBottom: 0 }}>
              Activation Funnel (Registered &rarr; Paid)
            </div>
            {buildFunnelStages(funnels).map((stage) => {
              const clamped = Math.min(100, Math.max(0, stage.pct));
              return (
                <div key={stage.label} className="stack-sm" style={{ gap: 4 }}>
                  <div className="cluster" style={{ justifyContent: "space-between" }}>
                    <span style={{ fontSize: "0.875rem", fontWeight: 600 }}>{stage.label}</span>
                    <span className="card-meta">
                      {stage.count.toLocaleString()} ({clamped.toFixed(1)}%)
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${stage.label} funnel completion`}
                    aria-valuenow={Math.round(clamped)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{
                      width: "100%",
                      height: 8,
                      borderRadius: 999,
                      background: "var(--surface-elevated)",
                      border: "1px solid var(--border)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${clamped}%`,
                        height: "100%",
                        background: "var(--accent)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <ul className="kv-list" aria-label="Cohort retention metrics">
            <li className="kv-row">
              <span>D1 Cohort Retention</span>
              <span className="kv-value">
                {retention.d1_pct.toFixed(1)}% ({retention.d1_cohort_size.toLocaleString()} cohort)
              </span>
            </li>
            <li className="kv-row">
              <span>D7 Cohort Retention</span>
              <span className="kv-value">
                {retention.d7_pct.toFixed(1)}% ({retention.d7_cohort_size.toLocaleString()} cohort)
              </span>
            </li>
            <li className="kv-row">
              <span>D30 Cohort Retention</span>
              <span className="kv-value">
                {retention.d30_pct.toFixed(1)}% ({retention.d30_cohort_size.toLocaleString()} cohort)
              </span>
            </li>
          </ul>

          <div className="stack-sm">
            <div className="field-label" style={{ marginBottom: 0 }}>
              Active Modality Breakdown
            </div>
            {modalityEntries.length === 0 ? (
              <p className="card-meta" style={{ margin: 0 }}>
                No user modality breakdown recorded yet.
              </p>
            ) : (
              <div className="cluster" aria-label="Modality distribution badges">
                {modalityEntries.map(([modality, count]) => (
                  <span key={modality} className="badge">
                    {formatModalityLabel(modality)}: {count.toLocaleString()}
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
