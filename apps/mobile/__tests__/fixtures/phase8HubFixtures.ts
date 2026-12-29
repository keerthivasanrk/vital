import type {
  CoachClientSummaryResponse,
  CoachCredentialPublic,
  CoachEarningsResponse,
  CoachHubClientItem,
  CoachMessageMetaResponse,
  CoachPrivateProfile,
  CoachProgramPushResponse,
  CoachVitaAssistDraftResponse,
  MarketplaceOffer,
} from "@/src/lib/api";
import { SAMPLE_COACH_SUMMARY, SAMPLE_OFFER_COACH_PASS } from "./phase8Fixtures";

export const SAMPLE_CRED_PENDING: CoachCredentialPublic = {
  id: "cred-pend-1",
  credential_type: "cpt",
  title: "ACE Certified Personal Trainer",
  issuer: "ACE Fitness",
  issued_year: 2024,
  verification_status: "pending",
  expires_at: null,
  created_at: "2026-12-29T05:00:00Z",
};

export const SAMPLE_CRED_VERIFIED: CoachCredentialPublic = {
  ...SAMPLE_CRED_PENDING,
  id: "cred-ver-1",
  verification_status: "verified",
};

export const SAMPLE_COACH_PRIVATE_PENDING: CoachPrivateProfile = {
  ...SAMPLE_COACH_SUMMARY,
  id: "coach-me-1",
  user_id: "u-1",
  slug: "meera-rao-u1",
  display_name: "Meera Rao",
  legal_name: "Meera Rao Fitness LLP",
  bio: "Strength & calisthenics habit coaching.",
  verification_status: "pending",
  pan_verified: false,
  pan_last4: "1234",
  pan_masked: "XXXXXX1234",
  gstin: "29ABCDE1234F1Z5",
  credentials: [SAMPLE_CRED_PENDING],
  created_at: "2026-12-29T05:00:00Z",
  updated_at: "2026-12-29T05:00:00Z",
  seller_disclosure: {
    ...SAMPLE_COACH_SUMMARY.seller_disclosure,
    seller_handle: "@meera-rao-u1",
    legal_name: "Meera Rao Fitness LLP",
    display_name: "Meera Rao",
    grievance_contact: "grievance@vital.in",
    is_demo: false,
    pan_masked: "XXXXXX1234",
    pan_verified: false,
  },
};

export const SAMPLE_COACH_PRIVATE_VERIFIED: CoachPrivateProfile = {
  ...SAMPLE_COACH_PRIVATE_PENDING,
  verification_status: "verified",
  pan_verified: true,
  credentials: [SAMPLE_CRED_VERIFIED],
};

export const SAMPLE_CREATED_BLUEPRINT_OFFER: MarketplaceOffer = {
  ...SAMPLE_OFFER_COACH_PASS,
  id: "offer-bp-1",
  coach_id: "coach-me-1",
  title: "6-Week Bodyweight Blueprint",
  offer_type: "blueprint",
  category: "blueprint",
  billing_rail: "razorpay_subscriptions",
  is_demo: false,
  demo_badge: null,
  prices: [
    { id: "price-bp-1", billing_period: "program", currency: "INR", amount_paise: 249900, amount_inr: 2499, tax_inclusive: true },
  ],
};

export const SAMPLE_CLIENT_UNGRANTED: CoachHubClientItem = {
  enrollment_id: "enr-ungranted",
  client_user_id: "u-client-1",
  client_display_name: "Kabir Verma",
  offer_id: "offer-bp-1",
  offer_title: "6-Week Bodyweight Blueprint",
  enrollment_status: "active",
  consent_granted: false,
  granted_scopes: [],
  consent_status: "inactive",
  consent_expires_at: null,
  starts_at: "2026-12-28T05:00:00Z",
  ends_at: "2027-01-28T05:00:00Z",
};

export const SAMPLE_CLIENT_CONSENTED: CoachHubClientItem = {
  ...SAMPLE_CLIENT_UNGRANTED,
  enrollment_id: "enr-consented",
  client_user_id: "u-client-2",
  client_display_name: "Ananya Iyer",
  consent_granted: true,
  granted_scopes: ["meals", "workouts", "measurements", "checkins"],
  consent_status: "active",
  consent_expires_at: "2027-01-28T05:00:00Z",
};

