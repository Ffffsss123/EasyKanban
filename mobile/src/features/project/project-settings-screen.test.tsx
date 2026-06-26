import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import React from "react";
import { AppState, Keyboard, Platform, type AppStateStatus } from "react-native";

import { type KompleteFlowApiClient } from "@/api/client";
import { demoManagerAvatarURL } from "@/demo/demo-data";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { ProjectSettingsScreen } from "@/features/project/project-settings-screen";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

let appStateListener: ((state: AppStateStatus) => void) | null = null;
let focusEffect: (() => void | (() => void)) | null = null;
const mockRouterReplace = jest.fn();

jest.mock("expo-router", () => {
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      focusEffect = effect;
    },
    useRouter: () => ({
      replace: mockRouterReplace,
    }),
  };
});

describe("ProjectSettingsScreen", () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    appStateListener = null;
    focusEffect = null;
    mockRouterReplace.mockReset();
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
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOS,
    });
    jest.restoreAllMocks();
  });

  it("defaults to the Project tab before Access and Workflow", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);

    const tabs = within(screen.getByLabelText("Project settings tabs"));
    expect(
      tabs.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel),
    ).toEqual(["Open Project tab", "Open Access tab", "Open Workflow tab"]);
    expect(
      screen.getByLabelText("Open Project tab").props.accessibilityState
        .selected,
    ).toBe(true);
    expect(
      screen.getByLabelText("Open Access tab").props.accessibilityState
        .selected,
    ).toBe(false);
    expect(
      screen.getByLabelText("Open Workflow tab").props.accessibilityState
        .selected,
    ).toBe(false);
    expect(screen.getByLabelText("Project name")).toBeOnTheScreen();
  });

  it("renames the project from the Project tab", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const updateProject = jest.fn(baseClient.updateProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      updateProject,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });

    fireEvent.changeText(screen.getByLabelText("Project name"), " Renamed Launch ");
    fireEvent.press(screen.getByText("Save project name"));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith("acc_test", "prj_000001", {
        name: "Renamed Launch",
      });
      expect(screen.getByText("Renamed Launch")).toBeOnTheScreen();
    });
  });

  it("archives the project and redirects to archived projects", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const updateProject = jest.fn(baseClient.updateProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      updateProject,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });

    fireEvent.press(screen.getByLabelText("Archive project"));
    const modal = screen.getByTestId("project-settings-action-confirmation");
    fireEvent.press(within(modal).getByText("Archive"));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith("acc_test", "prj_000001", {
        archived: true,
      });
      expect(mockRouterReplace).toHaveBeenCalledWith({
        pathname: "/(tabs)/projects",
        params: { view: "archived" },
      });
    });
  });

  it("restores an archived project from the Project tab", async () => {
    const seed = createArchivedProjectSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const updateProject = jest.fn(baseClient.updateProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      updateProject,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });

    fireEvent.press(screen.getByLabelText("Restore"));
    const modal = screen.getByTestId("project-settings-action-confirmation");
    fireEvent.press(within(modal).getByText("Restore"));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith("acc_test", "prj_000001", {
        archived: false,
      });
      expect(mockRouterReplace).toHaveBeenCalledWith({
        pathname: "/project/[projectId]",
        params: { projectId: "prj_000001" },
      });
    });
  });

  it("requires typed confirmation before deleting the project", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const deleteProject = jest.fn(baseClient.deleteProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      deleteProject,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });

    fireEvent.press(screen.getByLabelText("Delete project"));
    const modal = screen.getByTestId("project-settings-action-confirmation");
    expect(
      within(modal).getByLabelText("Confirm project action").props
        .accessibilityState?.disabled,
    ).toBe(true);

    fireEvent.changeText(
      within(modal).getByLabelText("Project delete confirmation"),
      "Mobile Launch",
    );
    fireEvent.press(within(modal).getByLabelText("Confirm project action"));

    await waitFor(() => {
      expect(deleteProject).toHaveBeenCalledWith("acc_test", "prj_000001");
      expect(mockRouterReplace).toHaveBeenCalledWith("/(tabs)/projects");
    });
  });

  it("lifts the project delete confirmation above the Android keyboard", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const keyboardListeners: Partial<Record<string, (event?: any) => void>> =
      {};
    jest.spyOn(Keyboard, "metrics").mockReturnValue(undefined);
    jest.spyOn(Keyboard, "addListener").mockImplementation((event, listener) => {
      keyboardListeners[event] = listener as (event?: any) => void;
      return {
        remove: jest.fn(),
      } as unknown as ReturnType<typeof Keyboard.addListener>;
    });

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);

    fireEvent.press(screen.getByLabelText("Delete project"));

    expect(
      screen.getByTestId("project-settings-keyboard-frame"),
    ).toBeOnTheScreen();
    await waitFor(() => {
      expect(keyboardListeners.keyboardDidShow).toBeDefined();
    });

    await act(async () => {
      keyboardListeners.keyboardDidShow?.({
        endCoordinates: { height: 340 },
      });
    });

    expect(screen.getByTestId("project-settings-keyboard-frame").props.style)
      .toEqual(
        expect.objectContaining({
          paddingBottom: 340,
        }),
      );
  });

  it("opens the access tab on demand", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);

    await openAccessTab();

    expect(
      screen.getByLabelText("Open Project tab").props.accessibilityState
        .selected,
    ).toBe(false);
    expect(
      screen.getByLabelText("Open Access tab").props.accessibilityState
        .selected,
    ).toBe(true);
    expect(screen.getByLabelText("Search company teammates")).toBeOnTheScreen();
    await waitFor(() => {
      expect(screen.getByText("Riley Analyst")).toBeOnTheScreen();
    });
  });

  it("adds an available company member into the project", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);
    await openAccessTab();

    await waitFor(() => {
      expect(screen.getByText("Riley Analyst")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText("Add Riley Analyst as member"));

    await waitFor(() => {
      expect(screen.queryByLabelText("Add Riley Analyst as member")).toBeNull();
    });
  });

  it("loads the project company directory once when access opens", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjectCompanyMembers = jest.fn(
      baseClient.listProjectCompanyMembers,
    );
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjectCompanyMembers,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });

    await openAccessTab();

    await waitFor(() => {
      expect(listProjectCompanyMembers).toHaveBeenCalledTimes(1);
      expect(listProjectCompanyMembers).toHaveBeenCalledWith(
        "acc_test",
        "prj_000001",
        expect.any(Object),
      );
    });
  });

  it("searches and refreshes the project company directory from project access", async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const fullMembers =
      createDemoSeed().companyMembersByCompany[companyId] ?? [];
    let currentMembers = (seed.companyMembersByCompany[companyId] ?? []).filter(
      (member) => member.email !== "analyst@example.com",
    );

    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjectCompanyMembers = jest.fn(
      async (_token, _projectId, input) => {
        const filtered = currentMembers.filter((member) => {
          if (!input?.query) {
            return true;
          }
          return [member.email, member.username, member.display_name]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(input.query.toLowerCase());
        });
        return {
          members: filtered.slice(0, input?.limit ?? 50),
          total_count: filtered.length,
          limit: input?.limit ?? 50,
          offset: input?.offset ?? 0,
          next_offset: undefined,
        };
      },
    );
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjectCompanyMembers,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });
    await openAccessTab();

    await waitFor(() => {
      expect(screen.queryByText("Riley Analyst")).toBeNull();
    });

    fireEvent.changeText(
      screen.getByLabelText("Search company teammates"),
      "analyst",
    );

    await waitFor(() => {
      expect(
        listProjectCompanyMembers.mock.calls.some(
          ([, requestedProjectId, input]) =>
            requestedProjectId === "prj_000001" && input?.query === "analyst",
        ),
      ).toBe(true);
    });

    currentMembers = fullMembers;

    await act(async () => {
      focusEffect?.();
      await Promise.resolve();
    });

    await act(async () => {
      appStateListener?.("active");
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByText("Riley Analyst")).toBeOnTheScreen();
    });
  });

  it("does not render a project export action", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);
    await openAccessTab();

    expect(screen.queryByText("Project export")).toBeNull();
    expect(screen.queryByLabelText("Export project workbook")).toBeNull();
  });

  it("requires confirmation before removing a project member", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);
    await openAccessTab();

    expect(
      screen.getByLabelText("Remove project member Komplete Manager").props
        .accessibilityState?.disabled,
    ).toBe(true);

    fireEvent.press(screen.getByLabelText("Remove project member Alex Worker"));
    expect(
      screen.getByTestId("project-settings-remove-confirmation"),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Cancel removal"));

    expect(screen.getByText("Alex Worker")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Remove project member Alex Worker"));
    fireEvent.press(screen.getByLabelText("Confirm removal"));

    await waitFor(
      () => {
        expect(
          screen.queryByLabelText("Remove project member Alex Worker"),
        ).toBeNull();
        expect(
          screen.getByLabelText("Add Alex Worker as member"),
        ).toBeOnTheScreen();
      },
      { timeout: 3000 },
    );
  });

  it("shows stage deletion confirmation actions", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);
    await openWorkflowTab();

    fireEvent.press(screen.getByText("Add stage"));
    fireEvent.press(screen.getByLabelText("Remove stage New Stage 5"));

    expect(
      screen.getByTestId("project-settings-remove-confirmation"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Remove stage?")).toBeOnTheScreen();
    expect(screen.getByLabelText("Cancel removal")).toBeOnTheScreen();
    expect(screen.getByLabelText("Confirm removal")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Cancel removal"));

    expect(
      screen.queryByTestId("project-settings-remove-confirmation"),
    ).toBeNull();
    expect(screen.getByDisplayValue("New Stage 5")).toBeOnTheScreen();
  });

  it("saves optional stage WIP limits with workflow changes", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const updateStages = jest.fn(baseClient.updateStages);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      updateStages,
    };

    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client,
    });
    await openWorkflowTab();

    fireEvent.changeText(screen.getByLabelText("WIP limit for Todo"), "3");
    fireEvent.press(screen.getByLabelText("Save stage flow"));

    await waitFor(() => {
      expect(updateStages).toHaveBeenCalledWith(
        "acc_test",
        "prj_000001",
        expect.arrayContaining([
          expect.objectContaining({
            name: "Todo",
            wip_limit: 3,
          }),
        ]),
      );
    });
  });

  it("toggles a project member from member to manager", async () => {
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />);
    await openAccessTab();

    expect(
      screen.getByTestId("project-role-chip-usr_000002"),
    ).toHaveTextContent("Member");

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Switch Alex Worker project role"));
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("project-role-chip-usr_000002"),
      ).toHaveTextContent("Manager");
    });
  });

  it("toggles a project manager back to member", async () => {
    const seed = createProjectManagerSeed();
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });
    await openAccessTab();

    expect(
      screen.getByTestId("project-role-chip-usr_000002"),
    ).toHaveTextContent("Manager");

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Switch Alex Worker project role"));
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("project-role-chip-usr_000002"),
      ).toHaveTextContent("Member");
    });
  });

  it("shows only the owner badge for project owners", async () => {
    const seed = createProjectOwnerCompanyUserSeed();
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });
    await openAccessTab();
    const alexRow = screen.getByTestId("project-member-row-usr_000002");

    expect(
      within(alexRow).queryByTestId("company-role-chip-usr_000002"),
    ).toBeNull();
    expect(
      within(alexRow).getByTestId("project-owner-badge-usr_000002"),
    ).toHaveTextContent("Owner");
    expect(
      within(alexRow).queryByTestId("project-role-chip-usr_000002"),
    ).toBeNull();
  });

  it("locks owner rows from project removal", async () => {
    const seed = createExternalAdminSeed();
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });
    await openAccessTab();

    expect(
      screen.getByLabelText("Remove project member Komplete Manager").props
        .accessibilityState?.disabled,
    ).toBe(true);
    expect(
      screen.getByTestId("project-owner-badge-usr_000001"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("project-role-chip-usr_000001")).toBeNull();
  });

  it("does not show company role chips for project members", async () => {
    const seed = createNonOwnerCompanyAdminSeed();
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });
    await openAccessTab();

    expect(screen.queryByTestId("company-role-chip-usr_000002")).toBeNull();
  });

  it("keeps the current user row locked", async () => {
    const seed = createCurrentUserManagerSeed();
    renderWithProviders(<ProjectSettingsScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });
    await openAccessTab();

    expect(
      screen.getByLabelText("Project role manager for Alex Worker").props
        .accessibilityState?.disabled,
    ).toBe(true);
    expect(
      screen.getByLabelText("Remove project member Alex Worker").props
        .accessibilityState?.disabled,
    ).toBe(true);
  });
});

