export type CoachConsentScope = "meals" | "workouts" | "measurements" | "checkins";
export type MarketplaceBillingRail =
  | "revenuecat_iap"
  | "razorpay_route"
  | "razorpay_subscriptions"
  | "google_play_ucb";

export interface ConsentGrantSummary {
  readonly id: string;
  readonly client_user_id?: string;
  readonly coach_id?: string;
  readonly enrollment_id?: string;
  readonly granted: boolean;
  readonly scopes: readonly CoachConsentScope[];
  readonly allowed_scopes_json?: readonly CoachConsentScope[];
  readonly include_body_metrics?: boolean;
  readonly status: string;
  readonly granted_at?: string | null;
  readonly expires_at: string | null;
  readonly revoked_at: string | null;
  readonly updated_at?: string | null;
}

export interface MarketplaceEnrollment {
  readonly id: string;
  readonly client_user_id: string;
  readonly coach_id: string | null;
  readonly coach_display_name: string | null;
  readonly offer_id: string | null;
  readonly offer_title: string | null;
  readonly offer_price_id: string | null;
  readonly status: string;
  readonly payment_provider: string;
  readonly gross_amount_paise: number;
  readonly currency: string;
  readonly starts_at: string | null;
  readonly ends_at: string | null;
  readonly created_at: string;
  readonly consent_grant: ConsentGrantSummary | null;
}

export interface EnrollmentPricingBreakdown {
  readonly currency: string;
  readonly billing_period: string;
  readonly tax_inclusive: boolean;
  readonly gst_rate_bps: number;
  readonly subtotal_paise: number;
  readonly gst_paise: number;
  readonly total_paise: number;
}

export interface EnrollmentCheckoutInput {
  readonly offer_id: string;
  readonly offer_price_id?: string | null;
  readonly billing_rail?: MarketplaceBillingRail | string | null;
  readonly provider?: "sandbox" | "razorpay" | "revenuecat" | null;
  readonly intake_answers?: Readonly<Record<string, unknown>>;
  readonly complete_now?: boolean | null;
  readonly complete_sandbox_now?: boolean | null;
}

export interface EnrollmentCheckoutResponse extends MarketplaceEnrollment {
  readonly billing_rail: string;
  readonly is_sandbox: boolean;
  readonly pricing_breakdown: EnrollmentPricingBreakdown;
  readonly checkout_descriptor: {
    readonly order_id: string;
    readonly provider: string;
    readonly billing_rail: string;
    readonly amount_paise: number;
    readonly currency: string;
    readonly is_sandbox: boolean;
  };
  readonly financials: Readonly<Record<string, unknown>> | null;
}

export interface ConsentGrantUpdateInput {
  readonly granted: boolean;
  readonly scopes: readonly CoachConsentScope[];
  readonly include_body_metrics?: boolean | null;
  readonly duration_days?: number;
}

export interface CoachReviewCreateInput {
  readonly enrollment_id: string;
  readonly rating: number;
  readonly comment: string;
}

export interface CoachReviewCreateResponse {
  readonly id: string;
  readonly coach_id: string;
  readonly enrollment_id: string;
  readonly rating: number;
  readonly comment: string;
  readonly is_verified_client: boolean;
  readonly coach_avg_rating: number;
  readonly coach_review_count: number;
  readonly created_at: string;
}

export interface SeedMarketplaceResponse {
  readonly seeded: boolean;
  readonly is_demo: boolean;
  readonly created_coaches: number;
  readonly created_offers: number;
  readonly verified_coaches_count: number;
  readonly active_offers_count: number;
}
