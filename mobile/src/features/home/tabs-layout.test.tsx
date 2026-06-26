import React from "react";
import { act, waitFor } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { type KompleteFlowApiClient } from "@/api/client";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import TabLayout from "@/app/(tabs)/_layout";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

let appStateListener: ((state: AppStateStatus) => void) | null = null;
const originalRequestIdleCallback = globalThis.requestIdleCallback;
const originalCancelIdleCallback = globalThis.cancelIdleCallback;

jest.mock("expo-router/unstable-native-tabs", () => {
  function NativeTabs({ children }: { children: unknown }) {
    return children;
  }
  function NativeTabsTrigger() {
    return null;
  }
  NativeTabs.Trigger = NativeTabsTrigger;

  return {
    Icon: () => null,
    Label: () => null,
    NativeTabs,
    VectorIcon: () => null,
  };
});

describe("TabLayout refresh behavior", () => {
  beforeEach(() => {
    appStateListener = null;
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        appStateListener = listener;
        return {
          remove: jest.fn(),
        };
      });
  });

  afterEach(() => {
    globalThis.requestIdleCallback = originalRequestIdleCallback;
    globalThis.cancelIdleCallback = originalCancelIdleCallback;
    jest.restoreAllMocks();
  });

  it("does not start a company network refresh from normal tab rendering", () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjects = jest.fn(async () =>
      structuredClone(seed.projectsByCompany[companyId] ?? []),
    );
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects,
    };

    renderWithProviders(<TabLayout />, { seed, client });

    expect(listProjects).not.toHaveBeenCalled();
  });

  it("runs automatic refresh after the app returns to foreground", async () => {
    const idleScheduler = installIdleCallbackMock();
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjects = jest.fn(async () =>
      structuredClone(seed.projectsByCompany[companyId] ?? []),
    );
    const getReport = jest.fn(async () => ({
      company_id: companyId,
      generated_at: new Date().toISOString(),
      project_reports: [],
    }));
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects,
      getReport,
    };

    renderWithProviders(<TabLayout />, { seed, client });

    act(() => {
      appStateListener?.("active");
    });

    expect(idleScheduler.requestIdleCallback).toHaveBeenCalledTimes(1);
    expect(listProjects).not.toHaveBeenCalled();

    act(() => {
      idleScheduler.runIdleCallback();
    });

    await waitFor(() => {
      expect(listProjects).toHaveBeenCalledTimes(1);
    });
  });
});

function installIdleCallbackMock() {
  let pendingCallback: IdleRequestCallback | null = null;
  const requestIdleCallback = jest.fn((callback: IdleRequestCallback) => {
    pendingCallback = callback;
    return 42;
  });
  const cancelIdleCallback = jest.fn(() => {
    pendingCallback = null;
  });

  globalThis.requestIdleCallback =
    requestIdleCallback as typeof globalThis.requestIdleCallback;
  globalThis.cancelIdleCallback =
    cancelIdleCallback as typeof globalThis.cancelIdleCallback;

  return {
    requestIdleCallback,
    runIdleCallback() {
      const callback = pendingCallback;
      pendingCallback = null;
      callback?.({
        didTimeout: false,
        timeRemaining: () => 50,
      });
    },
  };
}
