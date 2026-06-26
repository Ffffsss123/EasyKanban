import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Text, Platform } from "react-native";

import { I18nProvider, useI18n } from "@/i18n/i18n-provider";

function Probe() {
  const { language, setPreference, t } = useI18n();
  return (
    <>
      <Text testID="language">{language}</Text>
      <Text testID="settings">{t("settings.title")}</Text>
      <Text
        testID="switch-english"
        onPress={() => {
          void setPreference("en");
        }}
      >
        English
      </Text>
      <Text
        testID="switch-system"
        onPress={() => {
          void setPreference("system");
        }}
      >
        System
      </Text>
    </>
  );
}

describe("I18nProvider web platform", () => {
  const originalOS = Platform.OS;
  const originalNavigator = globalThis.navigator;
  const originalDocument = globalThis.document;
  const localStorage = createLocalStorage();

  beforeEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "web",
    });
    localStorage.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: localStorage,
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        languages: ["zh-CN", "en-US"],
        language: "zh-CN",
      },
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        documentElement: {
          lang: "",
          setAttribute(name: string, value: string) {
            if (name === "lang") {
              this.lang = value;
            }
          },
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalOS,
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: originalDocument,
    });
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("defaults to the browser language and syncs html lang", async () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    expect(screen.getByTestId("language").props.children).toBe("zh");
    expect(screen.getByTestId("settings").props.children).toBe("设置");
    expect(globalThis.document.documentElement.lang).toBe("zh-Hans");
  });

  it("stores explicit web preferences and lets System follow the browser", async () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    fireEvent.press(screen.getByTestId("switch-english"));

    await waitFor(() => {
      expect(screen.getByTestId("language").props.children).toBe("en");
      expect(localStorage.getItem("kompleteflow.languagePreference")).toBe("en");
      expect(globalThis.document.documentElement.lang).toBe("en");
    });

    fireEvent.press(screen.getByTestId("switch-system"));

    await waitFor(() => {
      expect(screen.getByTestId("language").props.children).toBe("zh");
      expect(localStorage.getItem("kompleteflow.languagePreference")).toBe("system");
      expect(globalThis.document.documentElement.lang).toBe("zh-Hans");
    });
  });
});

function createLocalStorage() {
  const storage = new Map<string, string>();
  return {
    clear() {
      storage.clear();
    },
    getItem(key: string) {
      return storage.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      storage.set(key, value);
    },
  };
}
