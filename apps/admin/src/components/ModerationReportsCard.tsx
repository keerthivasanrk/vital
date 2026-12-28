"use client";

import type { ModerationActionPayload, ModerationReportItem } from "@/lib/api";
import type { PriorityFilter, ReportStatusFilter } from "@/hooks/useAdminModeration";
import { ModerationReportRow } from "./ModerationReportRow";

export interface ModerationReportsCardProps {
  readonly reports: readonly ModerationReportItem[];
  readonly openCount: number;
  readonly breachedCount: number;
  readonly priorityFilter: PriorityFilter;
  readonly statusFilter: ReportStatusFilter;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onChangePriorityFilter: (next: PriorityFilter) => void;
  readonly onChangeStatusFilter: (next: ReportStatusFilter) => void;
  readonly onActionReport: (reportId: string, payload: ModerationActionPayload) => Promise<boolean>;
}

const PRIORITY_FILTERS: ReadonlyArray<{
  readonly value: PriorityFilter;
  readonly label: string;
  readonly danger?: boolean;
}> = [
  { value: "all", label: "All" },
  { value: "critical_child_safety", label: "critical_child_safety", danger: true },
  { value: "self_harm_ed", label: "self_harm_ed" },
  { value: "urgent_24h", label: "urgent_24h" },
  { value: "standard_15d", label: "standard_15d" },
  { value: "breached", label: "Breached", danger: true },
];

const STATUS_FILTERS: ReadonlyArray<{
  readonly value: ReportStatusFilter;
  readonly label: string;
}> = [
  { value: "all", label: "All Statuses" },
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
];

export function ModerationReportsCard({
  reports,
  openCount,
  breachedCount,
  priorityFilter,
  statusFilter,
  pendingKey,
  isLoading,
  onChangePriorityFilter,
  onChangeStatusFilter,
  onActionReport,
}: ModerationReportsCardProps) {
  const hasActiveFilter = priorityFilter !== "all" || statusFilter !== "all";

  return (
    <section className="card" aria-labelledby="heading-moderation-reports">
      <div className="card-header">
        <h2 id="heading-moderation-reports" className="section-title">
          Content Moderation Reports (IT Rules 2021)
        </h2>
        <span className="card-meta">
          {openCount} open ·{" "}
          <span style={breachedCount > 0 ? { color: "var(--danger-text)", fontWeight: 700 } : undefined}>
            {breachedCount} breached
          </span>
        </span>
      </div>

      <div className="stack-sm" style={{ marginBottom: 12 }}>
        <div className="cluster" role="group" aria-label="Filter reports by priority SLA tier">
          {PRIORITY_FILTERS.map((item) => {
            const active = priorityFilter === item.value;
            const activeClass = active
              ? item.danger
                ? "pill-btn-danger-active"
                : "pill-btn-active"
              : "";
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                className={`btn pill-btn ${activeClass}`}
                onClick={() => onChangePriorityFilter(item.value)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="cluster" role="group" aria-label="Filter reports by status">
          {STATUS_FILTERS.map((item) => {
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
      </div>

      {isLoading && reports.length === 0 ? (
        <p className="card-meta">Loading moderation reports...</p>
      ) : reports.length === 0 ? (
        <div className="stack-sm">
          <p className="card-meta" style={{ margin: 0 }}>
            {hasActiveFilter
              ? "No moderation reports match the selected filters."
              : "No moderation reports in queue."}
          </p>
          {hasActiveFilter && (
            <div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  onChangePriorityFilter("all");
                  onChangeStatusFilter("all");
                }}
              >
                Reset Report Filters
              </button>
            </div>
          )}
        </div>
      ) : (
        reports.map((rep) => (
          <ModerationReportRow
            key={rep.id}
            report={rep}
            pendingKey={pendingKey}
            onActionReport={onActionReport}
          />
        ))
      )}
    </section>
  );
}