export const SAMPLE_CLIENT_SUMMARY: CoachClientSummaryResponse = {
  enrollment_id: "enr-consented",
  client_user_id: "u-client-2",
  client_display_name: "Ananya Iyer",
  granted_scopes: ["meals", "workouts", "measurements", "checkins"],
  include_body_metrics: false,
  no_numbers_mode: true,
  sections: {
    workouts: { completed_sessions_7d: 3, completed_sessions_30d: 12, total_active_minutes_7d: 135, latest_workout_title: "Calisthenics Push Flow" },
    meals: { meals_logged_7d: 14, days_with_meals_7d: 5, consistency_band: "steady", no_numbers_mode: true },
    measurements: { numbers_hidden: true, no_numbers_mode: true, adherence_status: "logged" },
    checkins: { sleep_logs_7d: 6, sleep_avg_hours_7d: 7.4 },
  },
  non_diagnostic_notice: "Wellness coaching overview only; not medical diagnosis or treatment.",
};

export const SAMPLE_VITA_DRAFT: CoachVitaAssistDraftResponse = {
  draft_id: "draft-1",
  enrollment_id: "enr-consented",
  granted_scopes: ["meals", "workouts", "measurements", "checkins"],
  draft_summary: "Ananya Iyer completed 3 workout session(s) in the last 7 days.",
  suggested_adjustments: ["Celebrate consistency and reinforce progressive form cues."],
  is_ai_assisted: true,
  ai_drafted: true,
  disclosure: "Drafted with VITA Coach Assist · Coach review required before sending",
  ai_attribution_label: "Drafted with VITA Coach Assist · Coach review required before sending",
  requires_coach_review: true,
};

export const SAMPLE_MESSAGE_META: CoachMessageMetaResponse = {
  id: "meta-msg-1",
  enrollment_id: "enr-consented",
  message_kind: "vita_assist_draft",
  is_ai_assisted: true,
  ai_drafted: true,
  ai_attribution_label: "Drafted with VITA Coach Assist · Coach review required before sending",
  coach_edited: true,
  safety_filtered: false,
  created_at: "2026-12-29T05:10:00Z",
};

export const SAMPLE_PROGRAM_PUSH: CoachProgramPushResponse = {
  meta_id: "meta-push-1",
  meta_kind: "program_push",
  enrollment_id: "enr-consented",
  inbox_message_id: "inbox-msg-1",
  proposed_workout_plan_id: null,
  title: "Week 2 Gentle Mobility",
  plan_kind: "workout",
  plan_payload: { source: "coach_hub" },
  client_summary: "Week 2 Gentle Mobility. Keep joints comfortable and pace calm.",
  is_ai_assisted: true,
  ai_drafted: true,
  ai_attribution_label: "Drafted with VITA Coach Assist · Coach review required before sending",
  safety_filtered: false,
  outbox_event_type: "COACH_PROGRAM_PUSHED",
  created_at: "2026-12-29T05:12:00Z",
};

export const SAMPLE_COACH_EARNINGS: CoachEarningsResponse = {
  coach_id: "coach-me-1",
  currency: "INR",
  pan_verified: true,
  pan_last4: "1234",
  gstin: "29ABCDE1234F1Z5",
  payouts_enabled: true,
  ca_verification_notice:
    "Pending Chartered Accountant (CA) legal/tax sign-off before enabling live coach payouts (Sec 194-O TDS / CGST Sec 52 TCS).",
  summary: {
    gross_amount_paise: 1000000,
    platform_commission_paise: 150000,
    gst_on_commission_paise: 27000,
    gst_tcs_paise: 5000,
    tds_194o_paise: 1000,
    net_earnings_paise: 817000,
    pending_payout_paise: 817000,
    settled_payout_paise: 0,
    voided_gross_paise: 0,
    payout_count: 1,
    invoice_count: 1,
  },
  payouts: [
    {
      id: "pout-1",
      coach_id: "coach-me-1",
      currency: "INR",
      gross_amount_paise: 1000000,
      platform_commission_paise: 150000,
      gst_on_commission_paise: 27000,
      gst_tcs_paise: 5000,
      tds_194o_paise: 1000,
      net_payout_paise: 817000,
      status: "pending",
      provider: "razorpay_route",
      provider_payout_id: null,
      eligible_at: "2027-01-05T05:00:00Z",
      settled_at: null,
      created_at: "2026-12-29T05:00:00Z",
    },
  ],
  invoices: [
    {
      id: "inv-1",
      invoice_number: "VIT-2026-0001",
      invoice_kind: "coach_commission",
      recipient_name: "Meera Rao Fitness LLP",
      currency: "INR",
      subtotal_paise: 150000,
      tax_paise: 27000,
      total_paise: 177000,
      status: "issued",
      issued_at: "2026-12-29T05:00:00Z",
    },
  ],
};
