"use client";

import { useState } from "react";
import type { AppealResolvePayload, ModerationAppealItem } from "@/lib/api";
import type { AppealStatusFilter } from "@/hooks/useAdminModeration";
import {
  formatSlaCountdown,
  formatUtcTimestamp,
  isActiveModerationStatus,
  type AppealDecisionType,
} from "@/lib/moderationSla";
import { ModerationTargetPreviewBox } from "./ModerationTargetPreviewBox";

export interface ModerationAppealsCardProps {
  readonly appeals: readonly ModerationAppealItem[];
  readonly statusFilter: AppealStatusFilter;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onChangeStatusFilter: (next: AppealStatusFilter) => void;
  readonly onResolveAppeal: (appealId: string, payload: AppealResolvePayload) => Promise<boolean>;
}

const APPEAL_STATUS_FILTERS: ReadonlyArray<{
  readonly value: AppealStatusFilter;
  readonly label: string;
}> = [
  { value: "all", label: "All Appeals" },
  { value: "pending", label: "Pending" },
  { value: "overturned", label: "Overturned" },
  { value: "upheld", label: "Upheld" },
];

function appealStatusBadge(status: string): string {
  if (status === "pending") return "badge badge-warning";
  if (status === "overturned") return "badge badge-accent";
  return "badge";
}

function AppealRow({
  appeal,
  pendingKey,
  onResolveAppeal,
}: {
  readonly appeal: ModerationAppealItem;
  readonly pendingKey: string | null;
  readonly onResolveAppeal: (appealId: string, payload: AppealResolvePayload) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const isPending = appeal.status === "pending";
  const overturning = pendingKey === `appealResolve:${appeal.id}:overturned`;
  const upholding = pendingKey === `appealResolve:${appeal.id}:upheld`;
  const busy = overturning || upholding;
  const inputId = `appeal-note-${appeal.id}`;

  async function submitDecision(decision: AppealDecisionType) {
    const trimmed = note.trim();
    if (trimmed.length < 3) {
      setValidationError("Enter a resolution note (minimum 3 characters) before submitting.");
      return;
    }
    setValidationError(null);
    const ok = await onResolveAppeal(appeal.id, { decision, note: trimmed });
    if (ok) {
      setNote("");
    }
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <strong style={{ textTransform: "capitalize" }}>{appeal.target_type} Appeal</strong>
        <div className="cluster">
          <span
            className={`badge ${
              appeal.sla_breached
                ? "badge-danger"
                : isActiveModerationStatus(appeal.status)
                  ? "badge-warning"
                  : "badge-accent"
            }`}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {formatSlaCountdown(
              appeal.sla_remaining_minutes ?? 0,
              appeal.sla_breached,
              appeal.status
            )}
          </span>
          <span className={appealStatusBadge(appeal.status)}>{appeal.status}</span>
        </div>
      </div>

      <div style={{ fontSize: "0.875rem" }}>{appeal.reason}</div>

      {appeal.target_preview && <ModerationTargetPreviewBox preview={appeal.target_preview} />}

      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <span className="mono-id">
          Appeal: {appeal.id} · Report: {appeal.report_id ?? "N/A"} · Appellant: {appeal.appellant_user_id}
        </span>
        <span className="card-meta">Due: {formatUtcTimestamp(appeal.sla_due_at)}</span>
      </div>

      {isPending ? (
        <div className="stack-sm">
          <div>
            <label className="field-label" htmlFor={inputId}>
              Appeal Decision Note
            </label>
            <input
              id={inputId}
              type="text"
              maxLength={500}
              className="input"
              aria-label={`Appeal decision note for ${appeal.id}`}
              placeholder="Explain appeal outcome (min 3 chars)"
              value={note}
              onChange={(e) => {
                const next = e.target.value;
                setNote(next);
                if (validationError && next.trim().length >= 3) {
                  setValidationError(null);
                }
              }}
              disabled={busy}
            />
            {validationError && (
              <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem", marginTop: 4 }}>
                {validationError}
              </div>
            )}
          </div>
          <div className="cluster">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void submitDecision("overturned")}
            >
              {overturning ? "Overturning..." : "Overturn (Restore)"}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => void submitDecision("upheld")}
            >
              {upholding ? "Upholding..." : "Uphold"}
            </button>
          </div>
        </div>
      ) : (
        <div className="card-meta">
          Decision: <strong>{appeal.status}</strong>
          {appeal.resolution_note ? ` — "${appeal.resolution_note}"` : ""}
          {appeal.resolved_at ? ` · ${formatUtcTimestamp(appeal.resolved_at)}` : ""}
        </div>
      )}
    </article>
  );
}

export function ModerationAppealsCard({
  appeals,
  statusFilter,
  pendingKey,
  isLoading,
  onChangeStatusFilter,
  onResolveAppeal,
}: ModerationAppealsCardProps) {
  const pendingCount = appeals.filter((a) => a.status === "pending").length;
  const breachedCount = appeals.filter((a) => a.sla_breached && a.status === "pending").length;

  return (
    <section className="card" aria-labelledby="heading-moderation-appeals">
      <div className="card-header">
        <h2 id="heading-moderation-appeals" className="section-title">
          Moderation Appeals Queue
        </h2>
        <span className="card-meta">
          {pendingCount} pending ·{" "}
          <span style={breachedCount > 0 ? { color: "var(--danger-text)", fontWeight: 700 } : undefined}>
            {breachedCount} breached
          </span>
        </span>
      </div>

      <div className="cluster" role="group" aria-label="Filter appeals by status" style={{ marginBottom: 12 }}>
        {APPEAL_STATUS_FILTERS.map((item) => {
          const active = statusFilter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              className={`btn pill-btn ${active ? "pill-btn-active" : ""}`}
              onClick={() => onChangeStatusFilter(item.value)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {isLoading && appeals.length === 0 ? (
        <p className="card-meta">Loading moderation appeals...</p>
      ) : appeals.length === 0 ? (
        <p className="card-meta">
          {statusFilter === "all"
            ? "No moderation appeals recorded."
            : `No ${statusFilter} appeals in queue.`}
        </p>
      ) : (
        appeals.map((appeal) => (
          <AppealRow
            key={appeal.id}
            appeal={appeal}
            pendingKey={pendingKey}
            onResolveAppeal={onResolveAppeal}
          />
        ))
      )}
    </section>
  );
}
