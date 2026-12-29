import {
  extractEnvelopeItems,
  readBool,
  readNonNegInt,
  readOptNum,
  readOptStr,
  readSignedInt,
  readStr,
  readStrArray,
} from "./apiParsersFinancePhase8";
import type {
  AdminCoachCredentialItem,
  AdminCoachReviewItem,
  AdminOfferModerationItem,
  AdminOfferPriceItem,
  EnrollmentRefundResult,
  ReconciliationReport,
} from "./phase8AdminTypes";
import { isRecord } from "./problem";

export {
  formatBpsPercent,
  formatInrFromPaise,
  parseInvoiceList,
  parseLedgerList,
  parsePayoutItem,
  parsePayoutList,
} from "./apiParsersFinancePhase8";

function parseCoachCredential(raw: unknown): AdminCoachCredentialItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    credential_type: readStr(raw, "credential_type", "certificate") || "certificate",
    title: readStr(raw, "title", "Credential") || "Credential",
    issuer: readStr(raw, "issuer"),
    issued_year: readOptNum(raw, "issued_year"),
    verification_status: (readStr(raw, "verification_status", "pending") || "pending").toLowerCase(),
    expires_at: readOptStr(raw, "expires_at"),
    created_at: readOptStr(raw, "created_at"),
    credential_number: readOptStr(raw, "credential_number"),
    document_storage_key: readOptStr(raw, "document_storage_key"),
    review_note: readOptStr(raw, "review_note"),
    signed_document_url: readOptStr(raw, "signed_document_url"),
  };
}

function maskPanLast4(panLast4: string | null, panMaskedRaw: string | null): string | null {
  if (panMaskedRaw && panMaskedRaw.startsWith("XXXXXX")) {
    return panMaskedRaw;
  }
  if (!panLast4) {
    return null;
  }
  const trimmed = panLast4.trim();
  const last4 = trimmed.slice(-4);
  return last4 ? `XXXXXX${last4}` : null;
}

export function parseCoachReviewItem(raw: unknown): AdminCoachReviewItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  const panLast4 = readOptStr(raw, "pan_last4");
  const panMasked = maskPanLast4(panLast4, readOptStr(raw, "pan_masked"));
  const credsRaw = Array.isArray(raw.credentials) ? raw.credentials : [];
  const credentials: AdminCoachCredentialItem[] = [];
  for (const entry of credsRaw) {
    const parsed = parseCoachCredential(entry);
    if (parsed) {
      credentials.push(parsed);
    }
  }

  return {
    id,
    user_id: readStr(raw, "user_id"),
    slug: readStr(raw, "slug"),
    display_name: readStr(raw, "display_name", "Coach") || "Coach",
    legal_name: readOptStr(raw, "legal_name"),
    headline: readStr(raw, "headline"),
    bio: readOptStr(raw, "bio"),
    specialties: readStrArray(raw.specialties),
    languages: readStrArray(raw.languages),
    country: readStr(raw, "country", "IN") || "IN",
    city: readStr(raw, "city"),
    verification_status: (readStr(raw, "verification_status", "pending") || "pending").toLowerCase(),
    is_accepting_clients: readBool(raw, "is_accepting_clients", false),
    pan_verified: readBool(raw, "pan_verified", false),
    pan_last4: panLast4 ? panLast4.slice(-4) : null,
    pan_masked: panMasked,
    gstin: readOptStr(raw, "gstin"),
    is_demo: readBool(raw, "is_demo", false),
    avg_rating: readOptNum(raw, "avg_rating"),
    review_count: readNonNegInt(raw, "review_count"),
    credentials,
    created_at: readOptStr(raw, "created_at"),
    updated_at: readOptStr(raw, "updated_at"),
  };
}

