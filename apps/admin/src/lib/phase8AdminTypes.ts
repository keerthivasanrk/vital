export const COACH_REVIEW_FILTERS = [
  "all",
  "pending",
  "verified",
  "rejected",
  "suspended",
] as const;

export type CoachReviewFilter = (typeof COACH_REVIEW_FILTERS)[number];
export type CoachReviewDecision = "verified" | "rejected" | "suspended";
export type OfferModerationStatus = "approved" | "flagged" | "suspended";
export type PayoutActionDecision = "release" | "hold";
export type LedgerEntryDirection = "debit" | "credit" | "unknown";

export const CA_VERIFICATION_DEFAULT_NOTICE =
  "Pending Chartered Accountant (CA) legal/tax sign-off before enabling live coach payouts (Sec 194-O TDS / CGST Sec 52 TCS)." as const;

export interface AdminCoachCredentialItem {
  readonly id: string;
  readonly credential_type: string;
  readonly title: string;
  readonly issuer: string;
  readonly issued_year: number | null;
  readonly verification_status: string;
  readonly expires_at: string | null;
  readonly created_at: string | null;
  readonly credential_number: string | null;
  readonly document_storage_key: string | null;
  readonly review_note: string | null;
  readonly signed_document_url: string | null;
}

export interface AdminCoachReviewItem {
  readonly id: string;
  readonly user_id: string;
  readonly slug: string;
  readonly display_name: string;
  readonly legal_name: string | null;
  readonly headline: string;
  readonly bio: string | null;
  readonly specialties: readonly string[];
  readonly languages: readonly string[];
  readonly country: string;
  readonly city: string;
  readonly verification_status: string;
  readonly is_accepting_clients: boolean;
  readonly pan_verified: boolean;
  readonly pan_last4: string | null;
  readonly pan_masked: string | null;
  readonly gstin: string | null;
  readonly is_demo: boolean;
  readonly avg_rating: number | null;
  readonly review_count: number;
  readonly credentials: readonly AdminCoachCredentialItem[];
  readonly created_at: string | null;
  readonly updated_at: string | null;
}

export interface AdminOfferPriceItem {
  readonly id: string;
  readonly billing_period: string;
  readonly currency: string;
  readonly amount_paise: number;
  readonly amount_inr: number;
  readonly tax_inclusive: boolean;
}

export interface AdminOfferModerationItem {
  readonly id: string;
  readonly coach_id: string;
  readonly title: string;
  readonly offer_type: string;
  readonly category: string;
  readonly specialty: string;
  readonly modality: string;
  readonly summary: string;
  readonly billing_rail: string;
  readonly is_active: boolean;
  readonly is_demo: boolean;
  readonly moderation_status: string;
  readonly coach_display_name: string;
  readonly coach_city: string;
  readonly coach_verification_status: string;
  readonly prices: readonly AdminOfferPriceItem[];
  readonly created_at: string | null;
}

export interface AdminLedgerEntryItem {
  readonly id: string;
  readonly journal_id: string;
  readonly account_code: string;
  readonly direction: LedgerEntryDirection;
  readonly amount_paise: number;
  readonly currency: string;
  readonly user_id: string | null;
  readonly coach_id: string | null;
  readonly enrollment_id: string | null;
  readonly payout_id: string | null;
  readonly reference_type: string;
  readonly reference_id: string;
  readonly description: string;
  readonly idempotency_key: string;
  readonly created_at: string | null;
}

export interface AdminLedgerSummary {
  readonly global_debits_paise: number;
  readonly global_credits_paise: number;
  readonly balanced: boolean;
}

export interface AdminLedgerListResponse {
  readonly items: readonly AdminLedgerEntryItem[];
  readonly summary: AdminLedgerSummary;
}

