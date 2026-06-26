import * as Localization from "expo-localization";
import * as SecureStore from "expo-secure-store";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppState, Platform } from "react-native";

import {
  isLanguagePreference,
  resolveLanguage,
  type LanguageCode,
  type LanguagePreference,
} from "@/i18n/language";
import {
  translations,
  type TranslationKey,
} from "@/i18n/translations";

const LANGUAGE_PREFERENCE_KEY = "kompleteflow.languagePreference";

type TranslationParams = Record<string, string | number>;

type I18nContextValue = {
  language: LanguageCode;
  preference: LanguagePreference;
  setPreference: (preference: LanguagePreference) => Promise<void>;
  systemLocale: string;
  t: (key: TranslationKey, params?: TranslationParams) => string;
};

const fallbackContext: I18nContextValue = {
  language: "en",
  preference: "system",
  setPreference: async () => undefined,
  systemLocale: "en",
  t: (key, params) => interpolate(translations.en[key], params),
};

const I18nContext = createContext<I18nContextValue>(fallbackContext);

export function I18nProvider({
  children,
  initialPreference,
  initialSystemLocale,
}: React.PropsWithChildren<{
  initialPreference?: LanguagePreference;
  initialSystemLocale?: string;
}>) {
  const [systemLocale, setSystemLocale] = useState(
    initialSystemLocale ?? readSystemLocale(),
  );
  const [preference, setPreferenceState] = useState<LanguagePreference>(
    initialPreference ?? "system",
  );

  useEffect(() => {
    let active = true;
    if (initialPreference) {
      return;
    }

    void readStoredPreference().then((storedPreference) => {
      if (active && storedPreference) {
        setPreferenceState(storedPreference);
      }
    });

    return () => {
      active = false;
    };
  }, [initialPreference]);

  useEffect(() => {
    if (initialSystemLocale) {
      return;
    }

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setSystemLocale(readSystemLocale());
      }
    });
    return () => subscription.remove();
  }, [initialSystemLocale]);

  const language = resolveLanguage(preference, systemLocale);

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }
    globalThis.document?.documentElement?.setAttribute(
      "lang",
      language === "zh" ? "zh-Hans" : "en",
    );
  }, [language]);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      interpolate(translations[language][key], params),
    [language],
  );

  const setPreference = useCallback(async (nextPreference: LanguagePreference) => {
    setPreferenceState(nextPreference);
    await writeStoredPreference(nextPreference);
  }, []);

  const value = useMemo(
    () => ({ language, preference, setPreference, systemLocale, t }),
    [language, preference, setPreference, systemLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

function readSystemLocale() {
  if (Platform.OS === "web") {
    return readBrowserLocale();
  }
  return Localization.getLocales()[0]?.languageTag ?? "en";
}

function readBrowserLocale() {
  const languages = globalThis.navigator?.languages;
  if (languages && languages.length > 0) {
    return languages[0] ?? "en";
  }
  return globalThis.navigator?.language ?? "en";
}

async function readStoredPreference() {
  try {
    const value =
      Platform.OS === "web"
        ? globalThis.localStorage?.getItem(LANGUAGE_PREFERENCE_KEY)
        : await SecureStore.getItemAsync(LANGUAGE_PREFERENCE_KEY);
    return isLanguagePreference(value) ? value : null;
  } catch {
    return null;
  }
}

async function writeStoredPreference(preference: LanguagePreference) {
  try {
    if (Platform.OS === "web") {
      globalThis.localStorage?.setItem(LANGUAGE_PREFERENCE_KEY, preference);
      return;
    }
    await SecureStore.setItemAsync(LANGUAGE_PREFERENCE_KEY, preference);
  } catch {
    // Language changes should remain usable even if persistence is unavailable.
  }
}

function interpolate(value: string, params?: TranslationParams) {
  if (!params) {
    return value;
  }
  return value.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params, key)
      ? String(params[key])
      : match,
  );
}
