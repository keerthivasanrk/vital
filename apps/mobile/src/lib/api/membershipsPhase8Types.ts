export type PlanCode = "free" | "plus" | "pro" | "plus_annual";
export type MembershipBillingProvider = "sandbox" | "razorpay" | "revenuecat" | "internal" | "dual";
export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "grace_period"
  | "cancelled"
  | "expired"
  | "refunded"
  | "past_due";
export type DiscountTier = "none" | "student";

export interface PlanEntitlements {
  readonly core_health_tracking: boolean;
  readonly ai_food_scans_per_day: number;
  readonly coach_messages_per_day: number;
  readonly vita_voice_minutes_per_day: number;
  readonly advanced_meal_customization: boolean;
  readonly advanced_health_analytics: boolean;
  readonly weekly_pdf_reports: boolean;
  readonly cosmetic_flex_presets: boolean;
  readonly ai_coach_unlimited: boolean;
}

export interface PlanDiscountMetadata {
  readonly student_discount_bps: number;
  readonly student_price_paise: number;
  readonly ppp_regions: readonly string[];
}

export interface MembershipPlanItem {
  readonly id?: string;
  readonly code?: PlanCode | string;
  readonly name: string;
  readonly description?: string;
  readonly billing_period: string;
  readonly price_paise?: number;
  readonly price_inr: number;
  readonly monthly_equivalent_inr?: number;
  readonly currency?: string;
  readonly provider_product_id?: string;
  readonly entitlements?: PlanEntitlements;
  readonly discounts?: PlanDiscountMetadata;
  readonly is_active?: boolean;
  readonly sort_order?: number;
}

export interface PlansCatalogResponse {
  readonly plans: Readonly<Record<string, MembershipPlanItem>>;
  readonly items?: readonly MembershipPlanItem[];
}

export interface EntitlementRow {
  readonly id: string;
  readonly feature_key: string;
  readonly value: boolean | number | string | Readonly<Record<string, unknown>>;
  readonly value_json?: Readonly<Record<string, unknown>>;
  readonly source: string;
  readonly plan_code: string | null;
  readonly is_active: boolean;
  readonly expires_at: string | null;
}

export interface SubscriptionState {
  readonly plan_code: PlanCode | string;
  readonly price_inr: number;
  readonly status: SubscriptionStatus | string;
  readonly provider?: MembershipBillingProvider | string;
  readonly provider_subscription_id?: string | null;
  readonly billing_period?: string;
  readonly price_paise?: number;
  readonly entitlements?: PlanEntitlements;
  readonly server_entitlements?: readonly EntitlementRow[];
  readonly cancel_at_period_end?: boolean;
  readonly grace_period_end?: string | null;
  readonly trial_end?: string | null;
  readonly started_at?: string | null;
  readonly current_period_end?: string | null;
  readonly active_billing_provider?: MembershipBillingProvider | string;
  readonly is_grace_period?: boolean;
  readonly grace_warning?: string | null;
}

export interface EntitlementsSummaryResponse {
  readonly user_id: string;
  readonly plan_code: PlanCode | string;
  readonly status: SubscriptionStatus | string;
  readonly cancel_at_period_end: boolean;
  readonly grace_period_end: string | null;
  readonly core_health_tracking_free: boolean;
  readonly effective: PlanEntitlements;
  readonly entitlements: readonly EntitlementRow[];
}

export interface SubscriptionCheckoutInput {
  readonly plan_code: PlanCode;
  readonly provider?: "sandbox" | "razorpay" | "revenuecat" | null;
  readonly discount_tier?: DiscountTier;
  readonly complete_sandbox_now?: boolean;
}

export interface SubscriptionCheckoutResponse {
  readonly settled: boolean;
  readonly provider: string;
  readonly is_sandbox: boolean;
  readonly order_id: string;
  readonly session_id: string;
  readonly plan_code?: string;
  readonly amount_paise: number;
  readonly currency: string;
  readonly checkout_payload: Readonly<Record<string, unknown>>;
  readonly subscription?: SubscriptionState;
}

export interface SubscriptionCheckoutConfirmInput {
  readonly order_id: string;
  readonly plan_code: Exclude<PlanCode, "free">;
  readonly payment_id?: string | null;
  readonly signature?: string | null;
  readonly confirm_token?: string | null;
  readonly provider?: "sandbox" | "razorpay" | null;
  readonly discount_tier?: DiscountTier;
}

export interface SubscriptionCheckoutConfirmResponse {
  readonly settled: boolean;
  readonly already_processed: boolean;
  readonly event_id: string;
  readonly is_sandbox: boolean;
  readonly subscription: SubscriptionState;
}

export interface SubscriptionCancelInput {
  readonly confirm?: boolean;
  readonly reason?: string | null;
}

export interface SubscriptionCancelResponse extends Partial<SubscriptionState> {
  readonly step: "confirm_required" | "cancelled_at_period_end" | string;
  readonly cancel_at_period_end: boolean;
  readonly current_period_end: string | null;
  readonly message?: string;
}

export interface SubscriptionRestoreResponse extends SubscriptionState {
  readonly restored: boolean;
}
