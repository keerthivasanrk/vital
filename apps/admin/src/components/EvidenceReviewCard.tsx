"use client";

import { useState } from "react";
import { resolveMediaUrl, type EvidenceDetail, type EvidenceReviewItem } from "@/lib/api";

export interface EvidenceReviewCardProps {
  readonly reviews: readonly EvidenceReviewItem[];
  readonly detailsById: Readonly<Record<string, EvidenceDetail>>;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onLoadPreview: (evidenceId: string) => Promise<void>;
  readonly onDecide: (
    evidenceId: string,
    decision: "evidence_accepted" | "rejected",
    reason: string
  ) => Promise<void>;
}

function formatQualitySummary(item: EvidenceReviewItem): string {
  const parts: string[] = [];
  if (item.quality_metrics.quality_ok !== undefined) {
    parts.push(`Quality: ${item.quality_metrics.quality_ok ? "ok" : "flagged"}`);
  }
  if (item.quality_metrics.failure_reason) {
    parts.push(`Reason: ${item.quality_metrics.failure_reason}`);
  }
  if (typeof item.quality_metrics.mean_brightness === "number") {
    parts.push(`Brightness: ${item.quality_metrics.mean_brightness.toFixed(1)}`);
  }
  if (typeof item.quality_metrics.laplacian_variance === "number") {
    parts.push(`Sharpness: ${item.quality_metrics.laplacian_variance.toFixed(1)}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No automated quality metrics attached";
}

export function EvidenceReviewCard({
  reviews,
  detailsById,
  pendingKey,
  isLoading,
  onLoadPreview,
  onDecide,
}: EvidenceReviewCardProps) {
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<Record<string, string>>({});

  async function submitDecision(
    evidenceId: string,
    decision: "evidence_accepted" | "rejected"
  ) {
    const trimmed = (rationales[evidenceId] ?? "").trim();
    if (trimmed.length < 3) {
      setValidationError((prev) => ({
        ...prev,
        [evidenceId]: "Enter a reviewer rationale (minimum 3 characters) before submitting.",
      }));
      return;
    }
    setValidationError((prev) => {
      const next = { ...prev };
      delete next[evidenceId];
      return next;
    });
    await onDecide(evidenceId, decision, trimmed);
    setRationales((prev) => {
      const next = { ...prev };
      delete next[evidenceId];
      return next;
    });
  }

  return (
    <section className="card" aria-labelledby="heading-evidence-queue">
      <div className="card-header">
        <h2 id="heading-evidence-queue" className="section-title">
          Camera Evidence Review Queue
        </h2>
        <span className="card-meta">{reviews.length} pending</span>
      </div>

      {isLoading && reviews.length === 0 ? (
        <p className="card-meta">Loading review queue...</p>
      ) : reviews.length === 0 ? (
        <p className="card-meta">No camera evidence pending manual review.</p>
      ) : (
        reviews.map((item) => {
          const detail = detailsById[item.evidence_id];
          const rawSignedUrl = detail?.signed_media_url ?? item.signed_media_url;
          const previewUrl = resolveMediaUrl(rawSignedUrl);
          const isAccepting = pendingKey === `review:${item.evidence_id}:evidence_accepted`;
          const isRejecting = pendingKey === `review:${item.evidence_id}:rejected`;
          const isLoadingPreview = pendingKey === `preview:${item.evidence_id}`;
          const rowBusy = isAccepting || isRejecting;
          const inputId = `rationale-${item.evidence_id}`;
          const reasonValue = rationales[item.evidence_id] ?? "";
          const fieldErr = validationError[item.evidence_id];

          return (
            <article key={item.evidence_id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <strong>{item.activity_type}</strong>
                <span className="card-meta">Confidence: {item.ai_confidence.toFixed(2)}</span>
              </div>

              <div className="cluster">
                <span className={`badge ${item.is_demo ? "badge-warning" : "badge-accent"}`}>
                  {item.is_demo ? "Demo Evidence" : "Live Provider"} · {item.provider_name}
                </span>
                <span className="badge">{item.status}</span>
              </div>

              <div className="card-meta">{formatQualitySummary(item)}</div>
              <div className="mono-id">Evidence ID: {item.evidence_id}</div>

              {detail && detail.detected_objects.length > 0 && (
                <div className="card-meta">
                  Detected: {detail.detected_objects.join(", ")}
                </div>
              )}

              <div className="cluster">
                {previewUrl ? (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                  >
                    Open Signed Evidence Preview
                  </a>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void onLoadPreview(item.evidence_id)}
                    disabled={isLoadingPreview || rowBusy}
                  >
                    {isLoadingPreview ? "Loading Preview..." : "Load Signed Preview"}
                  </button>
                )}
              </div>

              <div>
                <label className="field-label" htmlFor={inputId}>
                  Reviewer rationale
                </label>
                <input
                  id={inputId}
                  aria-label={`Reviewer rationale for ${item.evidence_id}`}
                  type="text"
                  maxLength={500}
                  className="input"
                  placeholder="State verification observation (min 3 chars)"
                  value={reasonValue}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setRationales((prev) => ({ ...prev, [item.evidence_id]: nextVal }));
                    if (fieldErr && nextVal.trim().length >= 3) {
                      setValidationError((prev) => {
                        const next = { ...prev };
                        delete next[item.evidence_id];
                        return next;
                      });
                    }
                  }}
                  disabled={rowBusy}
                />
                {fieldErr && (
                  <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem", marginTop: 4 }}>
                    {fieldErr}
                  </div>
                )}
              </div>

              <div className="cluster">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={rowBusy}
                  onClick={() => void submitDecision(item.evidence_id, "evidence_accepted")}
                >
                  {isAccepting ? "Accepting..." : "Accept"}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={rowBusy}
                  onClick={() => void submitDecision(item.evidence_id, "rejected")}
                >
                  {isRejecting ? "Rejecting..." : "Reject"}
                </button>
              </div>
            </article>
          );
        })
      )}
    </section>
  );
}
