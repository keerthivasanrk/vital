import type { MarketplaceBillingRail } from "@/src/lib/api/marketplacePhase8EnrollmentTypes";

export * from "@/src/lib/api/marketplacePhase8HubTypes";
export * from "@/src/lib/api/marketplacePhase8EnrollmentTypes";

export type MarketplaceOfferType = "coach_pass" | "crew" | "blueprint" | "sprint" | "session";
export type CoachVerificationStatus = "pending" | "verified" | "rejected" | "suspended";

export interface CoachSellerDisclosure {
  readonly seller_handle: string;
  readonly legal_name: string;
  readonly display_name: string;
  readonly country: string;
  readonly city: string | null;
  readonly grievance_contact: string;
  readonly grievance_officer: string;
  readonly grievance_address: string;
  readonly scope_acknowledgement: string;
  readonly zero_supplements_pledge: boolean;
  readonly ecommerce_rules_2020_compliant: boolean;
  readonly is_demo: boolean;
  readonly pan_masked?: string | null;
  readonly pan_verified?: boolean;
}

export interface CoachCredentialPublic {
  readonly id: string;
  readonly credential_type: string;
  readonly title: string;
  readonly issuer: string;
  readonly issued_year: number | null;
  readonly verification_status: string;
  readonly expires_at: string | null;
  readonly created_at: string;
  readonly credential_number?: string | null;
  readonly document_storage_key?: string | null;
  readonly review_note?: string | null;
  readonly signed_document_url?: string | null;
}

export interface CoachSummary {
  readonly id: string;
  readonly slug: string;
  readonly display_name: string;
  readonly headline: string;
  readonly specialties: readonly string[];
  readonly languages: readonly string[];
  readonly country: string;
  readonly city: string | null;
  readonly verification_status: CoachVerificationStatus | string;
  readonly is_accepting_clients: boolean;
  readonly avg_rating: number;
  readonly review_count: number;
  readonly is_demo: boolean;
  readonly demo_badge?: string | null;
  readonly active_offers_count?: number;
  readonly seller_disclosure: CoachSellerDisclosure;
}

export interface CoachPrivateProfile extends CoachSummary {
  readonly user_id: string;
  readonly legal_name: string | null;
  readonly bio: string;
  readonly pan_verified: boolean;
  readonly pan_last4: string | null;
  readonly pan_masked: string | null;
  readonly gstin: string | null;
  readonly credentials: readonly CoachCredentialPublic[];
  readonly created_at: string;
  readonly updated_at: string;
}

export interface MarketplaceOfferPrice {
  readonly id: string;
  readonly billing_period: string;
  readonly currency: string;
  readonly amount_paise: number;
  readonly amount_inr: number;
  readonly tax_inclusive: boolean;
}

export interface MarketplaceOffer {
  readonly id: string;
  readonly coach_id: string;
  readonly title: string;
  readonly offer_type: MarketplaceOfferType | string;
  readonly category: string;
  readonly specialty: string;
  readonly modality: string;
  readonly tags: readonly string[];
  readonly summary: string;
  readonly deliverables: readonly string[];
  readonly refund_policy_summary: string;
  readonly duration_weeks: number;
  readonly max_active_clients: number;
  readonly billing_rail: MarketplaceBillingRail | string;
  readonly available_rails: readonly string[];
  readonly is_active: boolean;
  readonly is_demo: boolean;
  readonly demo_badge: string | null;
  readonly prices: readonly MarketplaceOfferPrice[];
  readonly coach: CoachSummary;
  readonly seller_disclosure: CoachSellerDisclosure;
  readonly created_at: string;
}

export interface CoachVerifiedReview {
  readonly id: string;
  readonly rating: number;
  readonly comment: string;
  readonly author_display_name: string;
  readonly is_verified_client: boolean;
  readonly created_at: string;
}

export interface CoachPublicDetail extends CoachSummary {
  readonly bio: string;
  readonly pan_verified?: boolean;
  readonly pan_last4?: string | null;
  readonly pan_masked?: string | null;
  readonly verified_credentials: readonly CoachCredentialPublic[];
  readonly offers: readonly MarketplaceOffer[];
  readonly reviews: readonly CoachVerifiedReview[];
}

export interface CoachListQuery {
  readonly query?: string;
  readonly specialty?: string;
  readonly language?: string;
  readonly includeDemo?: boolean;
}

export interface OfferListQuery {
  readonly query?: string;
  readonly category?: string;
  readonly offerType?: string;
  readonly language?: string;
  readonly modality?: string;
  readonly maxPriceInr?: number;
  readonly verifiedOnly?: boolean;
  readonly includeDemo?: boolean;
}
