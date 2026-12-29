export interface CoachCredentialInput {
  readonly credential_type: string;
  readonly title: string;
  readonly issuer: string;
  readonly credential_number?: string | null;
  readonly issued_year?: number | null;
  readonly document_storage_key?: string | null;
}

export interface CoachApplyInput {
  readonly display_name: string;
  readonly legal_name: string;
  readonly slug?: string | null;
  readonly headline?: string;
  readonly bio?: string;
  readonly specialties?: readonly string[];
  readonly languages?: readonly string[];
  readonly country?: string;
  readonly city?: string | null;
  readonly pan_number?: string | null;
  readonly gstin?: string | null;
  readonly grievance_contact_email?: string | null;
  readonly scope_acknowledged?: boolean;
  readonly zero_supplements_pledge?: boolean;
  readonly is_accepting_clients?: boolean;
  readonly credentials?: readonly CoachCredentialInput[];
}

export interface CoachCredentialUploadInput {
  readonly credential_type: string;
  readonly title: string;
  readonly issuer: string;
  readonly credential_number?: string | null;
  readonly issued_year?: number | null;
  readonly filename?: string;
  readonly content_base64?: string | null;
}

export interface CoachOfferPriceInput {
  readonly billing_period: "one_time" | "weekly" | "monthly" | "program" | "annual";
  readonly currency?: string;
  readonly amount_paise: number;
  readonly tax_inclusive?: boolean;
}

export interface CoachOfferCreateInput {
  readonly title: string;
  readonly offer_type: "coach_pass" | "crew" | "blueprint" | "sprint" | "session";
  readonly category?: string | null;
  readonly specialty?: string;
  readonly modality?: string;
  readonly tags?: readonly string[];
  readonly summary?: string;
  readonly deliverables?: readonly string[];
  readonly refund_policy_summary?: string;
  readonly duration_weeks?: number;
  readonly max_active_clients?: number;
  readonly billing_rail?:
    | "revenuecat_iap"
    | "razorpay_route"
    | "razorpay_subscriptions"
    | "google_play_ucb"
    | null;
  readonly prices: readonly CoachOfferPriceInput[];
}

export interface CoachHubClientItem {
  readonly enrollment_id: string;
  readonly client_user_id: string;
  readonly client_display_name: string;
  readonly offer_id: string | null;
  readonly offer_title: string | null;
  readonly enrollment_status: string;
  readonly consent_granted: boolean;
  readonly granted_scopes: readonly string[];
  readonly consent_status: string;
  readonly consent_expires_at: string | null;
  readonly starts_at: string | null;
  readonly ends_at: string | null;
}

export interface CoachHubClientsResponse {
  readonly coach_id: string;
  readonly clients: readonly CoachHubClientItem[];
}

export interface CoachClientSummaryResponse {
  readonly enrollment_id: string;
  readonly client_user_id: string;
  readonly client_display_name: string;
  readonly granted_scopes: readonly string[];
  readonly include_body_metrics: boolean;
  readonly no_numbers_mode: boolean;
  readonly sections: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly non_diagnostic_notice: string;
}

export interface CoachCheckInDraftInput {
  readonly focus_area?: "overall" | "workouts" | "meals" | "recovery";
  readonly coach_prompt?: string | null;
}

export interface CoachVitaAssistDraftResponse {
  readonly draft_id: string;
  readonly enrollment_id: string;
  readonly granted_scopes: readonly string[];
  readonly draft_summary: string;
  readonly suggested_adjustments: readonly string[];
  readonly is_ai_assisted: boolean;
  readonly ai_drafted: boolean;
  readonly disclosure: string;
  readonly ai_attribution_label: string;
  readonly requires_coach_review: boolean;
}

export interface CoachProgramPushInput {
  readonly title: string;
  readonly plan_kind?: "workout" | "meal" | "habit" | "hybrid";
  readonly plan_payload?: Readonly<Record<string, unknown>>;
  readonly note?: string;
  readonly is_ai_assisted?: boolean;
}

export interface CoachProgramPushResponse {
  readonly meta_id: string;
  readonly meta_kind: string;
  readonly enrollment_id: string;
  readonly inbox_message_id: string;
  readonly proposed_workout_plan_id: string | null;
  readonly title: string;
  readonly plan_kind: string;
  readonly plan_payload: Readonly<Record<string, unknown>>;
  readonly client_summary: string;
  readonly is_ai_assisted: boolean;
  readonly ai_drafted: boolean;
  readonly ai_attribution_label: string | null;
  readonly safety_filtered: boolean;
  readonly outbox_event_type: string;
  readonly created_at: string;
}

export interface CoachMessageMetaInput {
  readonly message_kind?: "check_in" | "program_push" | "vita_assist_draft" | "feedback";
  readonly content: string;
  readonly is_ai_assisted?: boolean;
  readonly coach_edited?: boolean;
  readonly inbox_message_id?: string | null;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface CoachMessageMetaResponse {
  readonly id: string;
  readonly enrollment_id: string;
  readonly message_kind: string;
  readonly is_ai_assisted: boolean;
  readonly ai_drafted: boolean;
  readonly ai_attribution_label: string | null;
  readonly coach_edited: boolean;
  readonly safety_filtered: boolean;
  readonly created_at: string;
}

export interface CoachPayoutItem {
  readonly id: string;
  readonly coach_id: string | null;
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
  readonly eligible_at: string | null;
  readonly settled_at: string | null;
  readonly created_at: string;
}

export interface CoachInvoiceItem {
  readonly id: string;
  readonly invoice_number: string;
  readonly invoice_kind: string;
  readonly recipient_name: string;
  readonly currency: string;
  readonly subtotal_paise: number;
  readonly tax_paise: number;
  readonly total_paise: number;
  readonly status: string;
  readonly issued_at: string;
}

export interface CoachEarningsResponse {
  readonly coach_id: string;
  readonly currency: string;
  readonly pan_verified: boolean;
  readonly pan_last4: string | null;
  readonly gstin: string | null;
  readonly payouts_enabled: boolean;
  readonly ca_verification_notice: string;
  readonly summary: {
    readonly gross_amount_paise: number;
    readonly platform_commission_paise: number;
    readonly gst_on_commission_paise: number;
    readonly gst_tcs_paise: number;
    readonly tds_194o_paise: number;
    readonly net_earnings_paise: number;
    readonly pending_payout_paise: number;
    readonly settled_payout_paise: number;
    readonly voided_gross_paise: number;
    readonly payout_count: number;
    readonly invoice_count: number;
  };
  readonly payouts: readonly CoachPayoutItem[];
  readonly invoices: readonly CoachInvoiceItem[];
}
