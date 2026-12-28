"use client";

import type {
  AppealResolvePayload,
  ModerationActionPayload,
  ModerationAppealItem,
  ModerationReportItem,
} from "@/lib/api";
import type {
  AppealStatusFilter,
  PriorityFilter,
  ReportStatusFilter,
} from "@/hooks/useAdminModeration";
import { ModerationAppealsCard } from "./ModerationAppealsCard";
import { ModerationReportsCard } from "./ModerationReportsCard";

export interface SocialModerationSectionProps {
  readonly reports: readonly ModerationReportItem[];
  readonly appeals: readonly ModerationAppealItem[];
  readonly openReportsCount: number;
  readonly breachedReportsCount: number;
  readonly priorityFilter: PriorityFilter;
  readonly statusFilter: ReportStatusFilter;
  readonly appealStatusFilter: AppealStatusFilter;
  readonly pendingKey: string | null;
  readonly actionError: string | null;
  readonly isLoading: boolean;
  readonly onChangePriorityFilter: (next: PriorityFilter) => void;
  readonly onChangeStatusFilter: (next: ReportStatusFilter) => void;
  readonly onChangeAppealStatusFilter: (next: AppealStatusFilter) => void;
  readonly onActionReport: (reportId: string, payload: ModerationActionPayload) => Promise<boolean>;
  readonly onResolveAppeal: (appealId: string, payload: AppealResolvePayload) => Promise<boolean>;
}

export function SocialModerationSection({
  reports,
  appeals,
  openReportsCount,
  breachedReportsCount,
  priorityFilter,
  statusFilter,
  appealStatusFilter,
  pendingKey,
  actionError,
  isLoading,
  onChangePriorityFilter,
  onChangeStatusFilter,
  onChangeAppealStatusFilter,
  onActionReport,
  onResolveAppeal,
}: SocialModerationSectionProps) {
  return (
    <section aria-label="IT Rules 2021 Social Moderation and Appeals">
      {actionError && (
        <div className="card alert-error" role="alert" style={{ marginTop: 16, marginBottom: 0 }}>
          <span className="alert-title">Moderation Action Error:</span>
          <span>{actionError}</span>
        </div>
      )}

      <div className="moderation-grid">
        <ModerationReportsCard
          reports={reports}
          openCount={openReportsCount}
          breachedCount={breachedReportsCount}
          priorityFilter={priorityFilter}
          statusFilter={statusFilter}
          pendingKey={pendingKey}
          isLoading={isLoading}
          onChangePriorityFilter={onChangePriorityFilter}
          onChangeStatusFilter={onChangeStatusFilter}
          onActionReport={onActionReport}
        />

        <ModerationAppealsCard
          appeals={appeals}
          statusFilter={appealStatusFilter}
          pendingKey={pendingKey}
          isLoading={isLoading}
          onChangeStatusFilter={onChangeAppealStatusFilter}
          onResolveAppeal={onResolveAppeal}
        />
      </div>
    </section>
  );
}
