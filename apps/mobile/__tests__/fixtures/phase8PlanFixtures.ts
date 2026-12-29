import type {
  EntitlementsSummaryResponse,
  PlanEntitlements,
  PlansCatalogResponse,
  SubscriptionCheckoutConfirmResponse,
  SubscriptionCheckoutResponse,
  SubscriptionRestoreResponse,
  SubscriptionState,
} from "@/src/lib/api";

function makeEnt(scans: number, msgs: number, voice: number, plus: boolean, unlimited = false): PlanEntitlements {
  return {
    core_health_tracking: true,
    ai_food_scans_per_day: scans,
    coach_messages_per_day: msgs,
    vita_voice_minutes_per_day: voice,
    advanced_meal_customization: plus,
    advanced_health_analytics: plus,
    weekly_pdf_reports: plus,
    cosmetic_flex_presets: plus,
    ai_coach_unlimited: unlimited,
  };
}

export const SAMPLE_PLANS_CATALOG: PlansCatalogResponse = {
  items: [
    {
      id: "plan-free", code: "free", name: "Free", billing_period: "forever",
      description: "Core health tracking, safety guardrails, and DPDP privacy always free.",
      price_paise: 0, price_inr: 0, monthly_equivalent_inr: 0, currency: "INR",
      provider_product_id: "vital_free", entitlements: makeEnt(3, 5, 5, false),
      discounts: { student_discount_bps: 0, student_price_paise: 0, ppp_regions: ["IN"] },
      is_active: true, sort_order: 0,
    },
    {
      id: "plan-plus", code: "plus", name: "Plus Monthly", billing_period: "monthly",
      description: "Higher AI food scan quotas, analytics, and weekly PDF summaries.",
      price_paise: 29900, price_inr: 299, monthly_equivalent_inr: 299, currency: "INR",
      provider_product_id: "vital_plus_monthly", entitlements: makeEnt(25, 30, 20, true),
      discounts: { student_discount_bps: 3000, student_price_paise: 20930, ppp_regions: ["IN"] },
      is_active: true, sort_order: 1,
    },
    {
      id: "plan-annual", code: "plus_annual", name: "Plus Annual", billing_period: "annual",
      description: "Annual Plus convenience membership with predictable savings.",
      price_paise: 249900, price_inr: 2499, monthly_equivalent_inr: 208, currency: "INR",
      provider_product_id: "vital_plus_annual", entitlements: makeEnt(30, 40, 25, true),
      discounts: { student_discount_bps: 3000, student_price_paise: 174930, ppp_regions: ["IN"] },
      is_active: true, sort_order: 2,
    },
    {
      id: "plan-pro", code: "pro", name: "Pro Monthly", billing_period: "monthly",
      description: "Maximum scan capacity, extended VITA voice/coach caps, and flex presets.",
      price_paise: 59900, price_inr: 599, monthly_equivalent_inr: 599, currency: "INR",
      provider_product_id: "vital_pro_monthly", entitlements: makeEnt(100, 100, 60, true, true),
      discounts: { student_discount_bps: 3000, student_price_paise: 41930, ppp_regions: ["IN"] },
      is_active: true, sort_order: 3,
    },
  ],
  plans: {},
};

export const SAMPLE_SUB_FREE: SubscriptionState = {
  plan_code: "free", price_inr: 0, price_paise: 0, status: "active", provider: "internal",
  billing_period: "forever", active_billing_provider: "sandbox", cancel_at_period_end: false,
  is_grace_period: false, grace_warning: null, current_period_end: null,
};

export const SAMPLE_SUB_PLUS_ACTIVE: SubscriptionState = {
  plan_code: "plus", price_inr: 299, price_paise: 29900, status: "active", provider: "sandbox",
  billing_period: "monthly", active_billing_provider: "sandbox", cancel_at_period_end: false,
  is_grace_period: false, grace_warning: null, current_period_end: "2027-01-29T00:00:00Z",
};

export const SAMPLE_SUB_PLUS_GRACE: SubscriptionState = {
  ...SAMPLE_SUB_PLUS_ACTIVE,
  status: "grace_period",
  is_grace_period: true,
  grace_period_end: "2027-01-03T00:00:00Z",
  grace_warning: "Payment issue detected; convenience perks stay active during your 5-day grace period.",
};

export const SAMPLE_ENTITLEMENTS_FREE: EntitlementsSummaryResponse = {
  user_id: "u-1", plan_code: "free", status: "active", cancel_at_period_end: false,
  grace_period_end: null, core_health_tracking_free: true,
  effective: makeEnt(3, 5, 5, false), entitlements: [],
};

export const SAMPLE_CHECKOUT_SANDBOX: SubscriptionCheckoutResponse = {
  settled: false, provider: "sandbox", is_sandbox: true, order_id: "order_sbx_12345678",
  session_id: "cs_sbx_abcdef", plan_code: "plus", amount_paise: 20930, currency: "INR",
  checkout_payload: { sandbox_confirm_token: "sbx_tok_001", is_sandbox: true },
};

export const SAMPLE_CHECKOUT_CONFIRMED: SubscriptionCheckoutConfirmResponse = {
  settled: true, already_processed: false, event_id: "evt_sbx_order_sbx_12345678",
  is_sandbox: true, subscription: SAMPLE_SUB_PLUS_ACTIVE,
};

export const SAMPLE_RESTORE_RESULT: SubscriptionRestoreResponse = {
  ...SAMPLE_SUB_PLUS_ACTIVE,
  restored: true,
};
