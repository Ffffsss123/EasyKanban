import { resolveLanguage } from "@/i18n/language";

describe("resolveLanguage", () => {
  it("uses simplified Chinese for Chinese system locales", () => {
    expect(resolveLanguage("system", "zh-CN")).toBe("zh");
    expect(resolveLanguage("system", "zh-Hans-NZ")).toBe("zh");
  });

  it("uses English for English and unsupported system locales", () => {
    expect(resolveLanguage("system", "en-NZ")).toBe("en");
    expect(resolveLanguage("system", "fr-FR")).toBe("en");
  });

  it("lets explicit user preferences override the system locale", () => {
    expect(resolveLanguage("en", "zh-CN")).toBe("en");
    expect(resolveLanguage("zh", "en-US")).toBe("zh");
  });
});

