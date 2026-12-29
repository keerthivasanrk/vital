import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatBpsPercent,
  formatInrFromPaise,
  parseCoachReviewList,
  parseEnrollmentRefundResult,
  parseInvoiceList,
  parseLedgerList,
  parseOfferModerationList,
  parsePayoutItem,
  parsePayoutList,
  parseReconciliationReport,
} from "../apiParsersPhase8";

describe("apiParsersPhase8", () => {
  it("parses Coach KYC profile with masked PAN, GSTIN, and signed credential links", () => {
    const coaches = parseCoachReviewList({
      items: [
        {
          id: "coach-1", user_id: "user-coach-1", slug: "kavya-rd",
          display_name: "Kavya RD", legal_name: "Kavya Nutrition LLP",
          headline: "Evidence-led Indian meal planning",
          specialties: ["indian_meals", "medical_nutrition_therapy"], languages: ["en", "hi"],
          country: "IN", city: "Bengaluru", verification_status: "PENDING",
          is_accepting_clients: false, pan_verified: false, pan_last4: "1234",
          gstin: "29ABCDE1234F1Z5", is_demo: false, review_count: 3,
          credentials: [
            {
              id: "cred-1", credential_type: "dietitian", title: "IDA Registered Dietitian",
              issuer: "IDA", issued_year: 2021, verification_status: "pending",
              signed_document_url: "/media/vital-evidence-private/cred.pdf?sig=abc",
            },
            { id: "  ", title: "Invalid" },
          ],
          created_at: "2026-12-28T09:00:00Z",
        },
        { id: "   ", display_name: "Missing Id" },
        null,
      ],
    });

    assert.equal(coaches.length, 1);
    const coach = coaches[0];
    assert.ok(coach);
    assert.equal(coach.verification_status, "pending");
    assert.equal(coach.pan_last4, "1234");
    assert.equal(coach.pan_masked, "XXXXXX1234");
    assert.equal(coach.gstin, "29ABCDE1234F1Z5");
    assert.equal(coach.city, "Bengaluru");
    assert.equal(coach.credentials.length, 1);
    assert.equal(coach.credentials[0]?.credential_type, "dietitian");
    assert.equal(coach.credentials[0]?.signed_document_url, "/media/vital-evidence-private/cred.pdf?sig=abc");
  });

  it("parses LedgerEntry integer paise, directions, and rejects contradictory balanced summary", () => {
    const valid = parseLedgerList({
      items: [
        {
          id: "le-1", journal_id: "j-1", account_code: "cash:clearing", direction: "debit",
          amount_paise: 118000, currency: "inr", enrollment_id: "enr-1",
          reference_type: "enrollment_settlement", reference_id: "enr-1",
          description: "Enrollment capture", idempotency_key: "enr-1:cap",
          created_at: "2026-12-28T10:00:00Z",
        },
        {
          id: "le-2", journal_id: "j-1", account_code: "liability:coach_payable", direction: "CREDIT",
          amount_paise: 96524.9, currency: "INR", payout_id: "po-1",
          reference_type: "enrollment_settlement", reference_id: "enr-1",
          description: "Coach payable", idempotency_key: "enr-1:pay",
          created_at: "2026-12-28T10:00:00Z",
        },
        { id: "le-bad-dir", journal_id: "j-2", account_code: "tax:tds_194o", direction: "sideways", amount_paise: -500 },
      ],
      summary: { global_debits_paise: 118000, global_credits_paise: 118000, balanced: true },
    });

    assert.equal(valid.items.length, 3);
    assert.equal(valid.items[0]?.direction, "debit");
    assert.equal(valid.items[0]?.currency, "INR");
    assert.equal(valid.items[1]?.direction, "credit");
    assert.equal(valid.items[1]?.amount_paise, 96524);
    assert.equal(valid.items[2]?.direction, "unknown");
    assert.equal(valid.items[2]?.amount_paise, 0);
    assert.equal(valid.summary.balanced, true);

    const contradictory = parseLedgerList({
      items: [],
      summary: { global_debits_paise: 118000, global_credits_paise: 117900, balanced: true },
    });
    assert.equal(contradictory.summary.balanced, false);
  });

  it("parses Payout release fields, Sec 194-O / Sec 52 / GST 18% taxes, and formats INR", () => {
    const released = parsePayoutItem({
      id: "po-1", coach_id: "coach-1", coach_label: "Vikram Fitness Pvt Ltd", currency: "INR",
      gross_amount_paise: 499900, platform_commission_paise: 74985, gst_on_commission_paise: 13497,
      gst_tcs_paise: 2500, tds_194o_paise: 500, net_payout_paise: 408418,
      status: "SETTLED", provider: "razorpay", provider_payout_id: "pout_razorpay_abc123",
      tax_breakdown: {
        pan_verified: true, tds_194o_applied_bps: 10, tds_194o_exempt_applied: false,
        platform_commission_bps: 1500, gst_on_commission_bps: 1800, gst_tcs_bps: 50,
        ca_verification_notice: "Pending CA sign-off", last_admin_action: "release",
        last_admin_note: "T+7 settled", early_admin_release: false,
      },
      eligible_at: "2027-01-04T10:00:00Z", settled_at: "2027-01-04T11:00:00Z", created_at: "2026-12-28T10:00:00Z",
    });

    assert.ok(released);
    assert.equal(released.status, "settled");
    assert.equal(released.provider_payout_id, "pout_razorpay_abc123");
    assert.equal(released.gst_on_commission_paise, 13497);
    assert.equal(released.gst_tcs_paise, 2500);
    assert.equal(released.tds_194o_paise, 500);
    assert.equal(released.net_payout_paise, 408418);
    assert.equal(released.tax_breakdown.tds_194o_applied_bps, 10);
    assert.equal(released.tax_breakdown.gst_tcs_bps, 50);
    assert.equal(released.tax_breakdown.ca_verification_notice, "Pending CA sign-off");

    const nonPanList = parsePayoutList({
      items: [{
        id: "po-2", coach_label: "NoPan Coach", gross_amount_paise: 100000, tds_194o_paise: 5000,
        net_payout_paise: 73800, tax_breakdown: { pan_verified: false, tds_194o_applied_bps: 500 },
      }],
    });
    assert.equal(nonPanList[0]?.tax_breakdown.tds_194o_applied_bps, 500);
    assert.equal(formatBpsPercent(500), "5.00%");
    assert.equal(formatBpsPercent(10), "0.10%");
    assert.equal(formatInrFromPaise(408418), "₹4,084.18");
  });

  it("enforces Reconciliation discrepancy checks against inconsistent payloads", () => {
    const balanced = parseReconciliationReport({
      is_reconciled: true, discrepancy_paise: 0, global_debits_paise: 236000, global_credits_paise: 236000,
      ledger_imbalance_paise: 0, cash_clearing_net_paise: 118000, active_enrollments_count: 1,
      refunded_enrollments_count: 1, active_enrollments_gross_paise: 118000, payment_transactions_count: 1,
      payment_transactions_captured_paise: 118000, enrollment_vs_ledger_discrepancy_paise: 0,
      payment_tx_vs_ledger_discrepancy_paise: 0, coach_payable_net_paise: 96524, pending_payouts_net_paise: 96524,
      settled_payouts_net_paise: 0, payout_liability_discrepancy_paise: 0, checked_at: "2026-12-28T12:00:00Z",
    });
    assert.equal(balanced.is_reconciled, true);
    assert.equal(balanced.discrepancy_paise, 0);

    const mismatched = parseReconciliationReport({
      is_reconciled: true, discrepancy_paise: 500, global_debits_paise: 236000, global_credits_paise: 235500,
      ledger_imbalance_paise: 500, enrollment_vs_ledger_discrepancy_paise: -500,
    });
    assert.equal(mismatched.is_reconciled, false);
    assert.equal(mismatched.discrepancy_paise, 500);
    assert.equal(mismatched.enrollment_vs_ledger_discrepancy_paise, -500);
  });

  it("parses offers, SAC 999293 GST invoices, and enrollment refund results", () => {
    const offers = parseOfferModerationList({
      items: [{
        id: "off-1", coach_id: "coach-1", title: "PCOS & Metabolic Care", offer_type: "coach_pass",
        specialty: "medical_nutrition_therapy", modality: "hybrid", billing_rail: "razorpay_route",
        is_active: true, is_demo: false, moderation_status: "APPROVED",
        prices: [{ id: "pr-1", billing_period: "monthly", currency: "INR", amount_paise: 118000 }],
        coach: { id: "coach-1", display_name: "Kavya RD", city: "Bengaluru", verification_status: "verified" },
      }],
    });
    assert.equal(offers[0]?.moderation_status, "approved");
    assert.equal(offers[0]?.prices[0]?.amount_inr, 1180);

    const invoices = parseInvoiceList({
      items: [{
        id: "inv-1", invoice_number: "VTL-20261228-ABCD1234", recipient_name: "Meera Client",
        subtotal_paise: 100000, tax_paise: 18000, total_paise: 118000,
        tax_details: { sac_code: "999293", seller_legal_name: "Vikram Fitness Pvt Ltd", seller_gstin: "27PQRSX6789K1Z2" },
        status: "ISSUED",
      }],
    });
    assert.equal(invoices[0]?.sac_code, "999293");
    assert.equal(invoices[0]?.seller_gstin, "27PQRSX6789K1Z2");
    assert.equal(invoices[0]?.status, "issued");

    const refund = parseEnrollmentRefundResult({
      already_refunded: false, enrollment_id: "enr-2", status: "refunded",
      refund_journal_id: "j-ref-2", reversed_entries_count: 4, payout_status: "voided",
    });
    assert.equal(refund.status, "refunded");
    assert.equal(refund.payout_status, "voided");
    assert.equal(refund.reversed_entries_count, 4);
  });
});
