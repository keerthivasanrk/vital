export type TelemetryObjectActionName =
  | "meal_saved"
  | "water_logged"
  | "workout_completed"
  | "vita_action_committed"
  | "offer_subscribed"
  | "onboarding_completed"
  | (string & {});

export interface TelemetryEventInput {
  readonly event_name: TelemetryObjectActionName;
  readonly app_version?: string;
  readonly locale?: string;
  readonly duration_ms?: number | null;
  readonly properties?: Readonly<Record<string, unknown>>;
}

export interface TelemetryIngestResponse {
  readonly accepted: boolean;
  readonly reason?: string | null;
  readonly event_id?: string | null;
  readonly event_name: string;
  readonly pseudonymous_user_id?: string | null;
  readonly plan_tier?: string | null;
  readonly created_at?: string | null;
}

export interface WellbeingPulseInput {
  readonly energy_score: number;
  readonly calmness_score: number;
  readonly locale?: string;
  readonly local_date?: string | null;
}

export interface WellbeingPulseResponse {
  readonly accepted: boolean;
  readonly reason?: string | null;
  readonly pulse_id?: string | null;
  readonly pseudonymous_user_id?: string | null;
  readonly energy_score?: number | null;
  readonly calmness_score?: number | null;
  readonly locale?: string | null;
  readonly local_date?: string | null;
  readonly created_at?: string | null;
}

export interface TelemetryConsentStatusResponse {
  readonly analytics_telemetry_granted: boolean;
  readonly policy_version: string;
  readonly granted_at?: string | null;
  readonly revoked_at?: string | null;
  readonly telemetry_ingestion_enabled: boolean;
  readonly wellbeing_pulse_enabled: boolean;
  readonly retention_days: number;
}
