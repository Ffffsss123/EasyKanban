import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import React from "react";
import { Text } from "react-native";

import {
  KompleteFlowApiError,
  type KompleteFlowApiClient,
  type ProjectEventListener,
} from "@/api/client";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { buildProjectReport, createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";
import { KompleteFlowProvider, useKompleteFlow } from "@/state/kompleteflow-provider";

type ProviderAuth = NonNullable<
  React.ComponentProps<typeof KompleteFlowProvider>["auth"]
>;

function Probe() {
  const { currentUser, projects, reports } = useKompleteFlow();

  return (
    <>
      <Text>{`user:${currentUser?.id ?? "none"}`}</Text>
      <Text>{`projects:${projects.length}`}</Text>
      <Text>{`reports:${reports.length}`}</Text>
    </>
  );
}

function HydrationProbe() {
  const {
    currentUser,
    isBootstrapping,
    isWorkspaceHydrating,
    workspaceError,
    projects,
  } = useKompleteFlow();

  return (
    <>
      <Text>{`bootstrapping:${isBootstrapping ? "yes" : "no"}`}</Text>
      <Text>{`hydrating:${isWorkspaceHydrating ? "yes" : "no"}`}</Text>
      <Text>{`user:${currentUser?.id ?? "none"}`}</Text>
      <Text>{`projects:${projects.length}`}</Text>
      <Text>{`workspace-error:${workspaceError ?? "none"}`}</Text>
    </>
  );
}

function LogoutProbe() {
  const { currentUser, isAuthenticated, logout } = useKompleteFlow();

  return (
    <>
      <Text>{`authenticated:${isAuthenticated ? "yes" : "no"}`}</Text>
      <Text>{`user:${currentUser?.id ?? "none"}`}</Text>
      <Text onPress={() => void logout()}>logout</Text>
    </>
  );
}

function DemoSessionProbe() {
  const {
    activeCompanyRole,
    currentUser,
    isAuthenticated,
    isDemoSession,
    logout,
    projects,
    startDemoSession,
  } = useKompleteFlow();

  return (
    <>
      <Text>{`authenticated:${isAuthenticated ? "yes" : "no"}`}</Text>
      <Text>{`demo:${isDemoSession ? "yes" : "no"}`}</Text>
      <Text>{`role:${activeCompanyRole ?? "none"}`}</Text>
      <Text>{`user:${currentUser?.id ?? "none"}`}</Text>
      <Text>{`projects:${projects.length}`}</Text>
      <Text onPress={startDemoSession}>start-demo</Text>
      <Text onPress={() => void logout()}>logout-demo</Text>
    </>
  );
}

function RefreshProbe({ projectId }: { projectId?: string }) {
  const {
    currentUser,
    projects,
    reports,
    workspaceError,
    refreshActiveCompany,
    loadProject,
    getProject,
  } = useKompleteFlow();
  const project = projectId ? getProject(projectId) : null;
  const firstItemTitle = project?.items[0]?.title ?? null;

  return (
    <>
      <Text>{`user:${currentUser?.id ?? "none"}`}</Text>
      <Text>{`projects:${projects.length}`}</Text>
      <Text>{`reports:${reports.length}`}</Text>
      <Text>{`workspace-error:${workspaceError ?? "none"}`}</Text>
      {projectId ? (
        <Text>{`snapshot:${getProject(projectId) ? "yes" : "no"}`}</Text>
      ) : null}
      {firstItemTitle ? <Text>{`item:${firstItemTitle}`}</Text> : null}
      <Text onPress={() => void refreshActiveCompany()}>refresh-auto</Text>
      <Text onPress={() => void refreshActiveCompany({ force: true })}>
        refresh-force
      </Text>
      {projectId ? (
        <Text onPress={() => void loadProject(projectId)}>load-project</Text>
      ) : null}
    </>
  );
}

function ProjectLifecycleProbe({ projectId }: { projectId: string }) {
  const {
    activeCompanyId,
    archivedProjects,
    deleteProject,
    getProject,
    loadArchivedProjects,
    loadProject,
    projects,
    reports,
    updateProject,
  } = useKompleteFlow();
  const snapshot = getProject(projectId);

  return (
    <>
      <Text>{`projects:${projects.length}`}</Text>
      <Text>{`archived:${archivedProjects.length}`}</Text>
      <Text>{`reports:${reports.length}`}</Text>
      <Text>{`snapshot:${snapshot ? "yes" : "no"}`}</Text>
      <Text>{`name:${snapshot?.project.name ?? "none"}`}</Text>
      <Text onPress={() => void loadProject(projectId)}>load-project</Text>
      <Text
        onPress={() =>
          void updateProject(projectId, {
            name: "Renamed Launch",
          })
        }
      >
        rename-project
      </Text>
      <Text
        onPress={() =>
          void updateProject(projectId, {
            archived: true,
          })
        }
      >
        archive-project
      </Text>
      <Text
        onPress={() =>
          void updateProject(projectId, {
            archived: false,
          })
        }
      >
        restore-project
      </Text>
      <Text
        onPress={() => {
          if (activeCompanyId) {
            void loadArchivedProjects(activeCompanyId);
          }
        }}
      >
        load-archived
      </Text>
      <Text onPress={() => void deleteProject(projectId)}>delete-project</Text>
    </>
  );
}

function AttachmentProbe({
  attachmentId,
  itemId,
  projectId,
}: {
  attachmentId: string;
  itemId: string;
  projectId: string;
}) {
  const { deleteAttachment, getProject } = useKompleteFlow();
  const snapshot = getProject(projectId);
  const attachmentCount =
    snapshot?.attachments.filter(
      (attachment) => attachment.work_item_id === itemId,
    ).length ?? 0;

  return (
    <>
      <Text>{`attachments:${attachmentCount}`}</Text>
      <Text
        onPress={() => void deleteAttachment(projectId, itemId, attachmentId)}
      >
        delete-attachment
      </Text>
    </>
  );
}

function MoveProbe({
  projectId,
  itemId,
  targetStageId,
}: {
  projectId: string;
  itemId: string;
  targetStageId: string;
}) {
  const { getProject, moveItem } = useKompleteFlow();
  const [error, setError] = React.useState<string | null>(null);
  const item =
    getProject(projectId)?.items.find((candidate) => candidate.id === itemId) ??
    null;

  return (
    <>
      <Text>{`stage:${item?.stage_id ?? "none"}`}</Text>
      <Text>{`progress:${item?.progress ?? -1}`}</Text>
      <Text
        onPress={() => {
          void moveItem(projectId, itemId, targetStageId).catch((nextError) => {
            setError(
              nextError instanceof Error ? nextError.message : "Move failed.",
            );
          });
        }}
      >
        move-item
      </Text>
      {error ? <Text>{`error:${error}`}</Text> : null}
    </>
  );
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, resolve, reject };
}

