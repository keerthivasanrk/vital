"use client";

import { useState } from "react";
import {
  CA_VERIFICATION_DEFAULT_NOTICE,
  formatInrFromPaise,
  type AdminInvoiceItem,
  type AdminLedgerListResponse,
  type AdminPayoutItem,
  type EnrollmentRefundPayload,
  type EnrollmentRefundResult,
  type PayoutActionPayload,
  type ReconciliationReport,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";
import { LedgerAndInvoicesPanel, PayoutQueuePanel } from "./FinancePayoutsAndLedger";

export interface FinanceOpsCardProps {
  readonly ledger: AdminLedgerListResponse;
  readonly invoices: readonly AdminInvoiceItem[];
  readonly payouts: readonly AdminPayoutItem[];
  readonly reconciliation: ReconciliationReport | null;
  readonly lastRefundResult: EnrollmentRefundResult | null;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onActionPayout: (payoutId: string, payload: PayoutActionPayload) => Promise<boolean>;
  readonly onRefundEnrollment: (
    enrollmentId: string,
    payload: EnrollmentRefundPayload
  ) => Promise<boolean>;
  readonly onExportLedgerCsv: () => Promise<boolean>;
  readonly onExportPayoutsCsv: () => Promise<boolean>;
}

export function FinanceOpsCard({
  ledger,
  invoices,
  payouts,
  reconciliation,
  lastRefundResult,
  pendingKey,
  isLoading,
  onActionPayout,
  onRefundEnrollment,
  onExportLedgerCsv,
  onExportPayoutsCsv,
}: FinanceOpsCardProps) {
  const [enrollmentId, setEnrollmentId] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundValidationError, setRefundValidationError] = useState<string | null>(null);

  const debitsEqualCredits = reconciliation
    ? reconciliation.global_debits_paise === reconciliation.global_credits_paise
    : ledger.summary.balanced;
  const isBalanced = reconciliation ? reconciliation.is_reconciled : ledger.summary.balanced;
  const caNotice =
    payouts.find((p) => p.tax_breakdown.ca_verification_notice)?.tax_breakdown
      .ca_verification_notice ?? CA_VERIFICATION_DEFAULT_NOTICE;

  const isRefunding = pendingKey !== null && pendingKey.startsWith("refund:");
  const isExportingLedger = pendingKey === "exportLedgerCsv";
  const isExportingPayouts = pendingKey === "exportPayoutsCsv";

  async function submitRefund() {
    const trimmedId = enrollmentId.trim();
    const trimmedReason = refundReason.trim();
    if (!trimmedId) {
      setRefundValidationError("Enter an enrollment ID to refund.");
      return;
    }
    if (trimmedReason.length < 3) {
      setRefundValidationError("Enter a refund reason (minimum 3 characters).");
      return;
    }
    setRefundValidationError(null);
    const ok = await onRefundEnrollment(trimmedId, { reason: trimmedReason });
    if (ok) {
      setEnrollmentId("");
      setRefundReason("");
    }
  }

  return (
    <section className="card stack-md" aria-labelledby="heading-finance-ops">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-finance-ops" className="section-title">
          Finance Ledger, Tax, T+7 Payouts &amp; Reconciliation
        </h2>
        <span className={`badge ${isBalanced ? "badge-accent" : "badge-danger"}`}>
          {reconciliation
            ? isBalanced
              ? "Balanced · 0p Discrepancy"
              : `Discrepancy: ${reconciliation.discrepancy_paise}p`
            : isBalanced
              ? "Ledger Balanced"
              : "Imbalance Detected"}
        </span>
      </div>

      {reconciliation && (
        <div className="preview-box stack-sm" aria-label="Reconciliation invariant banner">
          <div className="cluster" style={{ justifyContent: "space-between" }}>
            <span className="field-label" style={{ marginBottom: 0 }}>
              Global Ledger Reconciliation
            </span>
            <span className={`badge ${debitsEqualCredits ? "badge-accent" : "badge-danger"}`}>
              {debitsEqualCredits
                ? "global_debits_paise == global_credits_paise"
                : `Imbalance: ${reconciliation.ledger_imbalance_paise}p`}
            </span>
          </div>
          <div className="card-meta">
            Debits: {formatInrFromPaise(reconciliation.global_debits_paise)} (
            {reconciliation.global_debits_paise}p) · Credits:{" "}
            {formatInrFromPaise(reconciliation.global_credits_paise)} (
            {reconciliation.global_credits_paise}p) · Discrepancy:{" "}
            {formatInrFromPaise(reconciliation.discrepancy_paise)}
          </div>
          <div className="card-meta">
            Active Enrollments: {reconciliation.active_enrollments_count} · Refunded:{" "}
            {reconciliation.refunded_enrollments_count} · Checked:{" "}
            {formatUtcTimestamp(reconciliation.checked_at)}
          </div>
        </div>
      )}

      <div className="preview-box stack-sm" aria-label="India marketplace tax compliance summary">
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <span className="field-label" style={{ marginBottom: 0 }}>
            India Tax Schedule (SAC 999293)
          </span>
          <span className="badge badge-warning">Pending CA/Legal Verification</span>
        </div>
        <div className="card-meta">
          GST on Commission: 18% · GST TCS Sec 52: 0.50% · TDS Sec 194-O: 0.10% (PAN) / 5.00%
          (No-PAN Sec 206AA)
        </div>
        <div style={{ fontSize: "0.8125rem", color: "var(--warning)" }}>{caNotice}</div>
      </div>

      <div className="cluster">
        <button
          type="button"
          className="btn"
          disabled={pendingKey !== null}
          onClick={() => void onExportLedgerCsv()}
        >
          {isExportingLedger ? "Exporting Ledger..." : "Export Ledger CSV"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={pendingKey !== null}
          onClick={() => void onExportPayoutsCsv()}
        >
          {isExportingPayouts ? "Exporting Payouts..." : "Export Payouts CSV"}
        </button>
      </div>

      <div className="preview-box stack-sm" aria-label="Enrollment refund trigger">
        <div className="field-label" style={{ marginBottom: 0 }}>
          Enrollment Refund Trigger (Reverses Ledger &amp; Voids Pending Payout)
        </div>
        <input
          type="text"
          className="input"
          aria-label="Enrollment ID to refund"
          placeholder="Enrollment ID (click Use ID in ledger or paste UUID)"
          value={enrollmentId}
          onChange={(e) => setEnrollmentId(e.target.value)}
          disabled={isRefunding}
        />
        <input
          type="text"
          maxLength={500}
          className="input"
          aria-label="Enrollment refund reason"
          placeholder="Refund reason (min 3 chars, audit logged)"
          value={refundReason}
          onChange={(e) => setRefundReason(e.target.value)}
          disabled={isRefunding}
        />
        {refundValidationError && (
          <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem" }}>
            {refundValidationError}
          </div>
        )}
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn-danger"
            disabled={isRefunding || pendingKey !== null}
            onClick={() => void submitRefund()}
          >
            {isRefunding ? "Processing Refund..." : "Trigger Enrollment Refund"}
          </button>
          {lastRefundResult && (
            <span className="card-meta">
              Refunded {lastRefundResult.enrollment_id.slice(0, 8)} · Payout:{" "}
              {lastRefundResult.payout_status ?? "none"}
            </span>
          )}
        </div>
      </div>

      <PayoutQueuePanel
        payouts={payouts}
        pendingKey={pendingKey}
        isLoading={isLoading}
        onActionPayout={onActionPayout}
      />

      <LedgerAndInvoicesPanel
        ledger={ledger}
        invoices={invoices}
        onSelectRefundEnrollmentId={(id) => setEnrollmentId(id)}
      />
    </section>
  );
}