async function openAccessTab() {
  await act(async () => {
    fireEvent.press(screen.getByLabelText("Open Access tab"));
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(screen.queryByText("Loading company teammates...")).toBeNull();
  });
}

async function openWorkflowTab() {
  await act(async () => {
    fireEvent.press(screen.getByLabelText("Open Workflow tab"));
    await Promise.resolve();
  });
  expect(screen.getByText("Stage flow")).toBeOnTheScreen();
}

function createProjectManagerSeed() {
  const seed = createDemoSeed();
  const launchProject = seed.projectSnapshots.prj_000001;
  if (!launchProject) {
    return seed;
  }
  launchProject.members = launchProject.members.map((member) =>
    member.user_id === "usr_000002"
      ? {
          ...member,
          role: "manager",
          company_role: "user",
          can_update_role: true,
          can_remove: true,
        }
      : member,
  );
  return seed;
}

function createProjectOwnerCompanyUserSeed() {
  const seed = createDemoSeed();
  const launchProject = seed.projectSnapshots.prj_000001;
  if (!launchProject) {
    return seed;
  }
  launchProject.members = launchProject.members.map((member) => {
    if (member.user_id === "usr_000001") {
      return {
        ...member,
        role: "manager",
        company_role: "admin",
        can_update_role: false,
        can_remove: false,
        guard_reason: "self",
      };
    }
    if (member.user_id === "usr_000002") {
      return {
        ...member,
        role: "owner",
        company_role: "user",
        can_update_role: false,
        can_remove: false,
        guard_reason: "owner",
        invited_by: "usr_000001",
        invited_via: "project_role_update",
      };
    }
    return member;
  });
  return seed;
}

