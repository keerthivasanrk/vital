import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  ConsentRecord,
  HealthOverview,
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

    submitOnboardingStage(stage: number, data: Record<string, unknown>) {
      return transport.request("/users/me/onboarding/stage", {
        method: "POST",
        body: JSON.stringify({ stage, data }),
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
      return transport.request<{
        account: { user_id: string; email: string | null; phone: string | null; username: string | null; display_name: string };
        settings: {
          default_post_visibility: string;
          allow_friend_requests: boolean;
          show_on_leaderboards: boolean;
          units_system: string;
          is_private_account: boolean;
          allow_messages_from: string;
          theme_preference: "system" | "dark" | "light";
          two_factor_enabled: boolean;
          reduced_motion: boolean;
        };
        security: { active_sessions_count: number; sessions: { id: string; created_at: string; expires_at: string }[] };
        consents: { consent_type: string; policy_version: string; granted: boolean }[];
      }>("/users/me/account-centre");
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

    recordMeasurement(payload: {
      weight_kg: number;
      height_cm?: number;
      waist_cm?: number;
      activity_level: string;
    }) {
      return transport.request("/health/measurements", { method: "POST", body: JSON.stringify(payload) });
    },

    getHealthOverview() {
      return transport.request<HealthOverview>("/health/overview");
    },

    customizeTargets(payload: Record<string, number>) {
      return transport.request<{ calorie_target_kcal: number; safety_adjustments: string[] }>(
        "/health/targets/custom",
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },

    getScientificReferences() {
      return transport.request<{
        references: { id: string; source: string; url: string; publication_year: number; mapped_rule: string }[];
      }>("/health/scientific-references");
    },
  };
}
