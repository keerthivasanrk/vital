"use client";

import type { UseAdminPhase8Result } from "@/hooks/useAdminPhase8";
import { CoachOpsCard } from "./CoachOpsCard";
import { FinanceOpsCard } from "./FinanceOpsCard";

export interface Phase8CommerceSectionProps {
  readonly isAdmin: boolean;
  readonly isLoading: boolean;
  readonly pendingKey: string | null;
  readonly phase8: UseAdminPhase8Result;
}

export function Phase8CommerceSection({
  isAdmin,
  isLoading,
  pendingKey,
  phase8,
}: Phase8CommerceSectionProps) {
  if (!isAdmin) {
    return null;
  }

  return (
    <section aria-label="Coach Marketplace KYC and Financial Ledger Operations">
      {phase8.phase8Error && (
        <div className="card alert-error" role="alert" style={{ marginTop: 16, marginBottom: 0 }}>
          <span className="alert-title">Coach &amp; Finance Ops Error:</span>
          <span>{phase8.phase8Error}</span>
        </div>
      )}

      <div className="moderation-grid">
        <CoachOpsCard
          coaches={phase8.coaches}
          offers={phase8.offers}
          coachFilter={phase8.coachFilter}
          pendingKey={pendingKey}
          isLoading={isLoading || phase8.isLoadingPhase8}
          onChangeCoachFilter={phase8.handleCoachFilterChange}
          onReviewCoach={phase8.handleReviewCoach}
          onModerateOffer={phase8.handleModerateOffer}
        />

        <FinanceOpsCard
          ledger={phase8.ledger}
          invoices={phase8.invoices}
          payouts={phase8.payouts}
          reconciliation={phase8.reconciliation}
          lastRefundResult={phase8.lastRefundResult}
          pendingKey={pendingKey}
          isLoading={isLoading || phase8.isLoadingPhase8}
          onActionPayout={phase8.handleActionPayout}
          onRefundEnrollment={phase8.handleRefundEnrollment}
          onExportLedgerCsv={phase8.handleExportLedgerCsv}
          onExportPayoutsCsv={phase8.handleExportPayoutsCsv}
        />
      </div>
    </section>
  );
}