function renderBootstrappingProvider({
  auth,
  client,
}: {
  auth: ProviderAuth;
  client: KompleteFlowApiClient;
}) {
  return render(
    <KompleteFlowProvider auth={auth} client={client}>
      <Probe />
    </KompleteFlowProvider>,
  );
}

describe("KompleteFlowProvider bootstrap", () => {
  it("starts and exits an unsigned demo session with workspace admin access", async () => {
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: false,
      activeCompanyId: null,
      getToken: async () => null,
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    render(
      <KompleteFlowProvider auth={auth}>
        <DemoSessionProbe />
      </KompleteFlowProvider>,
    );

    expect(screen.getByText("authenticated:no")).toBeOnTheScreen();
    expect(screen.getByText("demo:no")).toBeOnTheScreen();
    expect(screen.getByText("user:none")).toBeOnTheScreen();

    fireEvent.press(screen.getByText("start-demo"));

    await waitFor(() => {
      expect(screen.getByText("authenticated:yes")).toBeOnTheScreen();
      expect(screen.getByText("demo:yes")).toBeOnTheScreen();
      expect(screen.getByText("role:admin")).toBeOnTheScreen();
      expect(screen.getByText("user:usr_000001")).toBeOnTheScreen();
      expect(screen.getByText("projects:2")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("logout-demo"));

    await waitFor(() => {
      expect(screen.getByText("authenticated:no")).toBeOnTheScreen();
      expect(screen.getByText("demo:no")).toBeOnTheScreen();
      expect(screen.getByText("user:none")).toBeOnTheScreen();
    });
  });

  it("unblocks the app shell before workspace hydration completes", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const deferredBootstrap = createDeferred<
      Awaited<ReturnType<KompleteFlowApiClient["bootstrapSession"]>>
    >();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession: jest.fn(() => deferredBootstrap.promise),
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: companyId,
      getToken: async () => "acc_test",
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    render(
      <KompleteFlowProvider auth={auth} client={client}>
        <HydrationProbe />
      </KompleteFlowProvider>,
    );

    expect(screen.getByText("bootstrapping:no")).toBeOnTheScreen();
    expect(screen.getByText("hydrating:yes")).toBeOnTheScreen();
    expect(screen.getByText("user:none")).toBeOnTheScreen();

    await act(async () => {
      deferredBootstrap.resolve({
        user: structuredClone(seed.currentUser),
        companies: structuredClone(seed.companies),
        active_company_id: companyId,
        active_company_overview: {
          projects: structuredClone(seed.projectsByCompany[companyId] ?? []),
          reports: (seed.projectsByCompany[companyId] ?? [])
            .map((project) => seed.projectSnapshots[project.id])
            .filter(Boolean)
            .map((project) => buildProjectReport(project!)),
        },
        notification_preferences: {
          user_id: seed.currentUser.id,
          email_enabled: true,
          invite_emails: true,
          assignment_emails: true,
          comment_emails: true,
          attachment_emails: true,
          project_digest_emails: false,
          stage_change_emails: true,
          managed_project_assignment_emails: false,
          managed_project_comment_emails: false,
          managed_project_attachment_emails: false,
          managed_project_stage_change_emails: false,
          managed_project_task_update_emails: false,
          managed_project_access_emails: false,
          managed_project_settings_emails: false,
          push_enabled: false,
          invite_push: true,
          assignment_push: true,
          comment_push: true,
          attachment_push: true,
          stage_change_push: true,
          managed_project_assignment_push: false,
          managed_project_comment_push: false,
          managed_project_attachment_push: false,
          managed_project_stage_change_push: false,
          managed_project_task_update_push: false,
          managed_project_access_push: false,
          managed_project_settings_push: false,
          updated_at: new Date().toISOString(),
        },
      });
      await deferredBootstrap.promise;
    });

    await waitFor(() => {
      expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();
    });
    expect(screen.getByText("hydrating:no")).toBeOnTheScreen();
  });

  it("signs out and resets local state when bootstrap loses authorization", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const signOut = jest.fn(async () => undefined);
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession: jest.fn(async () => {
        throw new KompleteFlowApiError("Unauthorized", 401);
      }),
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: companyId,
      getToken: async () => "acc_test",
      signOut,
      setActiveCompany: async () => undefined,
    };

    render(
      <KompleteFlowProvider auth={auth} client={client}>
        <HydrationProbe />
      </KompleteFlowProvider>,
    );

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("user:none")).toBeOnTheScreen();
  });

  it("marks the local session signed out before Clerk sign-out settles", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const deferredSignOut = createDeferred<void>();
    const signOut = jest.fn(() => deferredSignOut.promise);

    renderWithProviders(<LogoutProbe />, {
      auth: {
        activeCompanyId: companyId,
        signOut,
      },
      seed,
    });

    expect(screen.getByText("authenticated:yes")).toBeOnTheScreen();
    expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();

    fireEvent.press(screen.getByText("logout"));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.getByText("authenticated:no")).toBeOnTheScreen();
    expect(screen.getByText("user:none")).toBeOnTheScreen();

    await act(async () => {
      deferredSignOut.resolve(undefined);
      await deferredSignOut.promise;
    });
  });

  it("loads scoped reports but skips admin-only company endpoints for user sessions", async () => {
    const seed = createMemberSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const bootstrapSession = jest.fn(baseClient.bootstrapSession);
    const getReport = jest.fn(baseClient.getReport);
    const listCompanyMembers = jest.fn(baseClient.listCompanyMembers);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession,
      getReport,
      listCompanyMembers,
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: seed.companies[0]?.company.id ?? null,
      getToken: async () => "acc_test",
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    renderBootstrappingProvider({ auth, client });

    await waitFor(() => {
      expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();
    });

    expect(screen.getByText("projects:1")).toBeOnTheScreen();
    expect(screen.getByText("reports:1")).toBeOnTheScreen();
    expect(bootstrapSession).toHaveBeenCalledWith("acc_test");
    expect(getReport).not.toHaveBeenCalled();
    expect(listCompanyMembers).not.toHaveBeenCalled();
  });

  it("skips bootstrapping the full company member directory for manager sessions", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const bootstrapSession = jest.fn(baseClient.bootstrapSession);
    const getReport = jest.fn(baseClient.getReport);
    const listCompanyMembers = jest.fn(baseClient.listCompanyMembers);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession,
      getReport,
      listCompanyMembers,
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: seed.companies[0]?.company.id ?? null,
      getToken: async () => "acc_test",
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    renderBootstrappingProvider({ auth, client });

    await waitFor(() => {
      expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();
    });

    expect(bootstrapSession).toHaveBeenCalledWith("acc_test");
    expect(getReport).not.toHaveBeenCalled();
    expect(listCompanyMembers).not.toHaveBeenCalled();
  });

  it("does not fall back to legacy workspace requests when bootstrap is unavailable", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const bootstrapSession = jest.fn(async () => {
      throw new KompleteFlowApiError("Not found", 404);
    });
    const listProjects = jest.fn(baseClient.listProjects);
    const getReport = jest.fn(baseClient.getReport);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession,
      listProjects,
      getReport,
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: companyId,
      getToken: async () => "acc_test",
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    render(
      <KompleteFlowProvider auth={auth} client={client}>
        <HydrationProbe />
      </KompleteFlowProvider>,
    );

    await waitFor(() => {
      expect(bootstrapSession).toHaveBeenCalledWith("acc_test");
    });
    expect(listProjects).not.toHaveBeenCalled();
    expect(getReport).not.toHaveBeenCalled();
  });

  it("keeps bootstrap failures on the bootstrap path", async () => {
    const seed = createMemberSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const bootstrapSession = jest.fn(async () => {
      throw new KompleteFlowApiError("Temporary server error", 500);
    });
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession,
    };
    const auth: ProviderAuth = {
      isLoaded: true,
      isSignedIn: true,
      activeCompanyId: seed.companies[0]?.company.id ?? null,
      getToken: async () => "acc_test",
      signOut: async () => undefined,
      setActiveCompany: async () => undefined,
    };

    render(
      <KompleteFlowProvider auth={auth} client={client}>
        <HydrationProbe />
      </KompleteFlowProvider>,
    );

    await waitFor(() => {
      expect(bootstrapSession).toHaveBeenCalledWith("acc_test");
    });
    expect(
      screen.getByText(
        "workspace-error:We couldn't load your workspace right now. Please try again.",
      ),
    ).toBeOnTheScreen();
  });

  it("does not rerun bootstrap after hydration selects the initial company", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjects = jest.fn(baseClient.listProjects);
    const getReport = jest.fn(baseClient.getReport);
    const bootstrapSession = jest.fn(async () => ({
      user: structuredClone(seed.currentUser),
      companies: structuredClone(seed.companies),
      active_company_id: null,
      active_company_overview: null,
      notification_preferences: {
        user_id: seed.currentUser.id,
        email_enabled: true,
        invite_emails: true,
        assignment_emails: true,
        comment_emails: true,
        attachment_emails: true,
        project_digest_emails: false,
        stage_change_emails: true,
        managed_project_assignment_emails: false,
        managed_project_comment_emails: false,
        managed_project_attachment_emails: false,
        managed_project_stage_change_emails: false,
        managed_project_task_update_emails: false,
        managed_project_access_emails: false,
        managed_project_settings_emails: false,
        push_enabled: false,
        invite_push: true,
        assignment_push: true,
        comment_push: true,
        attachment_push: true,
        stage_change_push: true,
        managed_project_assignment_push: false,
        managed_project_comment_push: false,
        managed_project_attachment_push: false,
        managed_project_stage_change_push: false,
        managed_project_task_update_push: false,
        managed_project_access_push: false,
        managed_project_settings_push: false,
        updated_at: new Date().toISOString(),
      },
    }));
    const client: KompleteFlowApiClient = {
      ...baseClient,
      bootstrapSession,
      listProjects,
      getReport,
    };

    function Harness() {
      const [activeCompanyId, setActiveCompanyId] = React.useState<
        string | null
      >(null);
      const auth: ProviderAuth = {
        isLoaded: true,
        isSignedIn: true,
        activeCompanyId,
        getToken: async () => "acc_test",
        signOut: async () => undefined,
        setActiveCompany: async (nextCompanyId) => {
          setActiveCompanyId(nextCompanyId);
        },
      };

      return (
        <KompleteFlowProvider auth={auth} client={client}>
          <Probe />
        </KompleteFlowProvider>
      );
    }

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();
    });

    expect(screen.getByText("projects:1")).toBeOnTheScreen();
    expect(screen.getByText("reports:1")).toBeOnTheScreen();
    expect(bootstrapSession).toHaveBeenCalledTimes(1);
    expect(listProjects).toHaveBeenCalledTimes(1);
    expect(getReport).toHaveBeenCalledTimes(1);
    expect(listProjects).toHaveBeenCalledWith("acc_test", companyId);
    expect(getReport).toHaveBeenCalledWith("acc_test", companyId);
  });
});

