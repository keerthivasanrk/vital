import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  AccountCentreResponse,
  AuraPlanResponse,
  ConsentRecord,
  CustomizeTargetsResponse,
  FirstWinChoice,
  FirstWinResponse,
  HealthOverview,
  HealthScreeningPayload,
  HealthScreeningResponse,
  OnboardingStageOptions,
  OnboardingStageResponse,
  RecordMeasurementPayload,
  ResetTargetsResponse,
  SampleDayPayload,
  ScientificReferenceItem,
  TokenPair,
  UserMe,
} from "@/src/lib/api/types";

export function createAuthHealthMethods(transport: VitalHttpTransport) {
  return {
    register(payload: {
      email: string;
      password: string;
      display_name: string;
      date_of_birth: string;
      country?: string;
      dpdp_health_consent?: boolean;
    }) {
      return transport.request<TokenPair>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ country: "IN", ...payload }),
      });
    },

    login(payload: { email: string; password: string }) {
      return transport.request<TokenPair>("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    refreshToken(refresh_token: string) {
      return transport.request<TokenPair>("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refresh_token }),
      });
    },

    logout(refresh_token: string) {
      return transport.request<void>("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token }),
      });
    },

    getMe() {
      return transport.request<UserMe>("/users/me");
    },

    updateProfile(payload: Partial<UserMe>) {
      return transport.request("/users/me", { method: "PUT", body: JSON.stringify(payload) });
    },

    submitOnboardingStage(
      stage: number,
      data: Record<string, unknown>,
      options?: OnboardingStageOptions
    ) {
      return transport.request<OnboardingStageResponse>("/users/me/onboarding/stage", {
        method: "POST",
        body: JSON.stringify({
          stage,
          data,
          ...(options?.stepKey !== undefined ? { step_key: options.stepKey } : {}),
          ...(options?.skipped !== undefined ? { skipped: options.skipped } : {}),
          ...(options?.finalize !== undefined ? { finalize: options.finalize } : {}),
        }),
      });
    },

    getConsents() {
      return transport.request<ConsentRecord[]>("/privacy/consents");
    },

    updateConsents(consent_type: string, granted: boolean) {
      return transport.request<ConsentRecord>("/privacy/consents", {
        method: "PUT",
        body: JSON.stringify({ consent_type, granted }),
      });
    },

    updateConsent(consent_type: string, granted: boolean) {
      return transport.request<ConsentRecord>("/privacy/consents", {
        method: "PUT",
        body: JSON.stringify({ consent_type, granted }),
      });
    },

    getAccountCentre() {
      return transport.request<AccountCentreResponse>("/users/me/account-centre");
    },

    updateSettings(payload: Record<string, unknown>) {
      return transport.request("/users/me/settings", { method: "PUT", body: JSON.stringify(payload) });
    },

    changePassword(current_password: string, new_password: string) {
      return transport.request("/users/me/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password, new_password }),
      });
    },

    logoutAllSessions() {
      return transport.request<{ revoked_sessions: number }>("/users/me/logout-all", { method: "POST" });
    },

    createGoal(payload: {
      primary_objective: string;
      secondary_objectives: string[];
      experience_level?: "beginner" | "intermediate" | "advanced";
      goal_weight_kg?: number;
    }) {
      return transport.request("/goals", { method: "POST", body: JSON.stringify(payload) });
    },

    recordMeasurement(payload: RecordMeasurementPayload) {
      return transport.request("/health/measurements", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getHealthOverview() {
      return transport.request<HealthOverview>("/health/overview");
    },

    customizeTargets(payload: Record<string, number>) {
      return transport.request<CustomizeTargetsResponse>("/health/targets/custom", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    resetTargets() {
      return transport.request<ResetTargetsResponse>("/health/targets/reset", {
        method: "POST",
      });
    },

    getScientificReferences() {
      return transport.request<{ readonly references: readonly ScientificReferenceItem[] }>(
        "/health/scientific-references"
      );
    },

    getSampleDay() {
      return transport.request<SampleDayPayload>("/health/sample-day");
    },

    getScreening() {
      return transport.request<HealthScreeningResponse>("/health/screening");
    },

    submitScreening(payload: HealthScreeningPayload) {
      return transport.request<HealthScreeningResponse>("/health/screening", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getAuraPlan() {
      return transport.request<AuraPlanResponse>("/health/aura-plan");
    },

    claimFirstWin(choice: FirstWinChoice, idempotencyKey?: string) {
      return transport.request<FirstWinResponse>("/onboarding/first-win", {
        method: "POST",
        body: JSON.stringify({ choice }),
        ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}),
      });
    },
  };
}
