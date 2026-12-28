"use client";

import { useState } from "react";
import {
  FRAUD_SIGNAL_TYPES,
  maskRef,
  type FraudSignalFilter,
  type FraudSignalTypeFilter,
  type VerificationFraudSignalItem,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";

export interface FraudSignalsCardProps {
  readonly signals: readonly VerificationFraudSignalItem[];
  readonly total: number;
  readonly openCount: number;
  readonly ackFilter: FraudSignalFilter;
  readonly typeFilter: FraudSignalTypeFilter;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onChangeAckFilter: (next: FraudSignalFilter) => void;
  readonly onChangeTypeFilter: (next: FraudSignalTypeFilter) => void;
  readonly onAcknowledge: (signalId: string, note: string) => Promise<boolean>;
}

const ACK_FILTERS: ReadonlyArray<{ readonly value: FraudSignalFilter; readonly label: string }> = [
  { value: "open", label: "Open" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "all", label: "All" },
];

const SIGNAL_LABELS: Readonly<Record<string, string>> = {
  cross_user_duplicate_hash: "Cross-User Duplicate Hash",
  velocity_burst: "Velocity Burst",
  implausible_velocity: "Implausible Velocity / Sensor",
  screenshot_suspected: "Screenshot / Editor Suspected",
};

function severityBadgeClass(severity: string): string {
  const norm = severity.trim().toLowerCase();
  if (norm === "high" || norm === "critical") return "badge badge-danger";
  if (norm === "medium") return "badge badge-warning";
  return "badge";
}

function formatSignalLabel(signalType: string): string {
  return (
    SIGNAL_LABELS[signalType] ??
    (signalType.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Fraud Signal")
  );
}

function summarizeFraudDetails(details: Readonly<Record<string, unknown>>): string {
  const parts: string[] = [];
  if (typeof details.matched_evidence_id === "string") {
    parts.push(`Matched evidence: ${maskRef(details.matched_evidence_id)}`);
  }
  if (typeof details.hamming_distance === "number") {
    parts.push(`Hamming dist: ${details.hamming_distance}`);
  }
  if (typeof details.recent_count === "number") {
    parts.push(
      `${details.recent_count} submissions / ${String(details.window_minutes ?? "?")}m (cap ${String(details.max_count ?? "?")})`
    );
  }
  if (typeof details.speed_kmh === "number") {
    parts.push(`Speed: ${details.speed_kmh} km/h`);
  }
  if (typeof details.field === "string") {
    parts.push(`Field: ${details.field}=${String(details.value ?? "")}`);
  }
  if (Array.isArray(details.matched_markers) && details.matched_markers.length > 0) {
    parts.push(`Markers: ${details.matched_markers.map(String).join(", ")}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "Automated anti-cheat anomaly queued for review";
}

function FraudSignalRow({
  signal,
  pendingKey,
  onAcknowledge,
}: {
  readonly signal: VerificationFraudSignalItem;
  readonly pendingKey: string | null;
  readonly onAcknowledge: (signalId: string, note: string) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const isAcking = pendingKey === `fraudAck:${signal.id}`;
  const inputId = `fraud-ack-note-${signal.id}`;

  async function handleAck() {
    const ok = await onAcknowledge(signal.id, note.trim());
    if (ok) setNote("");
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <div className="cluster">
          <strong>{formatSignalLabel(signal.signal_type)}</strong>
          <span className={severityBadgeClass(signal.severity)}>{signal.severity}</span>
        </div>
        <span className={`badge ${signal.acknowledged ? "badge-accent" : "badge-warning"}`}>
          {signal.acknowledged ? "Acknowledged" : "Open Alert"}
        </span>
      </div>

      <div className="preview-box stack-sm">
        <div className="mono-id">{signal.signal_type}</div>
        <div style={{ fontSize: "0.875rem" }}>{summarizeFraudDetails(signal.details)}</div>
      </div>

      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <span className="mono-id">
          User: {maskRef(signal.user_id)} · Evidence: {maskRef(signal.evidence_id)}
        </span>
        <span className="card-meta">{formatUtcTimestamp(signal.created_at)}</span>
      </div>

      {signal.acknowledged ? (
        <div className="card-meta">
          Acknowledged by {maskRef(signal.acknowledged_by)}
          {signal.acknowledge_note ? ` — "${signal.acknowledge_note}"` : ""}
          {signal.acknowledged_at ? ` · ${formatUtcTimestamp(signal.acknowledged_at)}` : ""}
        </div>
      ) : (
        <div className="cluster" style={{ alignItems: "stretch" }}>
          <input
            id={inputId}
            type="text"
            maxLength={500}
            className="input"
            style={{ flex: "1 1 200px" }}
            aria-label={`Acknowledgment note for fraud signal ${maskRef(signal.id)}`}
            placeholder="Optional review note (audit logged)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isAcking}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={isAcking}
            onClick={() => void handleAck()}
          >
            {isAcking ? "Acknowledging..." : "Acknowledge"}
          </button>
        </div>
      )}
    </article>
  );
}

export function FraudSignalsCard({
  signals,
  total,
  openCount,
  ackFilter,
  typeFilter,
  pendingKey,
  isLoading,
  onChangeAckFilter,
  onChangeTypeFilter,
  onAcknowledge,
}: FraudSignalsCardProps) {
  return (
    <section className="card" aria-labelledby="heading-fraud-signals">
      <div className="card-header">
        <h2 id="heading-fraud-signals" className="section-title">
          Verification Anti-Cheat Fraud Signals
        </h2>
        <span className="card-meta">
          {signals.length} shown · {openCount} open ({total} total)
        </span>
      </div>

      <div className="stack-sm" style={{ marginBottom: 12 }}>
        <div className="cluster" role="group" aria-label="Filter fraud signals by status">
          {ACK_FILTERS.map((item) => {
            const active = ackFilter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                className={`btn pill-btn ${active ? "pill-btn-active" : ""}`}
                onClick={() => onChangeAckFilter(item.value)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="cluster" role="group" aria-label="Filter fraud signals by detector type">
          <button
            type="button"
            aria-pressed={typeFilter === "all"}
            className={`btn pill-btn ${typeFilter === "all" ? "pill-btn-active" : ""}`}
            onClick={() => onChangeTypeFilter("all")}
          >
            All Types
          </button>
          {FRAUD_SIGNAL_TYPES.map((sigType) => {
            const active = typeFilter === sigType;
            return (
              <button
                key={sigType}
                type="button"
                aria-pressed={active}
                className={`btn pill-btn ${active ? "pill-btn-active" : ""}`}
                onClick={() => onChangeTypeFilter(sigType)}
              >
                {sigType}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading && signals.length === 0 ? (
        <p className="card-meta">Loading fraud signals...</p>
      ) : signals.length === 0 ? (
        <p className="card-meta">
          {ackFilter === "open"
            ? "No open anti-cheat fraud alerts."
            : "No fraud signals match the current filter."}
        </p>
      ) : (
        signals.map((sig) => (
          <FraudSignalRow
            key={sig.id}
            signal={sig}
            pendingKey={pendingKey}
            onAcknowledge={onAcknowledge}
          />
        ))
      )}
    </section>
  );
}
