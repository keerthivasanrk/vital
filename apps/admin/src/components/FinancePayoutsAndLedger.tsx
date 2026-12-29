"use client";

import { useState } from "react";
import {
  formatBpsPercent,
  formatInrFromPaise,
  type AdminInvoiceItem,
  type AdminLedgerListResponse,
  type AdminPayoutItem,
  type PayoutActionPayload,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";
import { statusBadgeClass } from "./CoachOfferModerationRows";

export function PayoutQueuePanel({
  payouts,
  pendingKey,
  isLoading,
  onActionPayout,
}: {
  readonly payouts: readonly AdminPayoutItem[];
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onActionPayout: (payoutId: string, payload: PayoutActionPayload) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function handleAction(payoutId: string, action: "release" | "hold") {
    const ok = await onActionPayout(payoutId, {
      action,
      note: (notes[payoutId] ?? "").trim(),
    });
    if (ok) {
      setNotes((prev) => {
        const next = { ...prev };
        delete next[payoutId];
        return next;
      });
    }
  }

  return (
    <div className="stack-sm">
      <div className="field-label">T+7 Payouts Queue ({payouts.length})</div>
      {isLoading && payouts.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading payouts queue...
        </p>
      ) : payouts.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          No staged or settled coach payouts yet.
        </p>
      ) : (
        payouts.map((po) => {
          const isFinal = po.status === "settled" || po.status === "voided";
          const isBusy = pendingKey !== null && pendingKey.startsWith(`payout:${po.id}:`);
          return (
            <article key={po.id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <strong>{po.coach_label}</strong>
                <div className="cluster">
                  <span className="badge">{po.provider}</span>
                  <span className={statusBadgeClass(po.status)}>{po.status}</span>
                </div>
              </div>

              <div className="card-meta">
                Gross {formatInrFromPaise(po.gross_amount_paise)} · Comm{" "}
                {formatInrFromPaise(po.platform_commission_paise)} · GST 18%{" "}
                {formatInrFromPaise(po.gst_on_commission_paise)} · TCS Sec 52{" "}
                {formatInrFromPaise(po.gst_tcs_paise)} · TDS 194-O (
                {po.tax_breakdown.tds_194o_exempt_applied
                  ? "Exempt"
                  : formatBpsPercent(po.tax_breakdown.tds_194o_applied_bps)}
                ) {formatInrFromPaise(po.tds_194o_paise)}
              </div>

              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <strong>Net Payout: {formatInrFromPaise(po.net_payout_paise)}</strong>
                <span className="card-meta">
                  Eligible (T+7): {formatUtcTimestamp(po.eligible_at)}
                  {po.settled_at ? ` · Settled: ${formatUtcTimestamp(po.settled_at)}` : ""}
                </span>
              </div>

              {po.provider_payout_id && (
                <div className="mono-id">Provider Payout Ref: {po.provider_payout_id}</div>
              )}

              {!isFinal && (
                <div className="cluster" style={{ alignItems: "stretch" }}>
                  <input
                    type="text"
                    maxLength={500}
                    className="input"
                    style={{ flex: "1 1 180px" }}
                    aria-label={`Payout audit note for ${po.coach_label}`}
                    placeholder="Audit note (e.g. T+7 settlement approved)"
                    value={notes[po.id] ?? ""}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [po.id]: e.target.value }))
                    }
                    disabled={isBusy}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isBusy}
                    onClick={() => void handleAction(po.id, "release")}
                  >
                    {pendingKey === `payout:${po.id}:release` ? "Releasing..." : "Release"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isBusy || po.status === "held"}
                    onClick={() => void handleAction(po.id, "hold")}
                  >
                    {pendingKey === `payout:${po.id}:hold` ? "Holding..." : "Hold"}
                  </button>
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}

export function LedgerAndInvoicesPanel({
  ledger,
  invoices,
  onSelectRefundEnrollmentId,
}: {
  readonly ledger: AdminLedgerListResponse;
  readonly invoices: readonly AdminInvoiceItem[];
  readonly onSelectRefundEnrollmentId: (enrollmentId: string) => void;
}) {
  return (
    <div className="stack-md">
      <div className="stack-sm">
        <div className="cluster" style={{ justifyContent: "space-between" }}>
          <span className="field-label" style={{ marginBottom: 0 }}>
            Double-Entry Ledger Journal ({ledger.items.length})
          </span>
          <span className={`badge ${ledger.summary.balanced ? "badge-accent" : "badge-danger"}`}>
            Debits {formatInrFromPaise(ledger.summary.global_debits_paise)} vs Credits{" "}
            {formatInrFromPaise(ledger.summary.global_credits_paise)}
          </span>
        </div>

        {ledger.items.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            No ledger journal entries recorded yet.
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table" aria-label="Double-entry ledger journal entries">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Dir</th>
                  <th>Amount</th>
                  <th>Ref / Enrollment</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {ledger.items.slice(0, 25).map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <div className="mono-id">{entry.account_code}</div>
                      <div className="card-meta">{entry.description || entry.reference_type}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${entry.direction === "debit" ? "badge-accent" : "badge-warning"}`}
                      >
                        {entry.direction}
                      </span>
                    </td>
                    <td>
                      <div>{formatInrFromPaise(entry.amount_paise)}</div>
                      <div className="mono-id">{entry.amount_paise} p</div>
                    </td>
                    <td>
                      {entry.enrollment_id ? (
                        <button
                          type="button"
                          className="btn"
                          style={{ minHeight: 32, padding: "2px 8px", fontSize: "0.75rem" }}
                          onClick={() => onSelectRefundEnrollmentId(entry.enrollment_id ?? "")}
                        >
                          Use {entry.enrollment_id.slice(0, 8)}
                        </button>
                      ) : (
                        <span className="mono-id">{entry.journal_id.slice(0, 8)}</span>
                      )}
                    </td>
                    <td className="card-meta">{formatUtcTimestamp(entry.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="stack-sm">
        <div className="field-label">GST Invoices ({invoices.length})</div>
        {invoices.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            No GST invoices issued yet.
          </p>
        ) : (
          invoices.slice(0, 15).map((inv) => (
            <article key={inv.id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <strong>{inv.invoice_number}</strong>
                <div className="cluster">
                  <span className="badge">SAC {inv.sac_code ?? "999293"}</span>
                  <span className={statusBadgeClass(inv.status)}>{inv.status}</span>
                </div>
              </div>
              <div className="card-meta">
                {inv.recipient_name} · Total {formatInrFromPaise(inv.total_paise)} (Subtotal{" "}
                {formatInrFromPaise(inv.subtotal_paise)} + GST {formatInrFromPaise(inv.tax_paise)})
              </div>
              <div className="card-meta">
                Seller: {inv.seller_legal_name ?? "Coach"}
                {inv.seller_gstin ? ` · GSTIN ${inv.seller_gstin}` : ""} ·{" "}
                {formatUtcTimestamp(inv.issued_at)}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
