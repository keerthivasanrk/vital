"use client";

import { useState, type FormEvent } from "react";
import { maskRef, type AuditLogEntry } from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";

export interface AuditLogCardProps {
  readonly logs: readonly AuditLogEntry[];
  readonly total: number;
  readonly actionFilter: string;
  readonly targetTypeFilter: string;
  readonly isLoading: boolean;
  readonly onFilter: (action: string, targetType: string) => void;
}

function formatAuditDetails(details: Readonly<Record<string, unknown>>): string {
  const keys = Object.keys(details);
  if (keys.length === 0) {
    return "No additional metadata";
  }
  try {
    const serialized = JSON.stringify(details);
    return serialized.length > 260 ? `${serialized.slice(0, 257)}...` : serialized;
  } catch {
    return "[Unserializable audit details]";
  }
}

export function AuditLogCard({
  logs,
  total,
  actionFilter,
  targetTypeFilter,
  isLoading,
  onFilter,
}: AuditLogCardProps) {
  const [actionInput, setActionInput] = useState(actionFilter);
  const [targetTypeInput, setTargetTypeInput] = useState(targetTypeFilter);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onFilter(actionInput.trim(), targetTypeInput.trim());
  }

  function handleReset() {
    setActionInput("");
    setTargetTypeInput("");
    onFilter("", "");
  }

  return (
    <section className="card stack-md" aria-labelledby="heading-audit-log">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-audit-log" className="section-title">
          Sanitized Security Audit Log
        </h2>
        <span className="card-meta">
          {logs.length} shown ({total} total)
        </span>
      </div>

      <form onSubmit={handleSubmit} className="cluster" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 170px" }}>
          <label className="field-label" htmlFor="audit-filter-action">
            Action
          </label>
          <input
            id="audit-filter-action"
            type="text"
            maxLength={100}
            className="input"
            placeholder="e.g. ADMIN_ROLE_CHANGED"
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            disabled={isLoading}
          />
        </div>
        <div style={{ flex: "1 1 150px" }}>
          <label className="field-label" htmlFor="audit-filter-target-type">
            Target Type
          </label>
          <input
            id="audit-filter-target-type"
            type="text"
            maxLength={80}
            className="input"
            placeholder="e.g. user, refresh_token"
            value={targetTypeInput}
            onChange={(e) => setTargetTypeInput(e.target.value)}
            disabled={isLoading}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? "Filtering..." : "Filter Logs"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={handleReset}
          disabled={isLoading || (!actionInput && !targetTypeInput && !actionFilter && !targetTypeFilter)}
        >
          Clear
        </button>
      </form>

      {isLoading && logs.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading scrubbed audit logs...
        </p>
      ) : logs.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          No audit log entries match the active filters.
        </p>
      ) : (
        <div className="stack-sm">
          {logs.map((entry) => (
            <article key={entry.id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <div className="cluster">
                  <span className="badge badge-accent">{entry.action}</span>
                  <span className="badge">{entry.target_type}</span>
                  {entry.target_id && (
                    <span className="mono-id">Target: {maskRef(entry.target_id)}</span>
                  )}
                </div>
                <span className="card-meta">{formatUtcTimestamp(entry.created_at)}</span>
              </div>

              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <span className="card-meta">
                  Actor: {entry.actor_email_masked ?? maskRef(entry.actor_user_id)}
                </span>
                {entry.actor_role && (
                  <span className="badge">Actor Role: {entry.actor_role}</span>
                )}
              </div>

              <div className="preview-box mono-id" aria-label="Redacted audit details">
                {formatAuditDetails(entry.details)}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
