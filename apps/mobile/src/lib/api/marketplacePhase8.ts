import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  CoachApplyInput,
  CoachCheckInDraftInput,
  CoachClientSummaryResponse,
  CoachCredentialPublic,
  CoachCredentialUploadInput,
  CoachEarningsResponse,
  CoachHubClientsResponse,
  CoachListQuery,
  CoachMessageMetaInput,
  CoachMessageMetaResponse,
  CoachOfferCreateInput,
  CoachPrivateProfile,
  CoachProgramPushInput,
  CoachProgramPushResponse,
  CoachPublicDetail,
  CoachReviewCreateInput,
  CoachReviewCreateResponse,
  CoachSummary,
  CoachVitaAssistDraftResponse,
  ConsentGrantSummary,
  ConsentGrantUpdateInput,
  EnrollmentCheckoutInput,
  EnrollmentCheckoutResponse,
  MarketplaceEnrollment,
  MarketplaceOffer,
  OfferListQuery,
  SeedMarketplaceResponse,
} from "@/src/lib/api/marketplacePhase8Types";

function buildQuery(entries: readonly (readonly [string, string | number | boolean | undefined])[]): string {
  const qs = new URLSearchParams();
  for (const [k, v] of entries) {
    if (v !== undefined && String(v).trim().length > 0) qs.set(k, String(v));
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

function makeEnrollIdempotencyKey(): string {
  return `enr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createMarketplacePhase8Methods(transport: VitalHttpTransport) {
  return {
    listCoaches(params?: CoachListQuery) {
      const qs = buildQuery([
        ["query", params?.query],
        ["specialty", params?.specialty],
        ["language", params?.language],
        ["include_demo", params?.includeDemo],
      ]);
      return transport.request<{ readonly items: readonly CoachSummary[] }>(`/marketplace/coaches${qs}`);
    },

    getCoachDetail(coachId: string) {
      return transport.request<CoachPublicDetail>(
        `/marketplace/coaches/${encodeURIComponent(coachId)}`
      );
    },

    listOffers(params?: OfferListQuery) {
      const qs = buildQuery([
        ["query", params?.query],
        ["category", params?.category],
        ["offer_type", params?.offerType],
        ["language", params?.language],
        ["modality", params?.modality],
        ["max_price_inr", params?.maxPriceInr],
        ["verified_only", params?.verifiedOnly],
        ["include_demo", params?.includeDemo],
      ]);
      return transport.request<{ readonly items: readonly MarketplaceOffer[] }>(`/marketplace/offers${qs}`);
    },

    seedMarketplaceDemo() {
      return transport.request<SeedMarketplaceResponse>("/marketplace/seed", { method: "POST" });
    },

    enrollInOffer(payload: EnrollmentCheckoutInput, idempotencyKey?: string) {
      return transport.request<EnrollmentCheckoutResponse>("/marketplace/enrollments", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey ?? makeEnrollIdempotencyKey() },
        body: JSON.stringify(payload),
      });
    },

    listMyEnrollments() {
      return transport.request<{ readonly items: readonly MarketplaceEnrollment[] }>(
        "/marketplace/enrollments/me"
      );
    },

    updateEnrollmentConsent(enrollmentId: string, payload: ConsentGrantUpdateInput) {
      return transport.request<ConsentGrantSummary>(
        `/marketplace/enrollments/${encodeURIComponent(enrollmentId)}/consent`,
        {
          method: "PUT",
          body: JSON.stringify({ duration_days: 30, ...payload }),
        }
      );
    },

    revokeConsentGrant(grantId: string) {
      return transport.request<ConsentGrantSummary>(
        `/marketplace/consents/${encodeURIComponent(grantId)}/revoke`,
        { method: "POST" }
      );
    },

    submitCoachReview(payload: CoachReviewCreateInput) {
      return transport.request<CoachReviewCreateResponse>("/marketplace/reviews", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getMyCoachApplication() {
      return transport.request<CoachPrivateProfile>("/marketplace/coaches/me");
    },

    applyAsCoach(payload: CoachApplyInput) {
      return transport.request<CoachPrivateProfile>("/marketplace/coaches/apply", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    uploadCoachCredential(payload: CoachCredentialUploadInput) {
      return transport.request<CoachCredentialPublic>("/marketplace/coaches/credentials", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    createCoachOffer(payload: CoachOfferCreateInput) {
      return transport.request<MarketplaceOffer>("/marketplace/offers", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    listCoachHubClients() {
      return transport.request<CoachHubClientsResponse>("/coach-hub/clients");
    },

    getCoachClientSummary(enrollmentId: string) {
      return transport.request<CoachClientSummaryResponse>(
        `/coach-hub/clients/${encodeURIComponent(enrollmentId)}/summary`
      );
    },

    generateVitaCoachAssistDraft(enrollmentId: string, payload?: CoachCheckInDraftInput) {
      return transport.request<CoachVitaAssistDraftResponse>(
        `/coach-hub/clients/${encodeURIComponent(enrollmentId)}/vita-assist-draft`,
        {
          method: "POST",
          body: JSON.stringify(payload ?? { focus_area: "overall" }),
        }
      );
    },

    pushCoachProgram(enrollmentId: string, payload: CoachProgramPushInput) {
      return transport.request<CoachProgramPushResponse>(
        `/coach-hub/clients/${encodeURIComponent(enrollmentId)}/push-program`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    recordCoachMessageMeta(enrollmentId: string, payload: CoachMessageMetaInput) {
      return transport.request<CoachMessageMetaResponse>(
        `/coach-hub/clients/${encodeURIComponent(enrollmentId)}/message-meta`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    getCoachEarnings() {
      return transport.request<CoachEarningsResponse>("/coach-hub/earnings");
    },
  };
}
