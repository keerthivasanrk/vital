"use client";

import { useState } from "react";
import type { ModerationActionPayload, ModerationReportItem } from "@/lib/api";
import {
  formatSlaCountdown,
  formatUtcTimestamp,
  isActiveModerationStatus,
  priorityTierBadgeClass,
  priorityTierBadgeLabel,
  type ModerationActionType,
} from "@/lib/moderationSla";
import { ModerationTargetPreviewBox } from "./ModerationTargetPreviewBox";

export interface ModerationReportRowProps {
  readonly report: ModerationReportItem;
  readonly pendingKey: string | null;
  readonly onActionReport: (reportId: string, payload: ModerationActionPayload) => Promise<boolean>;
}

const ACTION_BUTTONS: ReadonlyArray<{
  readonly action: ModerationActionType;
  readonly label: string;
  readonly pendingLabel: string;
  readonly className: string;
}> = [
  { action: "hide_content", label: "Hide Content", pendingLabel: "Hiding...", className: "btn btn-primary" },
  { action: "warn_user", label: "Warn User", pendingLabel: "Warning...", className: "btn" },
  { action: "suspend_user", label: "Suspend", pendingLabel: "Suspending...", className: "btn btn-danger" },
  { action: "escalate_csam", label: "Escalate CSAM", pendingLabel: "Escalating...", className: "btn btn-danger" },
  { action: "dismiss", label: "Dismiss", pendingLabel: "Dismissing...", className: "btn" },
];

function statusBadgeClass(status: string): string {
  if (status === "open") return "badge badge-warning";
  if (status === "dismissed") return "badge";
  return "badge badge-accent";
}

function slaBadgeClass(report: ModerationReportItem): string {
  if (report.sla_breached) return "badge badge-danger";
  if (!isActiveModerationStatus(report.status)) return "badge badge-accent";
  if (report.sla_remaining_minutes <= 120) return "badge badge-warning";
  return "badge";
}

export function ModerationReportRow({
  report,
  pendingKey,
  onActionReport,
}: ModerationReportRowProps) {
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const isRowBusy =
    pendingKey === `hide:${report.id}` || pendingKey?.startsWith(`modAction:${report.id}:`) === true;
  const isOpen = isActiveModerationStatus(report.status);
  const inputId = `mod-note-${report.id}`;

  async function submitAction(action: ModerationActionType) {
    const trimmed = note.trim();
    if (trimmed.length < 3) {
      setValidationError("Enter an audit note (minimum 3 characters) before taking action.");
      return;
    }
    setValidationError(null);
    const ok = await onActionReport(report.id, { action, note: trimmed });
    if (ok) {
      setNote("");
    }
  }

  const controls = (
    <div className="stack-sm">
      <div>
        <label className="field-label" htmlFor={inputId}>
          Audit Note
        </label>
        <input
          id={inputId}
          type="text"
          maxLength={500}
          className="input"
          aria-label={`Audit note for report ${report.id}`}
          placeholder="Document moderation rationale (min 3 chars)"
          value={note}
          onChange={(e) => {
            const next = e.target.value;
            setNote(next);
            if (validationError && next.trim().length >= 3) {
              setValidationError(null);
            }
          }}
          disabled={isRowBusy}
        />
        {validationError && (
          <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem", marginTop: 4 }}>
            {validationError}
          </div>
        )}
      </div>

      <div className="cluster">
        {ACTION_BUTTONS.map((btn) => {
          const isThisPending = pendingKey === `modAction:${report.id}:${btn.action}`;
          return (
            <button
              key={btn.action}
              type="button"
              className={btn.className}
              disabled={isRowBusy}
              onClick={() => void submitAction(btn.action)}
            >
              {isThisPending ? btn.pendingLabel : btn.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <div className="cluster">
          <strong style={{ textTransform: "capitalize" }}>{report.target_type}</strong>
          <span className={priorityTierBadgeClass(report.priority_tier)}>
            {priorityTierBadgeLabel(report.priority_tier)}
          </span>
        </div>
        <div className="cluster">
          <span className={slaBadgeClass(report)} style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatSlaCountdown(report.sla_remaining_minutes, report.sla_breached, report.status)}
          </span>
          <span className={statusBadgeClass(report.status)}>{report.status}</span>
        </div>
      </div>

      <div style={{ fontSize: "0.875rem" }}>{report.reason}</div>

      <ModerationTargetPreviewBox preview={report.target_preview} />

      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <span className="mono-id">
          Report: {report.id} · Target: {report.target_id}
        </span>
        <span className="card-meta">Due: {formatUtcTimestamp(report.sla_due_at)}</span>
      </div>

      {!isOpen && (report.resolution_action || report.resolution_note) && (
        <div className="card-meta">
          Resolved via <strong>{report.resolution_action ?? report.status}</strong>
          {report.resolution_note ? ` — "${report.resolution_note}"` : ""}
          {report.resolved_at ? ` · ${formatUtcTimestamp(report.resolved_at)}` : ""}
        </div>
      )}

      {isOpen ? (
        controls
      ) : report.status !== "dismissed" ? (
        <details>
          <summary className="card-meta" style={{ cursor: "pointer" }}>
            Follow-up moderation action
          </summary>
          <div style={{ marginTop: 8 }}>{controls}</div>
        </details>
      ) : null}
    </article>
  );
}
