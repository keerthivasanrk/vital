import React, { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { UserMe, vitalClient } from "@/src/lib/api";

const KEY_REFRESH = "vital_refresh_token";
const KEY_BASE_URL = "vital_api_base_url";

interface AuthState {
  token: string | null;
  userId: string | null;
  me: UserMe | null;
  displayName: string;
  needsSetup: boolean;
  hydrating: boolean;
  apiBaseUrl: string;
  signIn: (email: string, password: string, baseUrl?: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    dob: string;
    dpdpHealthConsent?: boolean;
    baseUrl?: string;
  }) => Promise<void>;
  refreshMe: () => Promise<void>;
  completeSetup: () => void;
  signOut: () => Promise<void>;
  setApiBaseUrl: (url: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [me, setMe] = useState<UserMe | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [hydrating, setHydrating] = useState<boolean>(true);
  const [apiBaseUrl, setApiBaseState] = useState<string>(vitalClient.getBaseUrl());

  useEffect(() => {
    (async () => {
      try {
        const savedBase = await SecureStore.getItemAsync(KEY_BASE_URL);
        if (savedBase) {
          vitalClient.setBaseUrl(savedBase);
          setApiBaseState(vitalClient.getBaseUrl());
        }
        const savedRefresh = await SecureStore.getItemAsync(KEY_REFRESH);
        if (savedRefresh) {
          const pair = await vitalClient.refreshToken(savedRefresh);
          vitalClient.setToken(pair.access_token);
          await SecureStore.setItemAsync(KEY_REFRESH, pair.refresh_token);
          setToken(pair.access_token);
          setUserId(pair.user_id);
          const profile = await vitalClient.getMe();
          setMe(profile);
          setNeedsSetup(!profile.onboarding_completed);
        }
      } catch {
        await SecureStore.deleteItemAsync(KEY_REFRESH).catch(() => {});
      } finally {
        setHydrating(false);
      }
    })();
  }, []);

  async function setApiBaseUrl(url: string) {
    vitalClient.setBaseUrl(url);
    const resolved = vitalClient.getBaseUrl();
    setApiBaseState(resolved);
    await SecureStore.setItemAsync(KEY_BASE_URL, resolved).catch(() => {});
  }

  async function refreshMe() {
    const profile = await vitalClient.getMe();
    setMe(profile);
  }

  async function signIn(email: string, password: string, baseUrl?: string) {
    if (baseUrl) await setApiBaseUrl(baseUrl);
    const pair = await vitalClient.login({ email, password });
    vitalClient.setToken(pair.access_token);
    await SecureStore.setItemAsync(KEY_REFRESH, pair.refresh_token).catch(() => {});
    setToken(pair.access_token);
    setUserId(pair.user_id);
    const profile = await vitalClient.getMe();
    setMe(profile);
    setNeedsSetup(!profile.onboarding_completed);
  }

  async function register(payload: {
    email: string;
    password: string;
    displayName: string;
    dob: string;
    dpdpHealthConsent?: boolean;
    baseUrl?: string;
  }) {
    if (payload.baseUrl) await setApiBaseUrl(payload.baseUrl);
    const pair = await vitalClient.register({
      email: payload.email,
      password: payload.password,
      display_name: payload.displayName,
      date_of_birth: payload.dob,
      dpdp_health_consent: payload.dpdpHealthConsent,
    });
    vitalClient.setToken(pair.access_token);
    await SecureStore.setItemAsync(KEY_REFRESH, pair.refresh_token).catch(() => {});
    setToken(pair.access_token);
    setUserId(pair.user_id);
    const profile = await vitalClient.getMe();
    setMe(profile);
    setNeedsSetup(true);
  }

  function completeSetup() {
    setNeedsSetup(false);
  }

  async function signOut() {
    try {
      const savedRefresh = await SecureStore.getItemAsync(KEY_REFRESH);
      if (savedRefresh) await vitalClient.logout(savedRefresh);
    } catch {
      // ignore network error on logout
    }
    await SecureStore.deleteItemAsync(KEY_REFRESH).catch(() => {});
    vitalClient.setToken(null);
    setToken(null);
    setUserId(null);
    setMe(null);
    setNeedsSetup(false);
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        userId,
        me,
        displayName: me?.display_name || "Athlete",
        needsSetup,
        hydrating,
        apiBaseUrl,
        signIn,
        register,
        refreshMe,
        completeSetup,
        signOut,
        setApiBaseUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
