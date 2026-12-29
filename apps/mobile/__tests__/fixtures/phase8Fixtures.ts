import type {
  CoachPublicDetail,
  CoachSummary,
  ConsentGrantSummary,
  EnrollmentCheckoutResponse,
  MarketplaceEnrollment,
  MarketplaceOffer,
} from "@/src/lib/api";

export * from "./phase8PlanFixtures";

export const SAMPLE_COACH_SUMMARY: CoachSummary = {
  id: "coach-1",
  slug: "vital",
  display_name: "VITAL Coach Collective (@vital)",
  headline: "Calm strength, calisthenics, and habit sustainability",
  specialties: ["calisthenics", "strength", "mobility"],
  languages: ["en", "hi"],
  country: "IN",
  city: "Bengaluru",
  verification_status: "verified",
  is_accepting_clients: true,
  avg_rating: 4.9,
  review_count: 14,
  is_demo: true,
  demo_badge: "Demo Sample Coach",
  active_offers_count: 2,
  seller_disclosure: {
    seller_handle: "@vital",
    legal_name: "VITAL Wellness Collective Pvt Ltd",
    display_name: "VITAL Coach Collective (@vital)",
    country: "IN",
    city: "Bengaluru",
    grievance_contact: "grievance@vital.app",
    grievance_officer: "R. Deshmukh",
    grievance_address: "Indiranagar, Bengaluru 560038",
    scope_acknowledgement: "Non-diagnostic coaching and wellness education only.",
    zero_supplements_pledge: true,
    ecommerce_rules_2020_compliant: true,
    is_demo: true,
    pan_masked: "XXXXXX0000",
    pan_verified: true,
  },
};

export const SAMPLE_OFFER_COACH_PASS: MarketplaceOffer = {
  id: "offer-1",
  coach_id: "coach-1",
  title: "VITAL Coach Pass — Strength & Rhythm",
  offer_type: "coach_pass",
  category: "coach_pass",
  specialty: "strength",
  modality: "hybrid",
  tags: ["strength", "calisthenics"],
  summary: "Weekly form feedback and sustainable habit adjustments.",
  deliverables: ["Weekly check-in", "Consent-first plan review", "0-supplement pledge"],
  refund_policy_summary: "7-day transparent cancellation before first check-in",
  duration_weeks: 4,
  max_active_clients: 25,
  billing_rail: "revenuecat_iap",
  available_rails: ["revenuecat_iap", "google_play_ucb"],
  is_active: true,
  is_demo: true,
  demo_badge: "Demo Sample Coach",
  prices: [
    { id: "price-1", billing_period: "monthly", currency: "INR", amount_paise: 199900, amount_inr: 1999, tax_inclusive: true },
  ],
  coach: SAMPLE_COACH_SUMMARY,
  seller_disclosure: SAMPLE_COACH_SUMMARY.seller_disclosure,
  created_at: "2026-12-28T08:00:00Z",
};

export const SAMPLE_COACH_DETAIL: CoachPublicDetail = {
  ...SAMPLE_COACH_SUMMARY,
  bio: "Official VITAL sample storefront illustrating transparent E-Commerce Rules 2020 disclosures.",
  pan_verified: true,
  pan_last4: "0000",
  pan_masked: "XXXXXX0000",
  verified_credentials: [
    {
      id: "cred-1",
      credential_type: "cpt",
      title: "ACE Certified Personal Trainer",
      issuer: "ACE",
      issued_year: 2023,
      verification_status: "verified",
      expires_at: null,
      created_at: "2026-12-28T08:00:00Z",
    },
  ],
  offers: [SAMPLE_OFFER_COACH_PASS],
  reviews: [
    {
      id: "rev-1",
      rating: 5,
      comment: "Clear weekly structure with zero pressure.",
      author_display_name: "Meera Nair",
      is_verified_client: true,
      created_at: "2026-12-28T09:00:00Z",
    },
  ],
};

export const SAMPLE_CONSENT_UNTICKED: ConsentGrantSummary = {
  id: "cg-1", enrollment_id: "enr-1", granted: false, scopes: [],
  include_body_metrics: false, status: "inactive", expires_at: null, revoked_at: null,
};

export const SAMPLE_CONSENT_GRANTED: ConsentGrantSummary = {
  id: "cg-1", enrollment_id: "enr-1", granted: true, scopes: ["meals", "workouts"],
  include_body_metrics: false, status: "active", expires_at: "2027-03-29T00:00:00Z", revoked_at: null,
};

export const SAMPLE_CONSENT_REVOKED: ConsentGrantSummary = {
  id: "cg-1", enrollment_id: "enr-1", granted: false, scopes: [],
  include_body_metrics: false, status: "revoked", expires_at: null, revoked_at: "2026-12-29T05:15:00Z",
};

export const SAMPLE_ENROLLMENT_UNTICKED: MarketplaceEnrollment = {
  id: "enr-1", client_user_id: "u-1", coach_id: "coach-1",
  coach_display_name: "VITAL Coach Collective (@vital)", offer_id: "offer-1",
  offer_title: "VITAL Coach Pass — Strength & Rhythm", offer_price_id: "price-1",
  status: "active", payment_provider: "sandbox", gross_amount_paise: 199900, currency: "INR",
  starts_at: "2026-12-29T05:00:00Z", ends_at: "2027-01-26T05:00:00Z",
  created_at: "2026-12-29T05:00:00Z", consent_grant: SAMPLE_CONSENT_UNTICKED,
};

export const SAMPLE_ENROLLMENT_RESPONSE: EnrollmentCheckoutResponse = {
  ...SAMPLE_ENROLLMENT_UNTICKED,
  billing_rail: "revenuecat_iap",
  is_sandbox: true,
  pricing_breakdown: {
    currency: "INR", billing_period: "monthly", tax_inclusive: true,
    gst_rate_bps: 1800, subtotal_paise: 169407, gst_paise: 30493, total_paise: 199900,
  },
  checkout_descriptor: {
    order_id: "enr_ord_abc123", provider: "sandbox",
    billing_rail: "revenuecat_iap", amount_paise: 199900, currency: "INR", is_sandbox: true,
  },
  financials: null,
};
