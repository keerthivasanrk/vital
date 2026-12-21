"use client";

import type { AIMetrics } from "@/lib/api";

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
        <ul className="kv-list">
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
      ) : (
        <p className="card-meta">No telemetry loaded.</p>
      )}
    </section>
  );
}
