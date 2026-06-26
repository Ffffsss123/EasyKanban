export type LanguageCode = "en" | "zh";
export type LanguagePreference = "system" | LanguageCode;

export const languagePreferences = ["system", "en", "zh"] as const;

export function isLanguagePreference(
  value: string | null | undefined,
): value is LanguagePreference {
  return value === "system" || value === "en" || value === "zh";
}

export function resolveLanguage(
  preference: LanguagePreference,
  systemLocale?: string | null,
): LanguageCode {
  if (preference !== "system") {
    return preference;
  }
  return languageFromLocale(systemLocale);
}

export function languageFromLocale(locale?: string | null): LanguageCode {
  const normalized = locale?.trim().toLowerCase();
  if (!normalized) {
    return "en";
  }
  if (normalized === "zh" || normalized.startsWith("zh-")) {
    return "zh";
  }
  if (normalized === "en" || normalized.startsWith("en-")) {
    return "en";
  }
  return "en";
}

