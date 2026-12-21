"use client";

import type { FeatureFlagItem } from "@/lib/api";

export interface FeatureFlagsCardProps {
  readonly flags: readonly FeatureFlagItem[];
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onToggleFlag: (key: string, nextEnabled: boolean, description: string) => Promise<void>;
}

export function FeatureFlagsCard({
  flags,
  pendingKey,
  isLoading,
  onToggleFlag,
}: FeatureFlagsCardProps) {
  return (
    <section className="card" aria-labelledby="heading-feature-flags">
      <div className="card-header">
        <h2 id="heading-feature-flags" className="section-title">
          Feature Flags Kill-Switch
        </h2>
        <span className="card-meta">{flags.length} flags</span>
      </div>

      {isLoading && flags.length === 0 ? (
        <p className="card-meta">Loading feature flags...</p>
      ) : flags.length === 0 ? (
        <p className="card-meta">No feature flags registered.</p>
      ) : (
        flags.map((flag) => {
          const isUpdating = pendingKey === `flag:${flag.key}`;
          return (
            <div key={flag.key} className="list-row cluster" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div className="stack-sm" style={{ flex: "1 1 200px", gap: 4 }}>
                <div className="cluster">
                  <strong className="mono-id" style={{ color: "var(--text)", fontSize: "0.875rem" }}>
                    {flag.key}
                  </strong>
                  <span className={`badge ${flag.enabled ? "badge-accent" : "badge-danger"}`}>
                    {flag.enabled ? "ENABLED" : "DISABLED"}
                  </span>
                </div>
                <span className="card-meta">{flag.description}</span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={flag.enabled}
                aria-label={`Toggle feature flag ${flag.key}`}
                className={`btn switch-btn ${flag.enabled ? "btn-primary" : "btn-danger"}`}
                disabled={isUpdating}
                onClick={() => void onToggleFlag(flag.key, !flag.enabled, flag.description)}
              >
                {isUpdating ? "Updating..." : flag.enabled ? "Turn Off" : "Turn On"}
              </button>
            </div>
          );
        })
      )}
    </section>
  );
}