function createExternalAdminSeed() {
  const seed = createDemoSeed();
  const companyId = seed.companies[0]!.company.id;
  seed.currentUser = {
    id: "usr_admin_000004",
    username: "company-admin",
    display_name: "Casey Admin",
    email: "casey-admin@example.com",
  };
  seed.companies = [{ company: seed.companies[0]!.company, role: "admin" }];
  seed.companyMembersByCompany[companyId] = [
    ...(seed.companyMembersByCompany[companyId] ?? []),
    {
      company_id: companyId,
      user_id: seed.currentUser.id,
      role: "admin",
      username: seed.currentUser.username,
      display_name: seed.currentUser.display_name,
      email: seed.currentUser.email,
    },
  ];
  return seed;
}

function createNonOwnerCompanyAdminSeed() {
  const seed = createDemoSeed();
  const launchProject = seed.projectSnapshots.prj_000001;
  if (!launchProject) {
    return seed;
  }
  launchProject.members = launchProject.members.map((member) =>
    member.user_id === "usr_000002"
      ? {
          ...member,
          role: "member",
          company_role: "admin",
          can_update_role: true,
          can_remove: true,
        }
      : member,
  );
  return seed;
}

function createCurrentUserManagerSeed() {
  const seed = createDemoSeed();
  const companyId = seed.companies[0]!.company.id;
  const member =
    seed.companyMembersByCompany[companyId]?.find(
      (candidate) => candidate.user_id === "usr_000002",
    ) ?? null;
  if (!member) {
    return seed;
  }

  seed.currentUser = {
    id: member.user_id,
    username: member.username ?? member.user_id,
    display_name: member.display_name,
    email: member.email ?? `${member.user_id}@example.com`,
    avatar_url: member.avatar_url,
  };
  seed.companies = [{ company: seed.companies[0]!.company, role: "user" }];
  seed.projectSnapshots.prj_000001 = {
    ...seed.projectSnapshots.prj_000001!,
    members: [
      {
        project_id: "prj_000001",
        user_id: "usr_000001",
        role: "owner",
        company_role: "admin",
        username: "manager",
        display_name: "Komplete Manager",
        email: "manager@example.com",
        avatar_url: demoManagerAvatarURL,
        can_update_role: false,
        can_remove: false,
        guard_reason: "owner",
        invited_by: "usr_000001",
        invited_via: "company_admin",
      },
      {
        project_id: "prj_000001",
        user_id: "usr_000002",
        role: "manager",
        company_role: "user",
        username: member.username ?? member.user_id,
        display_name: member.display_name,
        email: member.email,
        avatar_url: member.avatar_url,
        can_update_role: false,
        can_remove: false,
        guard_reason: "self",
        invited_by: "usr_000001",
        invited_via: "project_role_update",
      },
    ],
  };
  return seed;
}

function createArchivedProjectSeed() {
  const seed = createDemoSeed();
  const archivedAt = "2026-05-17T08:00:00.000Z";
  const project = seed.projectSnapshots.prj_000001?.project;
  if (!project) {
    return seed;
  }

  const archivedProject = {
    ...project,
    archived_at: archivedAt,
  };
  seed.projectSnapshots.prj_000001 = {
    ...seed.projectSnapshots.prj_000001!,
    project: archivedProject,
  };
  seed.projectsByCompany[project.company_id] = (
    seed.projectsByCompany[project.company_id] ?? []
  ).map((candidate) =>
    candidate.id === archivedProject.id ? archivedProject : candidate,
  );

  return seed;
}