describe("KompleteFlowProvider company refresh", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("refreshes active company projects and reports without loading admin-only endpoints", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const allProjects = seed.projectsByCompany[companyId] ?? [];
    const initialProject = allProjects[0];
    if (!initialProject || allProjects.length < 2) {
      throw new Error("Expected demo seed projects.");
    }

    let currentProjects = [initialProject];
    const baseClient = createMockKompleteFlowApiClient(seed);
    const listCompanyMembers = jest.fn(baseClient.listCompanyMembers);
    const listProjects = jest.fn(async () => structuredClone(currentProjects));
    const getReport = jest.fn(async () => ({
      company_id: companyId,
      generated_at: new Date().toISOString(),
      project_reports: currentProjects
        .map((project) => seed.projectSnapshots[project.id])
        .filter(Boolean)
        .map((project) => buildProjectReport(project!)),
    }));
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects,
      getReport,
      listCompanyMembers,
    };

    renderWithProviders(<RefreshProbe />, { seed, client });

    expect(screen.getByText("projects:1")).toBeOnTheScreen();
    expect(screen.getByText("reports:1")).toBeOnTheScreen();

    currentProjects = allProjects;
    fireEvent.press(screen.getByText("refresh-force"));

    await waitFor(() => {
      expect(screen.getByText("projects:2")).toBeOnTheScreen();
    });
    expect(screen.getByText("reports:2")).toBeOnTheScreen();
    expect(screen.getByText(`user:${seed.currentUser.id}`)).toBeOnTheScreen();
    expect(listCompanyMembers).not.toHaveBeenCalled();
  });

  it("keeps current workspace visible when active company refresh fails", async () => {
    const seed = createMemberSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects: jest.fn(async () => {
        throw new KompleteFlowApiError("Internal Server Error", 500);
      }),
    };

    renderWithProviders(<RefreshProbe />, { seed, client });

    fireEvent.press(screen.getByText("refresh-force"));

    await waitFor(() => {
      expect(
        screen.getByText(`user:${seed.currentUser.id}`),
      ).toBeOnTheScreen();
    });
    expect(screen.getByText("workspace-error:none")).toBeOnTheScreen();
  });

  it("throttles automatic refreshes but lets forced refresh bypass the cooldown", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const visibleProjects = [
      (seed.projectsByCompany[companyId] ?? [])[0],
    ].filter(Boolean);
    const dateNow = jest.spyOn(Date, "now");
    let now = 1_000_000;
    dateNow.mockImplementation(() => now);

    const baseClient = createMockKompleteFlowApiClient(seed);
    const listProjects = jest.fn(async () => structuredClone(visibleProjects));
    const getReport = jest.fn(async () => ({
      company_id: companyId,
      generated_at: new Date(now).toISOString(),
      project_reports: visibleProjects
        .map((project) => seed.projectSnapshots[project!.id])
        .filter(Boolean)
        .map((project) => buildProjectReport(project!)),
    }));
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects,
      getReport,
    };

    renderWithProviders(<RefreshProbe />, { seed, client });

    fireEvent.press(screen.getByText("refresh-auto"));
    await waitFor(() => {
      expect(listProjects).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(screen.getByText("refresh-auto"));
    expect(listProjects).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByText("refresh-force"));
    await waitFor(() => {
      expect(listProjects).toHaveBeenCalledTimes(2);
    });
  });

  it("prunes removed project snapshots and closes project subscriptions on refresh", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const projectId = seed.projectsByCompany[companyId]?.[0]?.id;
    if (!projectId) {
      throw new Error("Expected demo seed project.");
    }

    let currentProjects = [seed.projectsByCompany[companyId][0]];
    const unsubscribe = jest.fn();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects: jest.fn(async () => structuredClone(currentProjects)),
      getReport: jest.fn(async () => ({
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: currentProjects
          .map((project) => seed.projectSnapshots[project.id])
          .filter(Boolean)
          .map((project) => buildProjectReport(project!)),
      })),
      subscribeProject: jest.fn(() => unsubscribe),
    };

    renderWithProviders(<RefreshProbe projectId={projectId} />, {
      seed,
      client,
    });

    expect(screen.getByText("snapshot:yes")).toBeOnTheScreen();

    fireEvent.press(screen.getByText("load-project"));
    await waitFor(() => {
      expect(client.subscribeProject).toHaveBeenCalledWith(
        projectId,
        expect.any(Function),
        expect.any(Function),
      );
    });

    currentProjects = [];
    fireEvent.press(screen.getByText("refresh-force"));

    await waitFor(() => {
      expect(screen.getByText("projects:0")).toBeOnTheScreen();
    });
    expect(screen.getByText("reports:0")).toBeOnTheScreen();
    expect(screen.getByText("snapshot:no")).toBeOnTheScreen();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("refreshes the project snapshot when a project event arrives", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const projectId = seed.projectsByCompany[companyId]?.[0]?.id;
    if (!projectId) {
      throw new Error("Expected demo seed project.");
    }

    const baseClient = createMockKompleteFlowApiClient(seed);
    let currentSnapshot = structuredClone(seed.projectSnapshots[projectId]);
    let projectListener: ProjectEventListener | null = null;
    const client: KompleteFlowApiClient = {
      ...baseClient,
      getProject: jest.fn(async () => structuredClone(currentSnapshot)),
      subscribeProject: jest.fn((_projectId, _accessToken, listener) => {
        projectListener = listener;
        return () => undefined;
      }),
    };

    renderWithProviders(<RefreshProbe projectId={projectId} />, {
      seed,
      client,
    });

    expect(screen.getByText(`item:${seed.projectSnapshots[projectId].items[0]?.title}`)).toBeOnTheScreen();

    fireEvent.press(screen.getByText("load-project"));
    await waitFor(() => {
      expect(client.subscribeProject).toHaveBeenCalledWith(
        projectId,
        expect.any(Function),
        expect.any(Function),
      );
    });

    currentSnapshot = {
      ...currentSnapshot,
      items: currentSnapshot.items.map((item, index) =>
        index === 0 ? { ...item, title: "Socket refreshed title" } : item,
      ),
    };

    await act(async () => {
      projectListener?.({
        type: "item.updated",
        project_id: projectId,
        payload: { id: currentSnapshot.items[0]?.id ?? "" },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("item:Socket refreshed title")).toBeOnTheScreen();
    });
  });

  it("removes the project locally when a socket refresh loses access", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const projectId = seed.projectsByCompany[companyId]?.[0]?.id;
    if (!projectId) {
      throw new Error("Expected demo seed project.");
    }

    let projectListener: ProjectEventListener | null = null;
    const remainingProjects = (seed.projectsByCompany[companyId] ?? []).filter(
      (project) => project.id !== projectId,
    );
    const baseClient = createMockKompleteFlowApiClient(seed);
    let shouldDenySnapshot = false;
    const client: KompleteFlowApiClient = {
      ...baseClient,
      getProject: jest.fn(async () => {
        if (shouldDenySnapshot) {
          throw new KompleteFlowApiError("Forbidden", 403);
        }
        return structuredClone(seed.projectSnapshots[projectId]);
      }),
      listProjects: jest.fn(async () => structuredClone(remainingProjects)),
      getReport: jest.fn(async () => ({
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: remainingProjects
          .map((project) => seed.projectSnapshots[project.id])
          .filter(Boolean)
          .map((project) => buildProjectReport(project!)),
      })),
      subscribeProject: jest.fn((_projectId, _accessToken, listener) => {
        projectListener = listener;
        return () => undefined;
      }),
    };

    renderWithProviders(<RefreshProbe projectId={projectId} />, {
      seed,
      client,
    });

    fireEvent.press(screen.getByText("load-project"));
    await waitFor(() => {
      expect(client.subscribeProject).toHaveBeenCalledWith(
        projectId,
        expect.any(Function),
        expect.any(Function),
      );
    });

    shouldDenySnapshot = true;

    await act(async () => {
      projectListener?.({
        type: "project.member.removed",
        project_id: projectId,
        payload: { user_id: seed.currentUser.id },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("snapshot:no")).toBeOnTheScreen();
    });
    expect(screen.getByText(`projects:${remainingProjects.length}`),).toBeOnTheScreen();
    expect(screen.getByText(`reports:${remainingProjects.length}`)).toBeOnTheScreen();
  });

  it("updates local project caches for rename, archive, restore, and delete", async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const projectId = seed.projectsByCompany[companyId]?.[0]?.id;
    if (!projectId) {
      throw new Error("Expected demo seed project.");
    }
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      updateProject: jest.fn(baseClient.updateProject),
      deleteProject: jest.fn(baseClient.deleteProject),
    };

    renderWithProviders(<ProjectLifecycleProbe projectId={projectId} />, {
      seed,
      client,
    });

    fireEvent.press(screen.getByText("load-project"));
    await waitFor(() => {
      expect(screen.getByText("snapshot:yes")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("rename-project"));
    await waitFor(() => {
      expect(screen.getByText("name:Renamed Launch")).toBeOnTheScreen();
    });
    expect(client.updateProject).toHaveBeenCalledWith("acc_test", projectId, {
      name: "Renamed Launch",
    });

    fireEvent.press(screen.getByText("archive-project"));
    await waitFor(() => {
      expect(screen.getByText("projects:1")).toBeOnTheScreen();
      expect(screen.getByText("archived:1")).toBeOnTheScreen();
      expect(screen.getByText("reports:1")).toBeOnTheScreen();
      expect(screen.getByText("snapshot:no")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("restore-project"));
    await waitFor(() => {
      expect(screen.getByText("projects:2")).toBeOnTheScreen();
      expect(screen.getByText("archived:0")).toBeOnTheScreen();
      expect(screen.getByText("reports:2")).toBeOnTheScreen();
      expect(screen.getByText("snapshot:yes")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("delete-project"));
    await waitFor(() => {
      expect(screen.getByText("projects:1")).toBeOnTheScreen();
      expect(screen.getByText("reports:1")).toBeOnTheScreen();
      expect(screen.getByText("snapshot:no")).toBeOnTheScreen();
    });
    expect(client.deleteProject).toHaveBeenCalledWith("acc_test", projectId);
  });

  it("removes deleted direct attachments from the local project cache", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      deleteAttachment: jest.fn(baseClient.deleteAttachment),
    };

    renderWithProviders(
      <AttachmentProbe
        attachmentId="att_000001"
        itemId="itm_000001"
        projectId="prj_000001"
      />,
      { seed, client },
    );

    expect(screen.getByText("attachments:1")).toBeOnTheScreen();

    fireEvent.press(screen.getByText("delete-attachment"));

    await waitFor(() => {
      expect(screen.getByText("attachments:0")).toBeOnTheScreen();
    });
    expect(client.deleteAttachment).toHaveBeenCalledWith(
      "acc_test",
      "prj_000001",
      "itm_000001",
      "att_000001",
    );
  });
});