export function parseCoachReviewList(raw: unknown): readonly AdminCoachReviewItem[] {
  const rows = extractEnvelopeItems(raw);
  const items: AdminCoachReviewItem[] = [];
  for (const row of rows) {
    const parsed = parseCoachReviewItem(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  return items;
}

function parseOfferPrice(raw: unknown): AdminOfferPriceItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  const amountPaise = readNonNegInt(raw, "amount_paise");
  return {
    id,
    billing_period: readStr(raw, "billing_period", "monthly") || "monthly",
    currency: (readStr(raw, "currency", "INR") || "INR").toUpperCase(),
    amount_paise: amountPaise,
    amount_inr: readNonNegInt(raw, "amount_inr", Math.floor(amountPaise / 100)),
    tax_inclusive: readBool(raw, "tax_inclusive", true),
  };
}

export function parseOfferModerationItem(raw: unknown): AdminOfferModerationItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  const coachRaw = isRecord(raw.coach) ? raw.coach : {};
  const pricesRaw = Array.isArray(raw.prices) ? raw.prices : [];
  const prices: AdminOfferPriceItem[] = [];
  for (const entry of pricesRaw) {
    const parsed = parseOfferPrice(entry);
    if (parsed) {
      prices.push(parsed);
    }
  }

  return {
    id,
    coach_id: readStr(raw, "coach_id") || readStr(coachRaw, "id"),
    title: readStr(raw, "title", "Coaching Offer") || "Coaching Offer",
    offer_type: readStr(raw, "offer_type", "coach_pass") || "coach_pass",
    category: readStr(raw, "category"),
    specialty: readStr(raw, "specialty"),
    modality: readStr(raw, "modality", "hybrid") || "hybrid",
    summary: readStr(raw, "summary"),
    billing_rail: readStr(raw, "billing_rail", "razorpay_route") || "razorpay_route",
    is_active: readBool(raw, "is_active", false),
    is_demo: readBool(raw, "is_demo", false),
    moderation_status: (readStr(raw, "moderation_status", "approved") || "approved").toLowerCase(),
    coach_display_name: readStr(coachRaw, "display_name", "Coach") || "Coach",
    coach_city: readStr(coachRaw, "city"),
    coach_verification_status: (readStr(coachRaw, "verification_status", "pending") || "pending").toLowerCase(),
    prices,
    created_at: readOptStr(raw, "created_at"),
  };
}

export function parseOfferModerationList(raw: unknown): readonly AdminOfferModerationItem[] {
  const rows = extractEnvelopeItems(raw);
  const items: AdminOfferModerationItem[] = [];
  for (const row of rows) {
    const parsed = parseOfferModerationItem(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  return items;
}

export function parseReconciliationReport(raw: unknown): ReconciliationReport {
  const src = isRecord(raw) ? raw : {};
  const globalDebits = readNonNegInt(src, "global_debits_paise");
  const globalCredits = readNonNegInt(src, "global_credits_paise");
  const discrepancyPaise = readNonNegInt(src, "discrepancy_paise");
  const ledgerImbalance = readSignedInt(src, "ledger_imbalance_paise", globalDebits - globalCredits);
  const isReconciled =
    readBool(src, "is_reconciled", false) &&
    discrepancyPaise === 0 &&
    ledgerImbalance === 0 &&
    globalDebits === globalCredits;

  return {
    is_reconciled: isReconciled,
    discrepancy_paise: discrepancyPaise,
    global_debits_paise: globalDebits,
    global_credits_paise: globalCredits,
    ledger_imbalance_paise: ledgerImbalance,
    cash_clearing_net_paise: readSignedInt(src, "cash_clearing_net_paise"),
    active_enrollments_count: readNonNegInt(src, "active_enrollments_count"),
    refunded_enrollments_count: readNonNegInt(src, "refunded_enrollments_count"),
    active_enrollments_gross_paise: readNonNegInt(src, "active_enrollments_gross_paise"),
    payment_transactions_count: readNonNegInt(src, "payment_transactions_count"),
    payment_transactions_captured_paise: readNonNegInt(src, "payment_transactions_captured_paise"),
    enrollment_vs_ledger_discrepancy_paise: readSignedInt(src, "enrollment_vs_ledger_discrepancy_paise"),
    payment_tx_vs_ledger_discrepancy_paise: readSignedInt(src, "payment_tx_vs_ledger_discrepancy_paise"),
    coach_payable_net_paise: readSignedInt(src, "coach_payable_net_paise"),
    pending_payouts_net_paise: readNonNegInt(src, "pending_payouts_net_paise"),
    settled_payouts_net_paise: readNonNegInt(src, "settled_payouts_net_paise"),
    payout_liability_discrepancy_paise: readSignedInt(src, "payout_liability_discrepancy_paise"),
    checked_at: readOptStr(src, "checked_at"),
  };
}

export function parseEnrollmentRefundResult(raw: unknown): EnrollmentRefundResult {
  const src = isRecord(raw) ? raw : {};
  return {
    already_refunded: readBool(src, "already_refunded", false),
    enrollment_id: readStr(src, "enrollment_id"),
    status: readStr(src, "status", "refunded") || "refunded",
    refund_journal_id: readStr(src, "refund_journal_id"),
    reversed_entries_count: readNonNegInt(src, "reversed_entries_count"),
    payout_status: readOptStr(src, "payout_status"),
  };
}