export interface AdminInvoiceItem {
  readonly id: string;
  readonly invoice_number: string;
  readonly invoice_kind: string;
  readonly user_id: string | null;
  readonly coach_id: string | null;
  readonly enrollment_id: string | null;
  readonly payment_transaction_id: string | null;
  readonly recipient_name: string;
  readonly currency: string;
  readonly subtotal_paise: number;
  readonly tax_paise: number;
  readonly total_paise: number;
  readonly sac_code: string | null;
  readonly seller_legal_name: string | null;
  readonly seller_city: string | null;
  readonly seller_gstin: string | null;
  readonly status: string;
  readonly issued_at: string | null;
}

export interface AdminPayoutTaxBreakdown {
  readonly pan_verified: boolean;
  readonly tds_194o_applied_bps: number;
  readonly tds_194o_exempt_applied: boolean;
  readonly platform_commission_bps: number;
  readonly gst_on_commission_bps: number;
  readonly gst_tcs_bps: number;
  readonly ca_verification_notice: string | null;
  readonly last_admin_action: string | null;
  readonly last_admin_note: string | null;
  readonly early_admin_release: boolean;
}

export interface AdminPayoutItem {
  readonly id: string;
  readonly coach_id: string | null;
  readonly coach_user_id: string | null;
  readonly coach_label: string;
  readonly currency: string;
  readonly gross_amount_paise: number;
  readonly platform_commission_paise: number;
  readonly gst_on_commission_paise: number;
  readonly gst_tcs_paise: number;
  readonly tds_194o_paise: number;
  readonly net_payout_paise: number;
  readonly status: string;
  readonly provider: string;
  readonly provider_payout_id: string | null;
  readonly tax_breakdown: AdminPayoutTaxBreakdown;
  readonly eligible_at: string | null;
  readonly settled_at: string | null;
  readonly created_at: string | null;
}

export interface ReconciliationReport {
  readonly is_reconciled: boolean;
  readonly discrepancy_paise: number;
  readonly global_debits_paise: number;
  readonly global_credits_paise: number;
  readonly ledger_imbalance_paise: number;
  readonly cash_clearing_net_paise: number;
  readonly active_enrollments_count: number;
  readonly refunded_enrollments_count: number;
  readonly active_enrollments_gross_paise: number;
  readonly payment_transactions_count: number;
  readonly payment_transactions_captured_paise: number;
  readonly enrollment_vs_ledger_discrepancy_paise: number;
  readonly payment_tx_vs_ledger_discrepancy_paise: number;
  readonly coach_payable_net_paise: number;
  readonly pending_payouts_net_paise: number;
  readonly settled_payouts_net_paise: number;
  readonly payout_liability_discrepancy_paise: number;
  readonly checked_at: string | null;
}

export interface CoachReviewPayload {
  readonly decision: CoachReviewDecision;
  readonly note: string;
  readonly approve_credentials?: boolean;
  readonly pan_verified?: boolean | null;
}

export interface OfferModeratePayload {
  readonly moderation_status: OfferModerationStatus;
  readonly note: string;
}

export interface PayoutActionPayload {
  readonly action: PayoutActionDecision;
  readonly note: string;
}

export interface EnrollmentRefundPayload {
  readonly reason: string;
}

export interface EnrollmentRefundResult {
  readonly already_refunded: boolean;
  readonly enrollment_id: string;
  readonly status: string;
  readonly refund_journal_id: string;
  readonly reversed_entries_count: number;
  readonly payout_status: string | null;
}

export interface CoachQuery { readonly verification_status?: string; readonly limit?: number; }
export interface OfferQuery { readonly moderation_status?: string; readonly limit?: number; }
export interface LedgerQuery { readonly account_code?: string; readonly journal_id?: string; readonly enrollment_id?: string; readonly limit?: number; }
export interface InvoiceQuery { readonly coach_id?: string; readonly status?: string; readonly limit?: number; }
export interface PayoutQuery { readonly coach_id?: string; readonly status?: string; readonly limit?: number; }
