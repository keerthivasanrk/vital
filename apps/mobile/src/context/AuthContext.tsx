import React, { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { type LoginOrMfaResponse, type MfaChallengeResponse, type TokenPair, type UserMe, vitalClient } from "@/src/lib/api";
import { detectDefaultApiBase, shouldDiscardStaleSavedBaseUrl } from "@/src/lib/api/baseUrlResolver";
import { vitalQueryClient } from "@/src/lib/queryClient";
import { setTelemetryConsent } from "@/src/lib/telemetry";
import { syncTelemetryConsentFromServer } from "@/src/lib/telemetryConsentSync";

const KEY_REFRESH = "vital_refresh_token";
const KEY_BASE_URL = "vital_api_base_url";

export type SignInResult =
  | { readonly mfaRequired: false }
  | {
      readonly mfaRequired: true;
      readonly mfaChallengeToken: string;
      readonly factors: readonly string[];
    };

function isMfaChallengeResponse(res: LoginOrMfaResponse): res is MfaChallengeResponse {
  return "mfa_required" in res && res.mfa_required === true;
}

async function syncPersistedBaseUrl(resolvedUrl: string): Promise<void> {
  const normalized = resolvedUrl.trim().replace(/\/+$/, "");
  if (!normalized) return;
  const defaultNormalized = detectDefaultApiBase().trim().replace(/\/+$/, "");
  if (normalized === defaultNormalized) {
    await SecureStore.deleteItemAsync(KEY_BASE_URL).catch(() => {});
    return;
  }
  await SecureStore.setItemAsync(KEY_BASE_URL, normalized).catch(() => {});
}

interface AuthState {
  readonly token: string | null;
  readonly userId: string | null;
  readonly me: UserMe | null;
  readonly displayName: string;
  readonly needsSetup: boolean;
  readonly hydrating: boolean;
  readonly apiBaseUrl: string;
  readonly signIn: (email: string, password: string, baseUrl?: string) => Promise<SignInResult>;
  readonly completeMfaSignIn: (mfaChallengeToken: string, code: string) => Promise<void>;
  readonly signInWithOtp: (challengeId: string, code: string, baseUrl?: string) => Promise<void>;
  readonly register: (payload: {
    readonly email: string;
    readonly password: string;
    readonly displayName: string;
    readonly dob: string;
    readonly dpdpHealthConsent?: boolean;
    readonly baseUrl?: string;
  }) => Promise<void>;
  readonly refreshMe: () => Promise<void>;
  readonly completeSetup: () => void;
  readonly signOut: () => Promise<void>;
  readonly setApiBaseUrl: (url: string, persist?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { readonly children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [me, setMe] = useState<UserMe | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [hydrating, setHydrating] = useState<boolean>(true);
  const [apiBaseUrl, setApiBaseState] = useState<string>(vitalClient.getBaseUrl());

  async function applyTokenPair(pair: TokenPair, forceNeedsSetup?: boolean): Promise<void> {
    vitalClient.setToken(pair.access_token);
    vitalClient.setRefreshToken(pair.refresh_token);
    await SecureStore.setItemAsync(KEY_REFRESH, pair.refresh_token).catch(() => {});
    setToken(pair.access_token);
    setUserId(pair.user_id);
    const profile = await vitalClient.getMe();
    setMe(profile);
    setNeedsSetup(forceNeedsSetup ?? !profile.onboarding_completed);
    await syncTelemetryConsentFromServer();
    await syncPersistedBaseUrl(vitalClient.getBaseUrl());
  }

  useEffect(() => {
    vitalClient.setAuthHandlers({
      onTokensUpdated: async (pair: TokenPair) => {
        setToken(pair.access_token);
        setUserId(pair.user_id);
        await SecureStore.setItemAsync(KEY_REFRESH, pair.refresh_token).catch(() => {});
      },
      onAuthCleared: async () => {
        await SecureStore.deleteItemAsync(KEY_REFRESH).catch(() => {});
        vitalQueryClient.clear();
        setTelemetryConsent(false);
        setToken(null);
        setUserId(null);
        setMe(null);
        setNeedsSetup(false);
      },
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const liveDefault = detectDefaultApiBase();
        const savedBase = await SecureStore.getItemAsync(KEY_BASE_URL);
        const trimmedSaved = savedBase?.trim() ?? "";
        if (trimmedSaved && !shouldDiscardStaleSavedBaseUrl(trimmedSaved, liveDefault)) {
          vitalClient.setBaseUrl(trimmedSaved);
        } else {
          if (savedBase !== null) await SecureStore.deleteItemAsync(KEY_BASE_URL).catch(() => {});
          vitalClient.setBaseUrl(liveDefault);
        }
        setApiBaseState(vitalClient.getBaseUrl());

        const savedRefresh = await SecureStore.getItemAsync(KEY_REFRESH);
        if (savedRefresh) {
          const pair = await vitalClient.refreshToken(savedRefresh);
          await applyTokenPair(pair);
        }
      } catch {
        // Clear corrupt or expired refresh token cleanly on startup
        await SecureStore.deleteItemAsync(KEY_REFRESH).catch(() => {});
        vitalClient.setToken(null);
        vitalClient.setRefreshToken(null);
      } finally {
        setHydrating(false);
      }
    })();
  }, []);

  async function setApiBaseUrl(url: string, persist = true): Promise<void> {
    vitalClient.setBaseUrl(url);
    const resolved = vitalClient.getBaseUrl();
    setApiBaseState(resolved);
    if (persist) await syncPersistedBaseUrl(resolved);
  }

  async function refreshMe(): Promise<void> {
    const profile = await vitalClient.getMe();
    setMe(profile);
    await syncTelemetryConsentFromServer();
  }

  async function signIn(email: string, password: string, baseUrl?: string): Promise<SignInResult> {
    if (baseUrl?.trim()) await setApiBaseUrl(baseUrl, false);
    const res = await vitalClient.loginWithMfa({ email, password });
    if (isMfaChallengeResponse(res)) {
      return { mfaRequired: true, mfaChallengeToken: res.mfa_challenge_token, factors: res.factors };
    }
    await applyTokenPair(res);
    return { mfaRequired: false };
  }

  async function completeMfaSignIn(mfaChallengeToken: string, code: string): Promise<void> {
    const pair = await vitalClient.verifyMfaLogin({ mfa_challenge_token: mfaChallengeToken, code: code.trim() });
    await applyTokenPair(pair);
  }

  async function signInWithOtp(challengeId: string, code: string, baseUrl?: string): Promise<void> {
    if (baseUrl?.trim()) await setApiBaseUrl(baseUrl, false);
    const res = await vitalClient.verifyOtpChallenge({ challenge_id: challengeId, code: code.trim() });
    if (!("access_token" in res) || typeof res.access_token !== "string") {
      throw new Error("OTP verification did not issue a session token.");
    }
    await applyTokenPair(res);
  }

  async function register(payload: {
    readonly email: string;
    readonly password: string;
    readonly displayName: string;
    readonly dob: string;
    readonly dpdpHealthConsent?: boolean;
    readonly baseUrl?: string;
  }): Promise<void> {
    if (payload.baseUrl?.trim()) await setApiBaseUrl(payload.baseUrl, false);
    const pair = await vitalClient.register({
      email: payload.email,
      password: payload.password,
      display_name: payload.displayName,
      date_of_birth: payload.dob,
      dpdp_health_consent: payload.dpdpHealthConsent,
    });
    await applyTokenPair(pair, true);
  }

  function completeSetup(): void {
    setNeedsSetup(false);
  }

  async function signOut(): Promise<void> {
    try {
      const savedRefresh = await SecureStore.getItemAsync(KEY_REFRESH);
      if (savedRefresh) await vitalClient.logout(savedRefresh);
    } catch {
      // Ignore network errors while tearing down local credentials
    }
    await SecureStore.deleteItemAsync(KEY_REFRESH).catch(() => {});
    vitalClient.setToken(null);
    vitalClient.setRefreshToken(null);
    vitalQueryClient.clear();
    setTelemetryConsent(false);
    setToken(null);
    setUserId(null);
    setMe(null);
    setNeedsSetup(false);
  }

  return (
    <AuthContext.Provider
      value={{
        token, userId, me, displayName: me?.display_name || "Athlete",
        needsSetup, hydrating, apiBaseUrl, signIn, completeMfaSignIn,
        signInWithOtp, register, refreshMe, completeSetup, signOut, setApiBaseUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useOptionalAuth(): AuthState | null {
  return useContext(AuthContext);
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
