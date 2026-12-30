import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  TelemetryConsentStatusResponse,
  TelemetryEventInput,
  TelemetryIngestResponse,
  WellbeingPulseInput,
  WellbeingPulseResponse,
} from "@/src/lib/api/telemetryPhase10Types";

export function createTelemetryPhase10Methods(transport: VitalHttpTransport) {
  return {
    getTelemetryConsentStatus() {
      return transport.request<TelemetryConsentStatusResponse>("/platform/telemetry/consent-status");
    },

    ingestTelemetryEvent(payload: TelemetryEventInput) {
      return transport.request<TelemetryIngestResponse>("/platform/telemetry/events", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    submitWellbeingPulse(payload: WellbeingPulseInput) {
      return transport.request<WellbeingPulseResponse>("/platform/telemetry/wellbeing-pulse", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  };
}
