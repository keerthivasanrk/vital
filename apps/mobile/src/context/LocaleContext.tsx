import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import { useOptionalAuth } from "@/src/context/AuthContext";
import { vitalClient } from "@/src/lib/api";
import { i18n, resolveSupportedLocale, type SupportedLocale } from "@/src/lib/i18n";

const LOCALE_STORAGE_KEY = "vital_preferred_locale";

export type TranslateOptions = Readonly<Record<string, unknown>>;

export interface LocaleContextValue {
  readonly locale: SupportedLocale;
  readonly setLocale: (next: SupportedLocale, syncToServer?: boolean) => Promise<void>;
  readonly t: (key: string, options?: TranslateOptions) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function translateWithI18n(key: string, options?: TranslateOptions): string {
  return String(i18n.t(key, options as never));
}

async function readStoredLocale(): Promise<SupportedLocale | null> {
  if (typeof SecureStore.getItemAsync !== "function") return null;
  try {
    const raw = await SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
    return raw ? resolveSupportedLocale(raw) : null;
  } catch {
    return null;
  }
}

async function writeStoredLocale(locale: SupportedLocale): Promise<void> {
  if (typeof SecureStore.setItemAsync !== "function") return;
  try {
    await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Best-effort local persistence
  }
}

export function LocaleProvider({ children }: { readonly children: React.ReactNode }) {
  const auth = useOptionalAuth();
  const [locale, setLocaleState] = useState<SupportedLocale>(() =>
    resolveSupportedLocale(i18n.language)
  );
  const userModifiedRef = useRef(false);
  const hydratedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const handleChanged = (lng: string) => {
      setLocaleState(resolveSupportedLocale(lng));
    };
    i18n.on("languageChanged", handleChanged);
    return () => {
      i18n.off("languageChanged", handleChanged);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void readStoredLocale().then((stored) => {
      if (!active || !stored || userModifiedRef.current || hydratedUserIdRef.current) {
        return;
      }
      if (stored !== resolveSupportedLocale(i18n.language)) {
        void i18n.changeLanguage(stored);
      }
      setLocaleState(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const authToken = auth?.token ?? null;
  const authUserId = auth?.me?.id ?? auth?.userId ?? null;
  const preferredLang = auth?.me?.preferred_language ?? null;

  useEffect(() => {
    if (!authToken) {
      hydratedUserIdRef.current = null;
      userModifiedRef.current = false;
      return;
    }
    if (!preferredLang || !authUserId) return;
    if (userModifiedRef.current || hydratedUserIdRef.current === authUserId) return;

    hydratedUserIdRef.current = authUserId;
    const serverLocale = resolveSupportedLocale(preferredLang);
    setLocaleState(serverLocale);
    if (serverLocale !== resolveSupportedLocale(i18n.language)) {
      void i18n.changeLanguage(serverLocale);
    }
    void writeStoredLocale(serverLocale);
  }, [authToken, authUserId, preferredLang]);

  const setLocale = useCallback(
    async (next: SupportedLocale, syncToServer = true): Promise<void> => {
      const resolved = resolveSupportedLocale(next);
      userModifiedRef.current = true;
      setLocaleState(resolved);
      await i18n.changeLanguage(resolved);
      await writeStoredLocale(resolved);

      if (syncToServer && authToken) {
        try {
          await vitalClient.updateProfile({ preferred_language: resolved });
        } catch {
          // Keep offline/immediate switch resilient even when network update fails
        }
      }
    },
    [authToken]
  );

  const t = useCallback(
    (key: string, options?: TranslateOptions) => translateWithI18n(key, options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  const [fallbackLocale, setFallbackLocale] = useState<SupportedLocale>(() =>
    resolveSupportedLocale(i18n.language)
  );

  useEffect(() => {
    if (ctx) return;
    const onChanged = (lng: string) => setFallbackLocale(resolveSupportedLocale(lng));
    i18n.on("languageChanged", onChanged);
    return () => {
      i18n.off("languageChanged", onChanged);
    };
  }, [ctx]);

  const fallbackSetLocale = useCallback(async (next: SupportedLocale, syncToServer = true) => {
    const resolved = resolveSupportedLocale(next);
    await i18n.changeLanguage(resolved);
    setFallbackLocale(resolved);
    await writeStoredLocale(resolved);
    if (syncToServer && vitalClient.getToken?.()) {
      try {
        await vitalClient.updateProfile({ preferred_language: resolved });
      } catch {
        // Resilient fallback
      }
    }
  }, []);

  const fallbackT = useCallback(
    (key: string, options?: TranslateOptions) => translateWithI18n(key, options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fallbackLocale]
  );

  if (ctx) return ctx;
  return { locale: fallbackLocale, setLocale: fallbackSetLocale, t: fallbackT };
}
