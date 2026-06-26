import { render } from "@testing-library/react-native";
import React from "react";

import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { createDemoSeed } from "@/test-utils/demo-data";
import { createDemoWorkspaceSeed } from "@/demo/workspace-seed";
import { I18nProvider } from "@/i18n/i18n-provider";
import type { LanguagePreference } from "@/i18n/language";
import { KompleteFlowProvider } from "@/state/kompleteflow-provider";

type ProviderAuth = NonNullable<
  React.ComponentProps<typeof KompleteFlowProvider>["auth"]
>;
type ProviderSeed = NonNullable<
  React.ComponentProps<typeof KompleteFlowProvider>["seed"]
>;
type ProviderClient = NonNullable<
  React.ComponentProps<typeof KompleteFlowProvider>["client"]
>;

type RenderWithProvidersOptions = {
  auth?: Partial<ProviderAuth>;
  client?: ProviderClient;
  languagePreference?: LanguagePreference;
  systemLocale?: string;
  seed?: ReturnType<typeof createDemoSeed>;
};

export function renderWithProviders(
  node: React.ReactElement,
  options: RenderWithProvidersOptions = {},
) {
  const seed = options.seed ?? createDemoSeed();
  const activeCompanyId =
    options.auth?.activeCompanyId ??
    seed.companies[0]?.company.id ??
    null;
  const providerSeed: ProviderSeed = {
    ...createDemoWorkspaceSeed(seed),
    activeCompanyId,
  };
  const auth: ProviderAuth = {
    isLoaded: true,
    isSignedIn: true,
    activeCompanyId,
    getToken: async () => "acc_test",
    signOut: async () => undefined,
    setActiveCompany: async () => undefined,
    ...options.auth,
  };
  const client = options.client ?? createMockKompleteFlowApiClient(seed);

  return render(
    <I18nProvider
      initialPreference={options.languagePreference}
      initialSystemLocale={options.systemLocale ?? "en"}
    >
      <KompleteFlowProvider
        client={client}
        auth={auth}
        seed={providerSeed}
      >
        {node}
      </KompleteFlowProvider>
    </I18nProvider>,
  );
}
