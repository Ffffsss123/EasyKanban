import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { type KompleteFlowApiClient } from "@/api/client";

import HomeScreen from "@/app/(tabs)/home";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { KompleteFlowProvider } from "@/state/kompleteflow-provider";

const mockPush = jest.fn();

jest.mock("expo-router", () => {
  return {
    useRouter: () => ({
      push: mockPush,
    }),
  };
});

describe("HomeScreen", () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("hides the workspace switcher when only one company is available", () => {
    renderWithProviders(<HomeScreen />);

    expect(screen.queryByText("Companies")).toBeNull();
    expect(screen.queryByText("Switch workspace")).toBeNull();
  });

  it("opens the add teammate modal from quick actions", () => {
    renderWithProviders(<HomeScreen />);

    fireEvent.press(screen.getByText("Invite"));

    expect(mockPush).toHaveBeenCalledWith("/add-company-member");
  });

  it("removes admin-only actions and hidden projects for users", () => {
    renderWithProviders(<HomeScreen />, { seed: createMemberSeed() });

    expect(screen.queryByText("Quick Actions")).toBeNull();
    expect(screen.queryByText("Invite")).toBeNull();
    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    expect(screen.queryByText("Ops Readiness")).toBeNull();
  });

  it("shows the pull-to-refresh spinner only during a manual refresh", async () => {
    let resolveOverview: (() => void) | null = null;
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const pendingOverview = new Promise<void>((resolve) => {
      resolveOverview = resolve;
    });
    const listProjects = jest.fn(async () => {
      await pendingOverview;
      return structuredClone(seed.projectsByCompany[companyId] ?? []);
    });
    const getReport = jest.fn(async () => {
      await pendingOverview;
      return {
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: [],
      };
    });
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects,
      getReport,
    };

    renderWithProviders(<HomeScreen />, { seed, client });

    await act(async () => {
      screen.getByTestId("home-scroll-view").props.refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(listProjects).toHaveBeenCalledTimes(1);
      expect(
        screen.getByTestId("home-scroll-view").props.refreshControl.props
          .refreshing,
      ).toBe(true);
    });

    await act(async () => {
      resolveOverview?.();
      await pendingOverview;
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("home-scroll-view").props.refreshControl.props
          .refreshing,
      ).toBe(false);
    });
  });

  it("clears the pull-to-refresh spinner when manual refresh fails", async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects: jest.fn(async () => {
        throw new Error("Network unavailable");
      }),
      getReport: jest.fn(async () => ({
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: [],
      })),
    };

    renderWithProviders(<HomeScreen />, { seed, client });

    act(() => {
      screen.getByTestId("home-scroll-view").props.refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("home-scroll-view").props.refreshControl.props
          .refreshing,
      ).toBe(false);
    });
  });

  it("shows invite-only workspace messaging when no workspace is assigned", () => {
    const seed = createDemoSeed();
    seed.companies = [];
    seed.projectsByCompany = {};
    seed.companyMembersByCompany = {};

    renderWithProviders(<HomeScreen />, { seed });

    expect(screen.getByText("Waiting for your workspace")).toBeOnTheScreen();
    expect(screen.getByText(
        "Your account is signed in, but no workspace has been assigned yet. Ask your KompleteFlow administrator to invite you or finish provisioning your access, then pull to refresh.",
      ),).toBeOnTheScreen();
    expect(screen.queryByText("Create workspace")).toBeNull();
  });

  it("shows workspace loading before invite-only messaging", async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const deferredBootstrap = createDeferred<
      Awaited<ReturnType<KompleteFlowApiClient["bootstrapSession"]>>
    >();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession: jest.fn(() => deferredBootstrap.promise),
    };

    render(
      <KompleteFlowProvider
        auth={{
          isLoaded: true,
          isSignedIn: true,
          activeCompanyId: companyId,
          getToken: async () => "acc_test",
          signOut: async () => undefined,
          setActiveCompany: async () => undefined,
        }}
        client={client}
      >
        <HomeScreen />
      </KompleteFlowProvider>,
    );

    expect(screen.getByText("Loading workspace")).toBeOnTheScreen();
    expect(screen.queryByText("Waiting for your workspace")).toBeNull();

    await act(async () => {
      deferredBootstrap.resolve(await baseClient.bootstrapSession("acc_test"));
      await deferredBootstrap.promise;
    });
  });
});

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, resolve, reject };
}

function createMemberSeed() {
  const seed = createDemoSeed();
  const companyId = seed.companies[0]?.company.id ?? "";
  const member =
    seed.companyMembersByCompany[companyId]?.find(
      (candidate) => candidate.role === "user",
    ) ?? null;

  if (!member) {
    throw new Error("Expected demo seed member.");
  }

  seed.currentUser = {
    id: member.user_id,
    username: member.username ?? member.user_id,
    display_name: member.display_name,
    email: member.email ?? `${member.user_id}@example.com`,
    avatar_url: member.avatar_url,
  };
  seed.companies = seed.companies.map((entry) => ({
    ...entry,
    role: "user" as const,
  }));

  return seed;
}
