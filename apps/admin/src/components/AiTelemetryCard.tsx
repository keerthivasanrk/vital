"use client";

import type { AIMetrics } from "@/lib/api";
import { VitaTelemetrySection } from "./VitaTelemetrySection";

export interface AiTelemetryCardProps {
  readonly aiMetrics: AIMetrics | null;
  readonly isLoading: boolean;
}

export function AiTelemetryCard({ aiMetrics, isLoading }: AiTelemetryCardProps) {
  return (
    <section className="card" aria-labelledby="heading-ai-telemetry">
      <div className="card-header">
        <h2 id="heading-ai-telemetry" className="section-title">
          AI Verification Telemetry
        </h2>
        <span className="card-meta">Live</span>
      </div>

      {isLoading && !aiMetrics ? (
        <p className="card-meta">Loading AI metrics...</p>
      ) : aiMetrics ? (
        <div className="stack-md">
          <ul className="kv-list" aria-label="Verification AI metrics">
            <li className="kv-row">
              <span>Total Submissions</span>
              <span className="kv-value">
                {aiMetrics.verification.total_submissions.toLocaleString()}
              </span>
            </li>
            <li className="kv-row">
              <span>Accepted</span>
              <span className="kv-value">
                {aiMetrics.verification.accepted.toLocaleString()}
              </span>
            </li>
            <li className="kv-row">
              <span>Review Required</span>
              <span className="kv-value" style={{ color: "var(--warning)" }}>
                {aiMetrics.verification.review_required.toLocaleString()}
              </span>
            </li>
            <li className="kv-row">
              <span>Average AI Confidence</span>
              <span className="kv-value">
                {aiMetrics.verification.avg_ai_confidence.toFixed(3)}
              </span>
            </li>
          </ul>

          {aiMetrics.vita ? (
            <VitaTelemetrySection vita={aiMetrics.vita} />
          ) : (
            <p className="card-meta" style={{ margin: 0 }}>
              VITA LLM telemetry unavailable.
            </p>
          )}
        </div>
      ) : (
        <p className="card-meta">No telemetry loaded.</p>
      )}
    </section>
  );
}
