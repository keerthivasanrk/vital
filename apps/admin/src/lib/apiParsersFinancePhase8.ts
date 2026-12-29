import type {
  AdminInvoiceItem,
  AdminLedgerEntryItem,
  AdminLedgerListResponse,
  AdminPayoutItem,
  AdminPayoutTaxBreakdown,
  LedgerEntryDirection,
} from "./phase8AdminTypes";
import { isRecord } from "./problem";

export function readStr(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key];
  return typeof val === "string" ? val : fallback;
}

export function readOptStr(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

export function readNonNegInt(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.trunc(val) : fallback;
}

export function readSignedInt(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? Math.trunc(val) : fallback;
}

export function readOptNum(obj: Record<string, unknown>, key: string): number | null {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function readBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const val = obj[key];
  return typeof val === "boolean" ? val : fallback;
}

export function readStrArray(raw: unknown): readonly string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    .map((entry) => entry.trim());
}

export function extractEnvelopeItems(raw: unknown): readonly unknown[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (isRecord(raw) && Array.isArray(raw.items)) {
    return raw.items;
  }
  return [];
}

export function formatInrFromPaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const rupees = abs / 100;
  return `${sign}₹${rupees.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatBpsPercent(bps: number): string {
  const safe = Number.isFinite(bps) && bps >= 0 ? bps : 0;
  return `${(safe / 100).toFixed(2)}%`;
}

function parseLedgerDirection(raw: unknown): LedgerEntryDirection {
  if (typeof raw !== "string") {
    return "unknown";
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "debit" || normalized === "credit") {
    return normalized;
  }
  return "unknown";
}

function parseLedgerEntry(raw: unknown): AdminLedgerEntryItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    journal_id: readStr(raw, "journal_id"),
    account_code: readStr(raw, "account_code", "unknown") || "unknown",
    direction: parseLedgerDirection(raw.direction),
    amount_paise: readNonNegInt(raw, "amount_paise"),
    currency: (readStr(raw, "currency", "INR") || "INR").toUpperCase(),
    user_id: readOptStr(raw, "user_id"),
    coach_id: readOptStr(raw, "coach_id"),
    enrollment_id: readOptStr(raw, "enrollment_id"),
    payout_id: readOptStr(raw, "payout_id"),
    reference_type: readStr(raw, "reference_type", "manual") || "manual",
    reference_id: readStr(raw, "reference_id"),
    description: readStr(raw, "description"),
    idempotency_key: readStr(raw, "idempotency_key"),
    created_at: readOptStr(raw, "created_at"),
  };
}

export function parseLedgerList(raw: unknown): AdminLedgerListResponse {
  const rows = extractEnvelopeItems(raw);
  const items: AdminLedgerEntryItem[] = [];
  let fallbackDebits = 0;
  let fallbackCredits = 0;

  for (const row of rows) {
    const parsed = parseLedgerEntry(row);
    if (!parsed) {
      continue;
    }
    items.push(parsed);
    if (parsed.direction === "debit") {
      fallbackDebits += parsed.amount_paise;
    } else if (parsed.direction === "credit") {
      fallbackCredits += parsed.amount_paise;
    }
  }

  const rawSummary = isRecord(raw) && isRecord(raw.summary) ? raw.summary : null;
  const globalDebits = rawSummary
    ? readNonNegInt(rawSummary, "global_debits_paise", fallbackDebits)
    : fallbackDebits;
  const globalCredits = rawSummary
    ? readNonNegInt(rawSummary, "global_credits_paise", fallbackCredits)
    : fallbackCredits;
  const balancedFlag = rawSummary
    ? readBool(rawSummary, "balanced", globalDebits === globalCredits)
    : globalDebits === globalCredits;

  return {
    items,
    summary: {
      global_debits_paise: globalDebits,
      global_credits_paise: globalCredits,
      balanced: balancedFlag && globalDebits === globalCredits,
    },
  };
}

export function parseInvoiceList(raw: unknown): readonly AdminInvoiceItem[] {
  const rows = extractEnvelopeItems(raw);
  const items: AdminInvoiceItem[] = [];

  for (const row of rows) {
    if (!isRecord(row)) {
      continue;
    }
    const id = readStr(row, "id").trim();
    if (!id) {
      continue;
    }
    const taxDetails = isRecord(row.tax_details) ? row.tax_details : {};
    const seller = isRecord(taxDetails.seller) ? taxDetails.seller : {};
    items.push({
      id,
      invoice_number: readStr(row, "invoice_number", id) || id,
      invoice_kind: readStr(row, "invoice_kind", "coaching_enrollment") || "coaching_enrollment",
      user_id: readOptStr(row, "user_id"),
      coach_id: readOptStr(row, "coach_id"),
      enrollment_id: readOptStr(row, "enrollment_id"),
      payment_transaction_id: readOptStr(row, "payment_transaction_id"),
      recipient_name: readStr(row, "recipient_name", "VITAL Member") || "VITAL Member",
      currency: (readStr(row, "currency", "INR") || "INR").toUpperCase(),
      subtotal_paise: readNonNegInt(row, "subtotal_paise"),
      tax_paise: readNonNegInt(row, "tax_paise"),
      total_paise: readNonNegInt(row, "total_paise"),
      sac_code: readOptStr(taxDetails, "sac_code"),
      seller_legal_name: readOptStr(taxDetails, "seller_legal_name") ?? readOptStr(seller, "legal_name"),
      seller_city: readOptStr(taxDetails, "seller_city") ?? readOptStr(seller, "city"),
      seller_gstin: readOptStr(taxDetails, "seller_gstin") ?? readOptStr(seller, "gstin"),
      status: (readStr(row, "status", "issued") || "issued").toLowerCase(),
      issued_at: readOptStr(row, "issued_at"),
    });
  }
  return items;
}

function parsePayoutTaxBreakdown(raw: unknown): AdminPayoutTaxBreakdown {
  const src = isRecord(raw) ? raw : {};
  return {
    pan_verified: readBool(src, "pan_verified", false),
    tds_194o_applied_bps: readNonNegInt(src, "tds_194o_applied_bps"),
    tds_194o_exempt_applied: readBool(src, "tds_194o_exempt_applied", false),
    platform_commission_bps: readNonNegInt(src, "platform_commission_bps", 1500),
    gst_on_commission_bps: readNonNegInt(src, "gst_on_commission_bps", 1800),
    gst_tcs_bps: readNonNegInt(src, "gst_tcs_bps", 50),
    ca_verification_notice: readOptStr(src, "ca_verification_notice"),
    last_admin_action: readOptStr(src, "last_admin_action"),
    last_admin_note: readOptStr(src, "last_admin_note"),
    early_admin_release: readBool(src, "early_admin_release", false),
  };
}

export function parsePayoutItem(raw: unknown): AdminPayoutItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readStr(raw, "id").trim();
  if (!id) {
    return null;
  }
  return {
    id,
    coach_id: readOptStr(raw, "coach_id"),
    coach_user_id: readOptStr(raw, "coach_user_id"),
    coach_label: readStr(raw, "coach_label", "Coach") || "Coach",
    currency: (readStr(raw, "currency", "INR") || "INR").toUpperCase(),
    gross_amount_paise: readNonNegInt(raw, "gross_amount_paise"),
    platform_commission_paise: readNonNegInt(raw, "platform_commission_paise"),
    gst_on_commission_paise: readNonNegInt(raw, "gst_on_commission_paise"),
    gst_tcs_paise: readNonNegInt(raw, "gst_tcs_paise"),
    tds_194o_paise: readNonNegInt(raw, "tds_194o_paise"),
    net_payout_paise: readNonNegInt(raw, "net_payout_paise"),
    status: (readStr(raw, "status", "pending") || "pending").toLowerCase(),
    provider: readStr(raw, "provider", "sandbox") || "sandbox",
    provider_payout_id: readOptStr(raw, "provider_payout_id"),
    tax_breakdown: parsePayoutTaxBreakdown(raw.tax_breakdown),
    eligible_at: readOptStr(raw, "eligible_at"),
    settled_at: readOptStr(raw, "settled_at"),
    created_at: readOptStr(raw, "created_at"),
  };
}

export function parsePayoutList(raw: unknown): readonly AdminPayoutItem[] {
  const rows = extractEnvelopeItems(raw);
  const items: AdminPayoutItem[] = [];
  for (const row of rows) {
    const parsed = parsePayoutItem(row);
    if (parsed) {
      items.push(parsed);
    }
  }
  return items;
}