describe("KompleteFlowProvider optimistic moveItem", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("moves the item locally before the move request resolves and keeps the moved state after success", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const deferred = createDeferred<void>();
    const moveItem = jest.fn(async (...args: Parameters<KompleteFlowApiClient["moveItem"]>) => {
      await deferred.promise;
      return baseClient.moveItem(...args);
    });
    const getProject = jest.fn(baseClient.getProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      moveItem,
      getProject,
    };

    renderWithProviders(
      <MoveProbe
        projectId="prj_000001"
        itemId="itm_000001"
        targetStageId="stg_done"
      />,
      { seed, client },
    );

    expect(screen.getByText("stage:stg_progress")).toBeOnTheScreen();
    expect(screen.getByText("progress:50")).toBeOnTheScreen();

    fireEvent.press(screen.getByText("move-item"));

    await waitFor(() => {
      expect(screen.getByText("stage:stg_done")).toBeOnTheScreen();
    });
    expect(screen.getByText("progress:100")).toBeOnTheScreen();
    expect(getProject).not.toHaveBeenCalled();

    await act(async () => {
      deferred.resolve();
    });

    await waitFor(() => {
      expect(getProject).toHaveBeenCalledWith("acc_test", "prj_000001");
    });
    expect(screen.getByText("stage:stg_done")).toBeOnTheScreen();
    expect(screen.getByText("progress:100")).toBeOnTheScreen();
  });

  it("rolls back the optimistic move and refreshes the project when the request fails", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const deferred = createDeferred<void>();
    const moveItem = jest.fn(async () => {
      await deferred.promise;
      return baseClient.moveItem("acc_test", "prj_000001", "itm_000001", "stg_done");
    });
    const getProject = jest.fn(baseClient.getProject);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      moveItem,
      getProject,
    };

    renderWithProviders(
      <MoveProbe
        projectId="prj_000001"
        itemId="itm_000001"
        targetStageId="stg_done"
      />,
      { seed, client },
    );

    fireEvent.press(screen.getByText("move-item"));

    await waitFor(() => {
      expect(screen.getByText("stage:stg_done")).toBeOnTheScreen();
    });
    expect(screen.getByText("progress:100")).toBeOnTheScreen();

    await act(async () => {
      deferred.reject(new Error("Unable to move item."));
    });

    await waitFor(() => {
      expect(screen.getByText("stage:stg_progress")).toBeOnTheScreen();
    });
    expect(screen.getByText("progress:50")).toBeOnTheScreen();
    expect(screen.getByText("error:Unable to move item.")).toBeOnTheScreen();
    await waitFor(() => {
      expect(getProject).toHaveBeenCalledWith("acc_test", "prj_000001");
    });
  });
});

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
