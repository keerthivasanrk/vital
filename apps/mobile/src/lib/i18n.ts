import i18n, { init } from "i18next";
import * as Localization from "expo-localization";
import en from "@/src/locales/en.json";
import hi from "@/src/locales/hi.json";
import ta from "@/src/locales/ta.json";

export const SUPPORTED_LOCALES = ["en", "hi", "ta"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export function resolveSupportedLocale(rawCode?: string | null): SupportedLocale {
  if (!rawCode) return "en";
  const base = rawCode.trim().toLowerCase().split(/[-_]/)[0];
  if (base === "hi" || base === "ta" || base === "en") {
    return base;
  }
  return "en";
}

function detectDeviceLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const first = locales[0];
    return resolveSupportedLocale(first?.languageCode ?? first?.languageTag ?? null);
  } catch {
    // Fallback cleanly in non-native/headless test runtimes
    return "en";
  }
}

export function initI18n(): typeof i18n {
  if (!i18n.isInitialized) {
    void init({
      lng: detectDeviceLocale(),
      fallbackLng: "en",
      initAsync: false,
      resources: {
        en: { translation: en },
        hi: { translation: hi },
        ta: { translation: ta },
      },
      interpolation: {
        escapeValue: false,
      },
    });
  }
  return i18n;
}

initI18n();

export { i18n };
