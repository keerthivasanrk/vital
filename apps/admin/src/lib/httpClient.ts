import createClient from "openapi-fetch";
import type { paths } from "./api-generated";
import { VitalAdminApiError, toVitalAdminApiError } from "./problem";

export const API_BASE: string = (
  process.env.NEXT_PUBLIC_VITAL_API_URL ?? "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

export const API_ORIGIN: string = API_BASE.replace(/\/api\/v1$/, "").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 15_000;

export const apiClient = createClient<paths>({
  baseUrl: API_ORIGIN,
  cache: "no-store",
});

export function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isAbortLikeError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  return err instanceof Error && err.name === "AbortError";
}

export async function runWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<{
    readonly data?: T;
    readonly error?: unknown;
    readonly response: Response;
  }>
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const result = await operation(controller.signal);
    if (!result.response.ok || result.error !== undefined || result.data === undefined) {
      throw toVitalAdminApiError(result.error, result.response.status, result.response.statusText);
    }
    return result.data;
  } catch (err) {
    if (err instanceof VitalAdminApiError) {
      throw err;
    }
    if (isAbortLikeError(err)) {
      throw new VitalAdminApiError(
        408,
        "Request Timeout",
        "Request timed out after 15 seconds.",
        "https://vital.health/errors/request_timeout"
      );
    }
    if (err instanceof Error) {
      throw new VitalAdminApiError(
        0,
        "Network Error",
        err.message || "Unable to reach VITAL API server.",
        "https://vital.health/errors/network_error"
      );
    }
    throw new VitalAdminApiError(0, "Network Error", "Unable to reach VITAL API server.");
  } finally {
    clearTimeout(timeoutId);
  }
}
