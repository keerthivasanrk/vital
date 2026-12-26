import Constants from "expo-constants";
import createClient, { type Client } from "openapi-fetch";
import { NativeModules } from "react-native";
import type { paths } from "@/src/lib/api-generated";
import {
  parseApiErrorResponse,
  VitalApiError,
} from "@/src/lib/api/errors";
import type { TokenPair } from "@/src/lib/api/types";

export const REQUEST_TIMEOUT_MS = 15_000;

export interface AuthLifecycleHandlers {
  readonly onTokensUpdated?: (pair: TokenPair) => Promise<void> | void;
  readonly onAuthCleared?: () => Promise<void> | void;
}

export function detectDefaultApiBase(): string {
  const envUrl =
    process.env.EXPO_PUBLIC_API_BASE_URL ?? process.env.EXPO_PUBLIC_VITAL_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, "");
  }

  // Derive dev bundler host dynamically from Expo runtime (never hardcode LAN IPs)
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host) {
      return `http://${host}:8000/api/v1`;
    }
  }

  const scriptURL: string | undefined =
    (NativeModules as { SourceCode?: { scriptURL?: string } } | undefined)?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^/:]+)(?::\d+)?/);
    if (match?.[1]) {
      return `http://${match[1]}:8000/api/v1`;
    }
  }

  return "http://localhost:8000/api/v1";
}

function toRootOrigin(baseUrl: string): string {
  return baseUrl.replace(/\/api\/v1\/?$/, "");
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function shouldAttemptRefresh(path: string): boolean {
  return (
    !path.includes("/auth/login") &&
    !path.includes("/auth/register") &&
    !path.includes("/auth/refresh")
  );
}

export class VitalHttpTransport {
  private baseUrl: string = detectDefaultApiBase();
  private token: string | null = null;
  private refreshTokenValue: string | null = null;
  private handlers: AuthLifecycleHandlers = {};
  private inflightRefresh: Promise<TokenPair | null> | null = null;
  private openApiClient: Client<paths>;

  constructor() {
    this.openApiClient = this.createTypedClient();
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrl(url: string): void {
    const trimmed = url.trim().replace(/\/+$/, "");
    if (!trimmed) return;
    this.baseUrl = trimmed;
    this.openApiClient = this.createTypedClient();
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  setRefreshToken(refreshToken: string | null): void {
    this.refreshTokenValue = refreshToken;
  }

  setAuthHandlers(handlers: AuthLifecycleHandlers): void {
    this.handlers = handlers;
  }

  getOpenApiClient(): Client<paths> {
    return this.openApiClient;
  }

  private createTypedClient(): Client<paths> {
    return createClient<paths>({
      baseUrl: toRootOrigin(this.baseUrl),
      fetch: (request) => this.executeFetchWithRetry(request),
    });
  }

  private async runTimedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const externalSignal = init?.signal;
    const abortExternal = () => controller.abort();

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", abortExternal, { once: true });
      }
    }

    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new VitalApiError({
          status: 408,
          title: "Request Timed Out",
          detail: "The server took too long to respond. Please retry.",
          isTimeout: true,
        });
      }
      throw new VitalApiError({
        status: 0,
        title: "Network Unavailable",
        detail: error instanceof Error ? error.message : "Network request failed.",
        isNetworkError: true,
      });
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", abortExternal);
    }
  }

  private async refreshSingleFlight(): Promise<TokenPair | null> {
    if (!this.refreshTokenValue) {
      return null;
    }
    if (this.inflightRefresh) {
      return this.inflightRefresh;
    }
    const activeRefresh = this.refreshTokenValue;
    this.inflightRefresh = (async () => {
      try {
        const res = await this.runTimedFetch(`${this.baseUrl}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: activeRefresh }),
        });
        if (!res.ok) {
          return null;
        }
        const pair = (await res.json()) as TokenPair;
        this.token = pair.access_token;
        this.refreshTokenValue = pair.refresh_token;
        await this.handlers.onTokensUpdated?.(pair);
        return pair;
      } catch {
        return null;
      } finally {
        this.inflightRefresh = null;
      }
    })();

    return this.inflightRefresh;
  }

  private async clearSession(): Promise<void> {
    this.token = null;
    this.refreshTokenValue = null;
    await this.handlers.onAuthCleared?.();
  }

  private async executeFetchWithRetry(req: Request): Promise<Response> {
    const authHeaders = new Headers(req.headers);
    if (this.token && !authHeaders.has("Authorization")) {
      authHeaders.set("Authorization", `Bearer ${this.token}`);
    }
    const clonedForRetry = req.clone();
    const firstReq = new Request(req, { headers: authHeaders });
    const firstRes = await this.runTimedFetch(firstReq);

    if (firstRes.status !== 401 || !shouldAttemptRefresh(req.url)) {
      return firstRes;
    }

    const refreshed = await this.refreshSingleFlight();
    if (!refreshed) {
      await this.clearSession();
      return firstRes;
    }

    const retryHeaders = new Headers(clonedForRetry.headers);
    retryHeaders.set("Authorization", `Bearer ${refreshed.access_token}`);
    return this.runTimedFetch(new Request(clonedForRetry, { headers: retryHeaders }));
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const buildHeaders = (bearer: string | null): HeadersInit => ({
      "Content-Type": "application/json",
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(init?.headers ?? {}),
    });

    let res = await this.runTimedFetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: buildHeaders(this.token),
    });

    if (res.status === 401 && shouldAttemptRefresh(path)) {
      const refreshed = await this.refreshSingleFlight();
      if (!refreshed) {
        await this.clearSession();
      } else {
        res = await this.runTimedFetch(`${this.baseUrl}${path}`, {
          ...init,
          headers: buildHeaders(refreshed.access_token),
        });
      }
    }

    if (!res.ok) {
      const text = await res.text();
      throw parseApiErrorResponse(res.status, text, res.headers.get("X-Request-Id"));
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  async requestOpenApi<T>(
    promise: Promise<{
      data?: T;
      error?: unknown;
      response: Response;
    }>
  ): Promise<T> {
    const { data, error, response } = await promise;
    if (!response.ok) {
      const rawText =
        typeof error === "string"
          ? error
          : error !== undefined
            ? JSON.stringify(error)
            : await response.text().catch(() => "");
      throw parseApiErrorResponse(
        response.status,
        rawText,
        response.headers.get("X-Request-Id")
      );
    }
    return data as T;
  }
}
