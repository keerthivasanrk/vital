import { vitalClient } from "@/src/lib/api";
import { setTelemetryConsent } from "@/src/lib/telemetry";

export async function syncTelemetryConsentFromServer(): Promise<boolean> {
  try {
    if (typeof vitalClient.getTelemetryConsentStatus === "function") {
      const status = await vitalClient.getTelemetryConsentStatus();
      const granted = Boolean(status?.analytics_telemetry_granted);
      setTelemetryConsent(granted);
      return granted;
    }
    if (typeof vitalClient.getConsents === "function") {
      const consents = await vitalClient.getConsents();
      const row = consents.find((item) => item.consent_type === "analytics_telemetry");
      const granted = Boolean(row?.granted);
      setTelemetryConsent(granted);
      return granted;
    }
    setTelemetryConsent(false);
    return false;
  } catch {
    setTelemetryConsent(false);
    return false;
  }
}
