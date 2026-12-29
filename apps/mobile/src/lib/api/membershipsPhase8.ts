import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  EntitlementsSummaryResponse,
  PlansCatalogResponse,
  SubscriptionCancelInput,
  SubscriptionCancelResponse,
  SubscriptionCheckoutConfirmInput,
  SubscriptionCheckoutConfirmResponse,
  SubscriptionCheckoutInput,
  SubscriptionCheckoutResponse,
  SubscriptionRestoreResponse,
  SubscriptionState,
} from "@/src/lib/api/membershipsPhase8Types";

function makeIdempotencyKey(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function createMembershipsPhase8Methods(transport: VitalHttpTransport) {
  return {
    getPlans() {
      return transport.request<PlansCatalogResponse>("/subscriptions/plans");
    },

    getSubscription() {
      return transport.request<SubscriptionState>("/subscriptions/me");
    },

    getEntitlements() {
      return transport.request<EntitlementsSummaryResponse>("/subscriptions/entitlements");
    },

    checkoutSubscription(payload: SubscriptionCheckoutInput, idempotencyKey?: string) {
      return transport.request<SubscriptionCheckoutResponse>("/subscriptions/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey ?? makeIdempotencyKey("sub_chk") },
        body: JSON.stringify({
          discount_tier: "none",
          complete_sandbox_now: false,
          ...payload,
        }),
      });
    },

    confirmSubscriptionCheckout(
      payload: SubscriptionCheckoutConfirmInput,
      idempotencyKey?: string
    ) {
      return transport.request<SubscriptionCheckoutConfirmResponse>(
        "/subscriptions/checkout/confirm",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey ?? makeIdempotencyKey("sub_cfm") },
          body: JSON.stringify({
            discount_tier: "none",
            ...payload,
          }),
        }
      );
    },

    cancelSubscription(payload?: SubscriptionCancelInput, idempotencyKey?: string) {
      return transport.request<SubscriptionCancelResponse>("/subscriptions/cancel", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey ?? makeIdempotencyKey("sub_can") },
        body: JSON.stringify(payload ?? { confirm: true }),
      });
    },

    restoreSubscription(idempotencyKey?: string) {
      return transport.request<SubscriptionRestoreResponse>("/subscriptions/restore", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey ?? makeIdempotencyKey("sub_rst") },
      });
    },
  };
}
