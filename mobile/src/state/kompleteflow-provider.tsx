import React, {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth, useClerk } from "@clerk/clerk-expo";

import {
  KompleteFlowApiError,
  buildProjectShareURL,
  createHttpKompleteFlowApiClient,
  type KompleteFlowApiClient,
} from "@/api/client";
import { createDemoSeed } from "@/demo/demo-data";
import { createMockKompleteFlowApiClient } from "@/demo/mock-client";
import {
  createDemoWorkspaceSeed,
  type DemoWorkspaceSeed,
} from "@/demo/workspace-seed";
import type {
  ApiAttachment,
  ApiCompanyAudit,
  ApiCompanyOperations,
  ApiProject,
  ApiProjectShareListItem,
  ApiProjectReport,
  ApiStage,
  ApiWorkItem,
  CompanyBulkInvitationSummary,
  CompanyMemberView,
  CompanyMembersPage,
  CompanyRole,
  CompanyWithRole,
  DigestDelivery,
  NotificationPreferences,
  NotificationPreferencesInput,
  ProjectRole,
  ProjectSnapshotModel,
  SessionUser,
  SessionBootstrap,
  ShareExpiryOption,
  UploadAttachmentInput,
  UploadCurrentUserAvatarInput,
  UpdateProjectInput,
  UpdateWorkItemInput,
} from "@/api/contracts";
import { buildProjectReport } from "@/lib/project-report";
import {
  clearStoredPushToken,
  getStoredPushToken,
  refreshPushTokenIfPermitted,
  requestPushToken,
  type PushRegistrationResult,
} from "@/notifications/push-notifications";

type AuthAdapter = {
  isLoaded: boolean;
  isSignedIn: boolean;
  activeCompanyId: string | null;
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  setActiveCompany: (companyId: string | null) => Promise<void>;
};

type WorkspaceBootstrap = Omit<
  SessionBootstrap,
  "notification_preferences"
> & {
  notification_preferences: NotificationPreferences | null;
};

type ProviderSeed = {
  currentUser?: SessionUser | null;
  companies?: CompanyWithRole[];
  companyMembersByCompany?: Record<string, CompanyMemberView[]>;
  notificationPreferences?: NotificationPreferences | null;
  activeCompanyId?: string | null;
  projectsByCompany?: Record<string, ApiProject[]>;
  archivedProjectsByCompany?: Record<string, ApiProject[]>;
  reportsByCompany?: Record<string, ApiProjectReport[]>;
  auditByCompany?: Record<string, ApiCompanyAudit>;
  operationsByCompany?: Record<string, ApiCompanyOperations>;
  projectSnapshots?: Record<string, ProjectSnapshotModel>;
};

type DemoSession = {
  activeCompanyId: string | null;
  client: KompleteFlowApiClient;
  seed: DemoWorkspaceSeed;
};

type DemoSessionControls = {
  isDemoSession: boolean;
  startDemoSession: () => void;
};

type KompleteFlowContextValue = {
  isAuthenticated: boolean;
  isDemoSession: boolean;
  isBootstrapping: boolean;
  isLoading: boolean;
  isWorkspaceHydrating: boolean;
  workspaceError: string | null;
  currentUser: SessionUser | null;
  companies: CompanyWithRole[];
  activeCompanyId: string | null;
  activeCompanyRole: CompanyRole | null;
  projects: ApiProject[];
  archivedProjects: ApiProject[];
  reports: ApiProjectReport[];
  isActiveCompanyRefreshing: boolean;
  isArchivedProjectsLoading: boolean;
  audit: ApiCompanyAudit | null;
  operations: ApiCompanyOperations | null;
  notificationPreferences: NotificationPreferences | null;
  logout: () => Promise<void>;
  startDemoSession: () => void;
  recoverSession: () => Promise<void>;
  updateCurrentUserProfile: (input: {
    display_name: string | null;
  }) => Promise<SessionUser>;
  uploadCurrentUserAvatar: (
    input: UploadCurrentUserAvatarInput,
  ) => Promise<SessionUser>;
  removeCurrentUserAvatar: () => Promise<SessionUser>;
  setActiveCompany: (companyId: string) => Promise<void>;
  refreshActiveCompany: (options?: {
    force?: boolean;
    silent?: boolean;
  }) => Promise<void>;
  listCompanyMembers: (
    companyId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) => Promise<CompanyMembersPage>;
  listProjectCompanyMembers: (
    projectId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) => Promise<CompanyMembersPage>;
  loadNotificationPreferences: () => Promise<void>;
  loadAudit: (companyId: string) => Promise<void>;
  isAuditLoading: boolean;
  loadOperations: (companyId: string) => Promise<void>;
  isOperationsLoading: boolean;
  sendDigest: (companyId: string) => Promise<DigestDelivery>;
  updateNotificationPreferences: (
    input: NotificationPreferencesInput,
  ) => Promise<NotificationPreferences>;
  registerCurrentDeviceForPush: () => Promise<PushRegistrationResult>;
  unregisterCurrentDeviceForPush: () => Promise<void>;
  isNotificationPreferencesLoading: boolean;
  createProject: (input: {
    name: string;
    keyPrefix: string;
    description: string;
    ownerUserId?: string;
  }) => Promise<ApiProject>;
  loadArchivedProjects: (companyId?: string) => Promise<void>;
  updateProject: (
    projectId: string,
    input: UpdateProjectInput,
  ) => Promise<ApiProject>;
  deleteProject: (projectId: string) => Promise<void>;
  inviteCompanyMember: (input: {
    email: string;
    role: CompanyRole;
    projectIds?: string[];
  }) => Promise<void>;
  inviteCompanyMembersBulk: (input: {
    emails: string[];
    role: CompanyRole;
    projectIds?: string[];
  }) => Promise<CompanyBulkInvitationSummary>;
  updateCompanyMemberRole: (userId: string, role: CompanyRole) => Promise<void>;
  createProjectShare: (
    projectId: string,
    input: { includeDescription: boolean; expiry: ShareExpiryOption },
  ) => Promise<string>;
  listProjectShares: () => Promise<ApiProjectShareListItem[]>;
  deleteProjectShare: (shareId: string) => Promise<void>;
  getProject: (projectId: string) => ProjectSnapshotModel | null;
  loadProject: (projectId: string) => Promise<void>;
  refreshProject: (projectId: string) => Promise<void>;
  isProjectLoading: (projectId: string) => boolean;
  canManageProject: (projectId: string) => boolean;
  addProjectMember: (
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => Promise<void>;
  updateProjectMemberRole: (
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => Promise<void>;
  inviteProjectMember: (
    projectId: string,
    email: string,
    role: ProjectRole,
  ) => Promise<void>;
  removeProjectMember: (projectId: string, userId: string) => Promise<void>;
  saveProjectStages: (
    projectId: string,
    stages: {
      id?: string;
      name: string;
      order: number;
      category: string;
      wip_limit?: number | null;
    }[],
  ) => Promise<void>;
  createQuickItem: (projectId: string, title: string) => Promise<void>;
  updateItem: (
    projectId: string,
    itemId: string,
    input: UpdateWorkItemInput,
  ) => Promise<void>;
  duplicateItem: (projectId: string, itemId: string) => Promise<ApiWorkItem>;
  deleteItem: (projectId: string, itemId: string) => Promise<void>;
  uploadAttachment: (
    projectId: string,
    itemId: string,
    input: UploadAttachmentInput,
  ) => Promise<ApiAttachment>;
  deleteAttachment: (
    projectId: string,
    itemId: string,
    attachmentId: string,
  ) => Promise<void>;
  moveItem: (
    projectId: string,
    itemId: string,
    stageId: string,
    beforeItemId?: string | null,
  ) => Promise<void>;
  addComment: (
    projectId: string,
    itemId: string,
    body: string,
  ) => Promise<void>;
};

const liveClient = createHttpKompleteFlowApiClient();
const KompleteFlowContext = createContext<KompleteFlowContextValue | null>(null);
const ACTIVE_COMPANY_REFRESH_COOLDOWN_MS = 15_000;

function shouldResetAuthSession(error: unknown) {
  if (error instanceof KompleteFlowApiError) {
    return error.status === 401 || error.status === 403;
  }
  return error instanceof Error && error.message === "Sign in required.";
}

function readWorkspaceError(error: unknown) {
  if (error instanceof KompleteFlowApiError && error.status >= 500) {
    return "We couldn't load your workspace right now. Please try again.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unable to load your workspace right now.";
}

function companyRoleFor(
  companies: CompanyWithRole[],
  companyId: string | null,
): CompanyRole | null {
  if (!companyId) {
    return null;
  }
  return (
    companies.find((candidate) => candidate.company.id === companyId)?.role ??
    null
  );
}

function canAccessAdminCompanyData(role: CompanyRole | null) {
  return role === "admin";
}

export function KompleteFlowProvider({
  children,
  client = liveClient,
  seed,
  auth,
}: React.PropsWithChildren<{
  client?: KompleteFlowApiClient;
  seed?: ProviderSeed;
  auth?: AuthAdapter;
}>) {
  const [demoSession, setDemoSession] = useState<DemoSession | null>(null);

  function startDemoSession() {
    const demoSeed = createDemoSeed();
    const demoWorkspaceSeed = createDemoWorkspaceSeed(demoSeed);
    setDemoSession({
      activeCompanyId: demoWorkspaceSeed.activeCompanyId,
      client: createMockKompleteFlowApiClient(demoSeed),
      seed: demoWorkspaceSeed,
    });
  }

  const demoControls: DemoSessionControls = {
    isDemoSession: Boolean(demoSession),
    startDemoSession,
  };

  if (demoSession) {
    return (
      <KompleteFlowProviderBase
        key="demo"
        auth={{
          isLoaded: true,
          isSignedIn: true,
          activeCompanyId: demoSession.activeCompanyId,
          getToken: async () => "acc_demo",
          signOut: async () => {
            setDemoSession(null);
          },
          setActiveCompany: async (companyId) => {
            setDemoSession((current) =>
              current ? { ...current, activeCompanyId: companyId } : current,
            );
          },
        }}
        client={demoSession.client}
        demoControls={demoControls}
        seed={demoSession.seed}
      >
        {children}
      </KompleteFlowProviderBase>
    );
  }

  if (auth) {
    return (
      <KompleteFlowProviderBase
        key="provided"
        auth={auth}
        client={client}
        demoControls={demoControls}
        seed={seed}
      >
        {children}
      </KompleteFlowProviderBase>
    );
  }

  return (
    <LiveKompleteFlowProvider
      client={client}
      demoControls={demoControls}
      seed={seed}
    >
      {children}
    </LiveKompleteFlowProvider>
  );
}

function LiveKompleteFlowProvider({
  children,
  client,
  demoControls,
  seed,
}: React.PropsWithChildren<{
  client: KompleteFlowApiClient;
  demoControls: DemoSessionControls;
  seed?: ProviderSeed;
}>) {
  const { getToken, isLoaded, isSignedIn, orgId } = useAuth();
  const clerk = useClerk();

  return (
    <KompleteFlowProviderBase
      auth={{
        isLoaded,
        isSignedIn: Boolean(isSignedIn),
        activeCompanyId: orgId ?? null,
        getToken: async () => {
          const token = await getToken();
          return token ?? null;
        },
        signOut: async () => {
          await clerk.signOut();
        },
        setActiveCompany: async (companyId) => {
          if (!isLoaded || !isSignedIn) {
            return;
          }
          await clerk.setActive({
            organization: companyId ?? undefined,
          });
        },
      }}
      client={client}
      demoControls={demoControls}
      seed={seed}
    >
      {children}
    </KompleteFlowProviderBase>
  );
}

function KompleteFlowProviderBase({
  children,
  client,
  demoControls,
  seed,
  auth,
}: React.PropsWithChildren<{
  client: KompleteFlowApiClient;
  demoControls: DemoSessionControls;
  seed?: ProviderSeed;
  auth: AuthAdapter;
}>) {
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(
    seed?.currentUser ?? null,
  );
  const [companies, setCompanies] = useState<CompanyWithRole[]>(
    seed?.companies ?? [],
  );
  const [notificationPreferences, setNotificationPreferences] =
    useState<NotificationPreferences | null>(
      seed?.notificationPreferences ?? null,
    );
  const [activeCompanyIdState, setActiveCompanyIdState] = useState<
    string | null
  >(seed?.activeCompanyId ?? null);
  const [projectsByCompany, setProjectsByCompany] = useState<
    Record<string, ApiProject[]>
  >(seed?.projectsByCompany ?? {});
  const [archivedProjectsByCompany, setArchivedProjectsByCompany] = useState<
    Record<string, ApiProject[]>
  >(seed?.archivedProjectsByCompany ?? {});
  const [reportsByCompany, setReportsByCompany] = useState<
    Record<string, ApiProjectReport[]>
  >(seed?.reportsByCompany ?? {});
  const [auditByCompany, setAuditByCompany] = useState<
    Record<string, ApiCompanyAudit>
  >(seed?.auditByCompany ?? {});
  const [operationsByCompany, setOperationsByCompany] = useState<
    Record<string, ApiCompanyOperations>
  >(seed?.operationsByCompany ?? {});
  const [projectSnapshots, setProjectSnapshots] = useState<
    Record<string, ProjectSnapshotModel>
  >(seed?.projectSnapshots ?? {});
  const [hasCompletedWorkspaceHydration, setHasCompletedWorkspaceHydration] = useState(
    Boolean(seed),
  );
  const [isLoading, setIsLoading] = useState(
    !seed && auth.isLoaded && auth.isSignedIn,
  );
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [projectLoadingById, setProjectLoadingById] = useState<
    Record<string, boolean>
  >({});
  const [isActiveCompanyRefreshing, setIsActiveCompanyRefreshing] =
    useState(false);
  const [archivedProjectsLoadingByCompany, setArchivedProjectsLoadingByCompany] =
    useState<Record<string, boolean>>({});
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [
    isNotificationPreferencesLoading,
    setIsNotificationPreferencesLoading,
  ] = useState(false);
  const [isAuditLoading, setIsAuditLoading] = useState(false);
  const [isOperationsLoading, setIsOperationsLoading] = useState(false);

  const subscriptionsRef = useRef<Record<string, () => void>>({});
  const lastRefreshedAtRef = useRef<Record<string, number>>({});
  const activeCompanyRefreshPromisesRef = useRef<
    Partial<Record<string, Promise<void>>>
  >({});
  const bootstrapPromiseRef = useRef<Promise<void> | null>(null);
  const workspaceVersionRef = useRef(0);
  const isSessionActive = auth.isSignedIn && !isEndingSession;

  useEffect(() => {
    return () => {
      closeProjectSubscriptions(subscriptionsRef.current);
    };
  }, []);

  useEffect(() => {
    if (!auth.isSignedIn && isEndingSession) {
      setIsEndingSession(false);
    }
  }, [auth.isSignedIn, isEndingSession]);

  const activeCompanyId = auth.activeCompanyId ?? activeCompanyIdState;
  const activeCompanyRole = companyRoleFor(companies, activeCompanyId);
  const projects = activeCompanyId
    ? (projectsByCompany[activeCompanyId] ?? [])
    : [];
  const archivedProjects = activeCompanyId
    ? (archivedProjectsByCompany[activeCompanyId] ?? [])
    : [];
  const reports = activeCompanyId
    ? (reportsByCompany[activeCompanyId] ?? [])
    : [];
  const audit = activeCompanyId
    ? (auditByCompany[activeCompanyId] ?? null)
    : null;
  const operations = activeCompanyId
    ? (operationsByCompany[activeCompanyId] ?? null)
    : null;
  const isArchivedProjectsLoading = activeCompanyId
    ? (archivedProjectsLoadingByCompany[activeCompanyId] ?? false)
    : false;

  async function withAuthorizedCall<T>(
    work: (accessToken: string) => Promise<T>,
  ) {
    if (!isSessionActive) {
      throw new Error("Sign in required.");
    }
    const accessToken = await auth.getToken();
    if (!accessToken) {
      throw new Error("Sign in required.");
    }
    return work(accessToken);
  }

  function resetWorkspace() {
    workspaceVersionRef.current += 1;
    closeProjectSubscriptions(subscriptionsRef.current);
    subscriptionsRef.current = {};
    lastRefreshedAtRef.current = {};
    activeCompanyRefreshPromisesRef.current = {};
    setCurrentUser(null);
    setCompanies([]);
    setNotificationPreferences(null);
    setActiveCompanyIdState(null);
    setProjectsByCompany({});
    setArchivedProjectsByCompany({});
    setReportsByCompany({});
    setAuditByCompany({});
    setOperationsByCompany({});
    setProjectSnapshots({});
    setProjectLoadingById({});
    setArchivedProjectsLoadingByCompany({});
    setIsActiveCompanyRefreshing(false);
    setWorkspaceError(null);
  }

  function surfaceWorkspaceError(error: unknown) {
    setWorkspaceError(readWorkspaceError(error));
  }

  async function recoverSessionState() {
    if (!auth.isLoaded) {
      return;
    }
    if (!isSessionActive) {
      resetWorkspace();
      return;
    }

    try {
      await hydrateWorkspace({ throwOnError: true });
    } catch (error) {
      if (shouldResetAuthSession(error)) {
        try {
          await auth.signOut();
        } catch {
          // Ignore sign-out cleanup failures and continue resetting local state.
        }
        resetWorkspace();
        return;
      }
      throw error;
    }
  }

  async function fetchCompanyOverview(accessToken: string, companyId: string) {
    const [nextProjects, nextReport] = await Promise.all([
      client.listProjects(accessToken, companyId),
      client.getReport(accessToken, companyId),
    ]);
    return {
      nextProjects,
      nextReports: nextReport.project_reports,
    };
  }

  async function fetchArchivedProjects(accessToken: string, companyId: string) {
    return client.listProjects(accessToken, companyId, { archived: true });
  }

  async function loadWorkspaceBootstrap(
    accessToken: string,
  ): Promise<WorkspaceBootstrap> {
    return client.bootstrapSession(accessToken);
  }

  function applyCompanyOverview(
    companyId: string,
    nextProjects: ApiProject[],
    nextReports: ApiProjectReport[],
  ) {
    const nextProjectIds = new Set(nextProjects.map((project) => project.id));
    const removedProjectIds = Object.entries(projectSnapshots)
      .filter(
        ([projectId, snapshot]) =>
          snapshot.project.company_id === companyId &&
          !nextProjectIds.has(projectId),
      )
      .map(([projectId]) => projectId);

    removedProjectIds.forEach((projectId) => {
      closeProjectSubscription(subscriptionsRef.current, projectId);
    });

    lastRefreshedAtRef.current[companyId] = Date.now();

    startTransition(() => {
      setProjectsByCompany((previous) => ({
        ...previous,
        [companyId]: nextProjects,
      }));
      setReportsByCompany((previous) => ({
        ...previous,
        [companyId]: nextReports,
      }));
      if (removedProjectIds.length > 0) {
        setProjectSnapshots((previous) =>
          Object.fromEntries(
            Object.entries(previous).filter(
              ([projectId, snapshot]) =>
                snapshot.project.company_id !== companyId ||
                nextProjectIds.has(projectId),
            ),
          ),
        );
        setProjectLoadingById((previous) =>
          Object.fromEntries(
            Object.entries(previous).filter(
              ([projectId]) => !removedProjectIds.includes(projectId),
            ),
          ),
        );
      }
    });
  }

  function removeProjectFromWorkspace(projectId: string) {
    closeProjectSubscription(subscriptionsRef.current, projectId);

    startTransition(() => {
      setProjectSnapshots((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(
            ([candidateProjectId]) => candidateProjectId !== projectId,
          ),
        ),
      );
      setProjectLoadingById((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(
            ([candidateProjectId]) => candidateProjectId !== projectId,
          ),
        ),
      );
      setProjectsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, projects]) => [
            companyId,
            projects.filter((project) => project.id !== projectId),
          ]),
        ),
      );
      setArchivedProjectsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, projects]) => [
            companyId,
            projects.filter((project) => project.id !== projectId),
          ]),
        ),
      );
      setReportsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, reports]) => [
            companyId,
            reports.filter((report) => report.project_id !== projectId),
          ]),
        ),
      );
    });
  }

  function removeActiveProjectFromWorkspace(projectId: string) {
    closeProjectSubscription(subscriptionsRef.current, projectId);

    startTransition(() => {
      setProjectSnapshots((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(
            ([candidateProjectId]) => candidateProjectId !== projectId,
          ),
        ),
      );
      setProjectLoadingById((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(
            ([candidateProjectId]) => candidateProjectId !== projectId,
          ),
        ),
      );
      setProjectsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, projects]) => [
            companyId,
            projects.filter((project) => project.id !== projectId),
          ]),
        ),
      );
      setReportsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, reports]) => [
            companyId,
            reports.filter((report) => report.project_id !== projectId),
          ]),
        ),
      );
    });
  }

  async function hydrateWorkspace({
    throwOnError = true,
  }: {
    throwOnError?: boolean;
  } = {}) {
    if (!auth.isLoaded) {
      return;
    }
    if (!isSessionActive) {
      resetWorkspace();
      setIsLoading(false);
      setHasCompletedWorkspaceHydration(true);
      return;
    }

    const workspaceVersion = workspaceVersionRef.current;
    setIsLoading(true);
    setWorkspaceError(null);

    try {
      let accessToken = await auth.getToken();
      if (!accessToken) {
        throw new Error("Sign in required.");
      }

      const bootstrap = await loadWorkspaceBootstrap(accessToken);
      const nextUser = bootstrap.user;
      const nextCompanies = bootstrap.companies;
      const nextNotificationPreferences = bootstrap.notification_preferences;

      let nextActiveCompanyId = bootstrap.active_company_id ?? null;
      let nextProjects = bootstrap.active_company_overview?.projects ?? [];
      let nextReports = bootstrap.active_company_overview?.reports ?? [];
      let hasLoadedOverview = Boolean(bootstrap.active_company_overview);

      if (!nextActiveCompanyId && nextCompanies[0]) {
        nextActiveCompanyId = nextCompanies[0].company.id;
        await auth.setActiveCompany(nextActiveCompanyId);
        accessToken = await auth.getToken();
        if (!accessToken) {
          throw new Error("Sign in required.");
        }
      }

      if (nextActiveCompanyId && !hasLoadedOverview) {
        const companyOverview = await fetchCompanyOverview(
          accessToken,
          nextActiveCompanyId,
        );
        nextProjects = companyOverview.nextProjects;
        nextReports = companyOverview.nextReports;
        hasLoadedOverview = true;
        lastRefreshedAtRef.current[nextActiveCompanyId] = Date.now();
      } else if (nextActiveCompanyId && hasLoadedOverview) {
        lastRefreshedAtRef.current[nextActiveCompanyId] = Date.now();
      }

      if (workspaceVersion !== workspaceVersionRef.current) {
        return;
      }

      startTransition(() => {
        setCurrentUser(nextUser);
        setCompanies(nextCompanies);
        setNotificationPreferences(nextNotificationPreferences);
        setActiveCompanyIdState(nextActiveCompanyId);
        setProjectsByCompany(
          nextActiveCompanyId ? { [nextActiveCompanyId]: nextProjects } : {},
        );
        setReportsByCompany(
          nextActiveCompanyId ? { [nextActiveCompanyId]: nextReports } : {},
        );
      });
    } catch (error) {
      if (!throwOnError && isSessionActive && shouldResetAuthSession(error)) {
        try {
          await auth.signOut();
        } catch {
          // Ignore sign-out cleanup failures and continue resetting local state.
        }
        resetWorkspace();
        setHasCompletedWorkspaceHydration(true);
        return;
      }
      setWorkspaceError(readWorkspaceError(error));
      if (throwOnError) {
        throw error;
      }
    } finally {
      setIsLoading(false);
      setHasCompletedWorkspaceHydration(true);
    }
  }

  useEffect(() => {
    if (seed) {
      setIsLoading(false);
      setWorkspaceError(null);
      setHasCompletedWorkspaceHydration(true);
      return;
    }
    if (!auth.isLoaded) {
      return;
    }
    if (bootstrapPromiseRef.current) {
      return;
    }

    const bootstrapPromise = (async () => {
      await hydrateWorkspace({ throwOnError: false });
    })();
    bootstrapPromiseRef.current = bootstrapPromise;
    void bootstrapPromise.finally(() => {
      if (bootstrapPromiseRef.current === bootstrapPromise) {
        bootstrapPromiseRef.current = null;
      }
    });
    // hydrateWorkspace is recreated with provider state; excluding it avoids bootstrap loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, auth.isLoaded, auth.isSignedIn, isEndingSession]);

  useEffect(() => {
    if (
      !hasCompletedWorkspaceHydration ||
      !auth.isLoaded ||
      !isSessionActive ||
      !currentUser ||
      workspaceError
    ) {
      return;
    }
    if (bootstrapPromiseRef.current) {
      return;
    }

    const companyId = auth.activeCompanyId;
    if (!companyId || companyId === activeCompanyIdState) {
      return;
    }
    if (lastRefreshedAtRef.current[companyId]) {
      return;
    }

    void loadCompany(companyId);
    // loadCompany is recreated with provider state; excluding it avoids company-load loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeCompanyIdState,
    auth.activeCompanyId,
    auth.isLoaded,
    auth.isSignedIn,
    currentUser,
    hasCompletedWorkspaceHydration,
    isEndingSession,
    workspaceError,
  ]);

  useEffect(() => {
    if (
      !auth.isLoaded ||
      !isSessionActive ||
      demoControls.isDemoSession ||
      !notificationPreferences?.push_enabled
    ) {
      return;
    }

    void refreshCurrentPushTokenRegistration().catch(() => undefined);
    // refreshCurrentPushTokenRegistration is intentionally excluded to avoid re-register loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    auth.isLoaded,
    auth.isSignedIn,
    demoControls.isDemoSession,
    isEndingSession,
    notificationPreferences?.push_enabled,
  ]);

  async function loadCompany(companyId: string) {
    if (!companyId) {
      return;
    }

    setIsLoading(true);
    setWorkspaceError(null);
    try {
      if (auth.activeCompanyId !== companyId) {
        await auth.setActiveCompany(companyId);
      }
      startTransition(() => {
        setActiveCompanyIdState(companyId);
      });
      const { nextProjects, nextReports } = await withAuthorizedCall(
        (accessToken) => fetchCompanyOverview(accessToken, companyId),
      );
      applyCompanyOverview(companyId, nextProjects, nextReports);
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshActiveCompany(options?: {
    force?: boolean;
    silent?: boolean;
  }) {
    if (!activeCompanyId) {
      return;
    }

    const companyId = activeCompanyId;
    const force = options?.force ?? false;
    const silent = options?.silent ?? false;
    const lastRefreshedAt = lastRefreshedAtRef.current[companyId] ?? 0;
    if (
      !force &&
      Date.now() - lastRefreshedAt < ACTIVE_COMPANY_REFRESH_COOLDOWN_MS
    ) {
      return;
    }

    if (activeCompanyRefreshPromisesRef.current[companyId]) {
      await activeCompanyRefreshPromisesRef.current[companyId];
      return;
    }

    const refreshPromise = (async () => {
      if (!silent) {
        setIsActiveCompanyRefreshing(true);
      }
      try {
        const { nextProjects, nextReports } = await withAuthorizedCall(
          (accessToken) => fetchCompanyOverview(accessToken, companyId),
        );
        applyCompanyOverview(companyId, nextProjects, nextReports);
      } finally {
        if (!silent) {
          setIsActiveCompanyRefreshing(false);
        }
        delete activeCompanyRefreshPromisesRef.current[companyId];
      }
    })();

    activeCompanyRefreshPromisesRef.current[companyId] = refreshPromise;
    await refreshPromise;
  }

  async function listCompanyMembersForCompany(
    companyId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) {
    if (!companyId) {
      return {
        members: [],
        total_count: 0,
        limit: input?.limit ?? 50,
        offset: input?.offset ?? 0,
      } satisfies CompanyMembersPage;
    }
    if (!canAccessAdminCompanyData(companyRoleFor(companies, companyId))) {
      throw new Error("Only admins can view workspace teammates.");
    }

    return withAuthorizedCall((accessToken) =>
      client.listCompanyMembers(accessToken, companyId, input),
    );
  }

  async function listCompanyMembersForProject(
    projectId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) {
    if (!projectId) {
      return {
        members: [],
        total_count: 0,
        limit: input?.limit ?? 50,
        offset: input?.offset ?? 0,
      } satisfies CompanyMembersPage;
    }

    return withAuthorizedCall((accessToken) =>
      client.listProjectCompanyMembers(accessToken, projectId, input),
    );
  }

  async function loadNotificationPreferencesForCurrentUser() {
    setIsNotificationPreferencesLoading(true);
    try {
      const preferences = await withAuthorizedCall((accessToken) =>
        client.getNotificationPreferences(accessToken),
      );
      startTransition(() => {
        setNotificationPreferences(preferences);
      });
    } finally {
      setIsNotificationPreferencesLoading(false);
    }
  }

  async function registerCurrentPushTokenWithPrompt() {
    if (demoControls.isDemoSession) {
      return { status: "unsupported" } satisfies PushRegistrationResult;
    }
    const result = await requestPushToken();
    if (result.status === "registered") {
      await withAuthorizedCall((accessToken) =>
        client.registerPushToken(accessToken, {
          token: result.token,
          platform: result.platform,
        }),
      );
    }
    return result;
  }

  async function refreshCurrentPushTokenRegistration() {
    if (demoControls.isDemoSession) {
      return;
    }
    const result = await refreshPushTokenIfPermitted();
    if (result.status !== "registered") {
      return;
    }
    await withAuthorizedCall((accessToken) =>
      client.registerPushToken(accessToken, {
        token: result.token,
        platform: result.platform,
      }),
    );
  }

  async function unregisterCurrentPushToken() {
    const accessTokenPromise =
      !demoControls.isDemoSession && isSessionActive
        ? auth.getToken()
        : Promise.resolve(null);
    const token = await getStoredPushToken();
    await clearStoredPushToken();
    const accessToken = await accessTokenPromise;
    if (!token || !accessToken) {
      return;
    }
    await client.unregisterPushToken(accessToken, { token });
  }

  async function loadAuditForCompany(companyId: string) {
    if (!companyId) {
      return;
    }
    if (!canAccessAdminCompanyData(companyRoleFor(companies, companyId))) {
      return;
    }

    setIsAuditLoading(true);
    try {
      const nextAudit = await withAuthorizedCall((accessToken) =>
        client.getAudit(accessToken, companyId),
      );
      startTransition(() => {
        setAuditByCompany((previous) => ({
          ...previous,
          [companyId]: nextAudit,
        }));
      });
    } finally {
      setIsAuditLoading(false);
    }
  }

  async function loadOperationsForCompany(companyId: string) {
    if (!companyId) {
      return;
    }
    if (!canAccessAdminCompanyData(companyRoleFor(companies, companyId))) {
      return;
    }

    setIsOperationsLoading(true);
    try {
      const nextOperations = await withAuthorizedCall((accessToken) =>
        client.getOperations(accessToken, companyId),
      );
      startTransition(() => {
        setOperationsByCompany((previous) => ({
          ...previous,
          [companyId]: nextOperations,
        }));
      });
    } finally {
      setIsOperationsLoading(false);
    }
  }

  async function syncProject(
    projectId: string,
    { force = false }: { force?: boolean } = {},
  ) {
    if (!projectId) {
      return;
    }
    const cachedSnapshot = projectSnapshots[projectId];
    if (!force && cachedSnapshot) {
      const accessToken = await auth.getToken();
      if (accessToken && !cachedSnapshot.project.archived_at) {
        ensureProjectSubscription(
          client,
          subscriptionsRef.current,
          projectId,
          auth.getToken,
          syncProject,
        );
      }
      return;
    }

    setProjectLoadingById((previous) => ({ ...previous, [projectId]: true }));
    try {
      const snapshot = await withAuthorizedCall((accessToken) =>
        client.getProject(accessToken, projectId),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => ({
          ...previous,
          [projectId]: snapshot,
        }));
        if (snapshot.project.archived_at) {
          setProjectsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: (
              previous[snapshot.project.company_id] ?? []
            ).filter((project) => project.id !== snapshot.project.id),
          }));
          setArchivedProjectsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: upsertProject(
              previous[snapshot.project.company_id] ?? [],
              snapshot.project,
            ),
          }));
          setReportsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: (
              previous[snapshot.project.company_id] ?? []
            ).filter((report) => report.project_id !== snapshot.project.id),
          }));
        } else {
          setProjectsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: upsertProject(
              previous[snapshot.project.company_id] ?? [],
              snapshot.project,
            ),
          }));
          setArchivedProjectsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: (
              previous[snapshot.project.company_id] ?? []
            ).filter((project) => project.id !== snapshot.project.id),
          }));
          setReportsByCompany((previous) => ({
            ...previous,
            [snapshot.project.company_id]: upsertProjectReport(
              previous[snapshot.project.company_id] ?? [],
              buildProjectReport(snapshot),
            ),
          }));
        }
      });

      const accessToken = await auth.getToken();
      if (accessToken && !snapshot.project.archived_at) {
        ensureProjectSubscription(
          client,
          subscriptionsRef.current,
          projectId,
          auth.getToken,
          syncProject,
        );
      }
    } catch (error) {
      if (
        error instanceof KompleteFlowApiError &&
        (error.status === 403 || error.status === 404)
      ) {
        removeProjectFromWorkspace(projectId);
        void refreshActiveCompany({ force: true });
        return;
      }
      throw error;
    } finally {
      setProjectLoadingById((previous) => ({
        ...previous,
        [projectId]: false,
      }));
    }
  }

  function applyCurrentUserProfile(nextUser: SessionUser) {
    startTransition(() => {
      setCurrentUser(nextUser);
      setProjectSnapshots((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([projectId, snapshot]) => [
            projectId,
            {
              ...snapshot,
              members: snapshot.members.map((member) =>
                member.user_id === nextUser.id
                  ? {
                      ...member,
                      username: nextUser.username,
                      display_name: nextUser.display_name,
                      email: nextUser.email,
                      avatar_url: nextUser.avatar_url,
                    }
                  : member,
              ),
            },
          ]),
        ),
      );
      setAuditByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, audit]) => [
            companyId,
            {
              ...audit,
              events: audit.events.map((event) =>
                event.actor_id === nextUser.id
                  ? {
                      ...event,
                      actor_username: nextUser.username,
                      actor_display_name: nextUser.display_name,
                      actor_email: nextUser.email,
                      actor_avatar_url: nextUser.avatar_url,
                    }
                  : event,
              ),
            },
          ]),
        ),
      );
      setOperationsByCompany((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([companyId, operations]) => [
            companyId,
            {
              ...operations,
              runs: operations.runs.map((run) =>
                run.actor_id === nextUser.id
                  ? {
                      ...run,
                      actor_username: nextUser.username,
                      actor_display_name: nextUser.display_name,
                      actor_email: nextUser.email,
                      actor_avatar_url: nextUser.avatar_url,
                    }
                  : run,
              ),
            },
          ]),
        ),
      );
    });
  }

  function canManageProject(projectId: string) {
    return canManageProjectSnapshot(
      projectSnapshots[projectId] ?? null,
      activeCompanyRole,
      currentUser?.id ?? null,
    );
  }

  const value: KompleteFlowContextValue = {
    isAuthenticated: auth.isLoaded && isSessionActive,
    isDemoSession: demoControls.isDemoSession,
    isBootstrapping: !auth.isLoaded,
    isLoading,
    isWorkspaceHydrating: isLoading && isSessionActive,
    workspaceError,
    currentUser,
    companies,
    activeCompanyId,
    activeCompanyRole,
    projects,
    archivedProjects,
    reports,
    isActiveCompanyRefreshing,
    isArchivedProjectsLoading,
    audit,
    operations,
    notificationPreferences,
    startDemoSession: demoControls.startDemoSession,
    async logout() {
      const pushCleanup = unregisterCurrentPushToken().catch(() => {
        // Push token cleanup is best-effort; sign-out should continue.
      });
      setIsEndingSession(true);
      resetWorkspace();
      setIsLoading(false);
      setHasCompletedWorkspaceHydration(true);
      try {
        const signOut = auth.signOut();
        await pushCleanup;
        await signOut;
      } catch (error) {
        setIsEndingSession(false);
        throw error;
      }
    },
    async recoverSession() {
      try {
        await recoverSessionState();
      } catch (error) {
        surfaceWorkspaceError(error);
      }
    },
    async updateCurrentUserProfile(input) {
      const normalizedDisplayName =
        input.display_name === null ? null : input.display_name.trim() || null;
      const nextUser = await withAuthorizedCall((accessToken) =>
        client.updateCurrentUserProfile(accessToken, {
          display_name: normalizedDisplayName,
        }),
      );
      applyCurrentUserProfile(nextUser);
      return nextUser;
    },
    async uploadCurrentUserAvatar(input) {
      const nextUser = await withAuthorizedCall((accessToken) =>
        client.uploadCurrentUserAvatar(accessToken, input),
      );
      applyCurrentUserProfile(nextUser);
      return nextUser;
    },
    async removeCurrentUserAvatar() {
      const nextUser = await withAuthorizedCall((accessToken) =>
        client.removeCurrentUserAvatar(accessToken),
      );
      applyCurrentUserProfile(nextUser);
      return nextUser;
    },
    async setActiveCompany(companyId) {
      await loadCompany(companyId);
    },
    async refreshActiveCompany(options) {
      try {
        await refreshActiveCompany(options);
      } catch (error) {
        if (!currentUser) {
          surfaceWorkspaceError(error);
        }
      }
    },
    async listCompanyMembers(companyId, input) {
      return listCompanyMembersForCompany(companyId, input);
    },
    async listProjectCompanyMembers(projectId, input) {
      return listCompanyMembersForProject(projectId, input);
    },
    async loadNotificationPreferences() {
      await loadNotificationPreferencesForCurrentUser();
    },
    async loadAudit(companyId) {
      await loadAuditForCompany(companyId);
    },
    isAuditLoading,
    async loadOperations(companyId) {
      await loadOperationsForCompany(companyId);
    },
    isOperationsLoading,
    async sendDigest(companyId) {
      if (!canAccessAdminCompanyData(companyRoleFor(companies, companyId))) {
        throw new Error("Only admins can send digests.");
      }
      const delivery = await withAuthorizedCall((accessToken) =>
        client.sendDigest(accessToken, companyId),
      );
      await Promise.all([
        loadAuditForCompany(companyId),
        loadOperationsForCompany(companyId),
      ]);
      return delivery;
    },
    async updateNotificationPreferences(input) {
      const preferences = await withAuthorizedCall((accessToken) =>
        client.updateNotificationPreferences(accessToken, input),
      );
      startTransition(() => {
        setNotificationPreferences(preferences);
      });
      return preferences;
    },
    async registerCurrentDeviceForPush() {
      return registerCurrentPushTokenWithPrompt();
    },
    async unregisterCurrentDeviceForPush() {
      await unregisterCurrentPushToken();
    },
    isNotificationPreferencesLoading,
    async createProject(input) {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      if (!canAccessAdminCompanyData(activeCompanyRole)) {
        throw new Error("Only admins can create projects.");
      }

      const project = await withAuthorizedCall((accessToken) =>
        client.createProject(accessToken, {
          companyId: activeCompanyId,
          name: input.name,
          keyPrefix: input.keyPrefix,
          description: input.description,
          ownerUserId: input.ownerUserId,
        }),
      );

      startTransition(() => {
        setProjectsByCompany((previous) => ({
          ...previous,
          [activeCompanyId]: [project, ...(previous[activeCompanyId] ?? [])],
        }));
      });

      await syncProject(project.id, { force: true });
      return project;
    },
    async loadArchivedProjects(companyId = activeCompanyId ?? "") {
      if (!companyId) {
        return;
      }
      setArchivedProjectsLoadingByCompany((previous) => ({
        ...previous,
        [companyId]: true,
      }));
      try {
        const nextProjects = await withAuthorizedCall((accessToken) =>
          fetchArchivedProjects(accessToken, companyId),
        );
        startTransition(() => {
          setArchivedProjectsByCompany((previous) => ({
            ...previous,
            [companyId]: nextProjects,
          }));
        });
      } finally {
        setArchivedProjectsLoadingByCompany((previous) => ({
          ...previous,
          [companyId]: false,
        }));
      }
    },
    async updateProject(projectId, input) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can update this project.",
        );
      }
      const nextProject = await withAuthorizedCall((accessToken) =>
        client.updateProject(accessToken, projectId, input),
      );

      startTransition(() => {
        setProjectSnapshots((previous) => {
          const snapshot = previous[projectId];
          if (!snapshot) {
            return previous;
          }
          return {
            ...previous,
            [projectId]: {
              ...snapshot,
              project: nextProject,
            },
          };
        });
        if (nextProject.archived_at) {
          setProjectsByCompany((previous) => ({
            ...previous,
            [nextProject.company_id]: (
              previous[nextProject.company_id] ?? []
            ).filter((project) => project.id !== projectId),
          }));
          setReportsByCompany((previous) => ({
            ...previous,
            [nextProject.company_id]: (
              previous[nextProject.company_id] ?? []
            ).filter((report) => report.project_id !== projectId),
          }));
          setArchivedProjectsByCompany((previous) => ({
            ...previous,
            [nextProject.company_id]: upsertProject(
              previous[nextProject.company_id] ?? [],
              nextProject,
            ),
          }));
        } else {
          setProjectsByCompany((previous) => ({
            ...previous,
            [nextProject.company_id]: upsertProject(
              previous[nextProject.company_id] ?? [],
              nextProject,
            ),
          }));
          setArchivedProjectsByCompany((previous) => ({
            ...previous,
            [nextProject.company_id]: (
              previous[nextProject.company_id] ?? []
            ).filter((project) => project.id !== nextProject.id),
          }));
        }
      });

      if (nextProject.archived_at) {
        removeActiveProjectFromWorkspace(projectId);
      } else {
        await syncProject(projectId, { force: true });
      }
      return nextProject;
    },
    async deleteProject(projectId) {
      const snapshot = projectSnapshots[projectId];
      const actorProjectRole =
        snapshot?.members.find((member) => member.user_id === currentUser?.id)
          ?.role ?? null;
      if (activeCompanyRole !== "admin" && actorProjectRole !== "owner") {
        throw new Error(
          "Only company admins or project owners can delete projects.",
        );
      }

      await withAuthorizedCall((accessToken) =>
        client.deleteProject(accessToken, projectId),
      );
      removeProjectFromWorkspace(projectId);
    },
    async inviteCompanyMember(input) {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      if (!canAccessAdminCompanyData(activeCompanyRole)) {
        throw new Error("Only admins can invite workspace members.");
      }

      await withAuthorizedCall((accessToken) =>
        client.createCompanyInvitation(accessToken, activeCompanyId, input),
      );
    },
    async inviteCompanyMembersBulk(input) {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      if (!canAccessAdminCompanyData(activeCompanyRole)) {
        throw new Error("Only admins can invite workspace members.");
      }

      return withAuthorizedCall((accessToken) =>
        client.createCompanyInvitationsBulk(
          accessToken,
          activeCompanyId,
          input,
        ),
      );
    },
    async updateCompanyMemberRole(userId, role) {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      if (!canAccessAdminCompanyData(activeCompanyRole)) {
        throw new Error("Only admins can update workspace roles.");
      }

      await withAuthorizedCall((accessToken) =>
        client.updateCompanyMemberRole(
          accessToken,
          activeCompanyId,
          userId,
          role,
        ),
      );
      const loadedProjectIDs = Object.values(projectSnapshots)
        .filter((snapshot) => snapshot.project.company_id === activeCompanyId)
        .map((snapshot) => snapshot.project.id);
      if (loadedProjectIDs.length > 0) {
        await Promise.all(
          loadedProjectIDs.map((projectId) =>
            syncProject(projectId, { force: true }),
          ),
        );
      }
    },
    async createProjectShare(projectId, input) {
      const grant = await withAuthorizedCall((accessToken) =>
        client.createProjectShare(accessToken, projectId, input),
      );
      return buildProjectShareURL(grant.token);
    },
    async listProjectShares() {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      return withAuthorizedCall((accessToken) =>
        client.listMyProjectShares(accessToken, activeCompanyId),
      );
    },
    async deleteProjectShare(shareId) {
      if (!activeCompanyId) {
        throw new Error("No active company selected.");
      }
      await withAuthorizedCall((accessToken) =>
        client.deleteProjectShare(accessToken, activeCompanyId, shareId),
      );
      if (canAccessAdminCompanyData(activeCompanyRole)) {
        await Promise.all([
          loadAuditForCompany(activeCompanyId),
          loadOperationsForCompany(activeCompanyId),
        ]);
      }
    },
    getProject(projectId) {
      return projectSnapshots[projectId] ?? null;
    },
    async loadProject(projectId) {
      await syncProject(projectId);
    },
    async refreshProject(projectId) {
      await syncProject(projectId, { force: true });
    },
    isProjectLoading(projectId) {
      return projectLoadingById[projectId] ?? false;
    },
    canManageProject,
    async addProjectMember(projectId, userId, role) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can manage project members.",
        );
      }
      await withAuthorizedCall((accessToken) =>
        client.addProjectMember(accessToken, projectId, userId, role),
      );
      await syncProject(projectId, { force: true });
    },
    async updateProjectMemberRole(projectId, userId, role) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can manage project members.",
        );
      }
      await withAuthorizedCall((accessToken) =>
        client.updateProjectMemberRole(accessToken, projectId, userId, role),
      );
      await syncProject(projectId, { force: true });
    },
    async inviteProjectMember(projectId, email, role) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can invite project members.",
        );
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new Error("Email is required.");
      }
      await withAuthorizedCall((accessToken) =>
        client.createProjectInvitation(accessToken, projectId, {
          email: normalizedEmail,
          role,
        }),
      );
      await syncProject(projectId, { force: true });
    },
    async removeProjectMember(projectId, userId) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can manage project members.",
        );
      }
      await withAuthorizedCall((accessToken) =>
        client.removeProjectMember(accessToken, projectId, userId),
      );
      setProjectSnapshots((previous) => {
        const project = previous[projectId];
        if (!project) {
          return previous;
        }

        return {
          ...previous,
          [projectId]: {
            ...project,
            members: project.members.filter(
              (member) => member.user_id !== userId,
            ),
          },
        };
      });
      await syncProject(projectId, { force: true });
    },
    async saveProjectStages(projectId, stages) {
      if (!canManageProject(projectId)) {
        throw new Error(
          "Only project admins or company admins can edit stage flow.",
        );
      }
      const nextStages = await withAuthorizedCall((accessToken) =>
        client.updateStages(accessToken, projectId, stages),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              stages: nextStages,
            },
          };
        });
      });
      await syncProject(projectId, { force: true });
    },
    async createQuickItem(projectId, title) {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        return;
      }

      const item = await withAuthorizedCall((accessToken) =>
        client.createItem(accessToken, projectId, trimmedTitle),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              items: [
                item,
                ...project.items.filter((existing) => existing.id !== item.id),
              ],
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
    },
    async updateItem(projectId, itemId, input) {
      const item = await withAuthorizedCall((accessToken) =>
        client.updateItem(accessToken, projectId, itemId, input),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              items: project.items.map((existing) =>
                existing.id === itemId ? item : existing,
              ),
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
    },
    async duplicateItem(projectId, itemId) {
      const item = await withAuthorizedCall((accessToken) =>
        client.duplicateItem(accessToken, projectId, itemId),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              items: [
                item,
                ...project.items.filter((existing) => existing.id !== item.id),
              ],
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
      return item;
    },
    async deleteItem(projectId, itemId) {
      await withAuthorizedCall((accessToken) =>
        client.deleteItem(accessToken, projectId, itemId),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              items: project.items.filter((item) => item.id !== itemId),
              attachments: project.attachments.filter(
                (attachment) => attachment.work_item_id !== itemId,
              ),
              comments: project.comments.filter(
                (comment) => comment.work_item_id !== itemId,
              ),
              activity_events: project.activity_events.filter(
                (event) => event.work_item_id !== itemId,
              ),
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
    },
    async uploadAttachment(projectId, itemId, input) {
      const attachment = await withAuthorizedCall((accessToken) =>
        client.uploadAttachment(accessToken, projectId, itemId, input),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              attachments: [
                attachment,
                ...project.attachments.filter(
                  (existing) => existing.id !== attachment.id,
                ),
              ],
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
      return attachment;
    },
    async deleteAttachment(projectId, itemId, attachmentId) {
      await withAuthorizedCall((accessToken) =>
        client.deleteAttachment(accessToken, projectId, itemId, attachmentId),
      );
      setProjectSnapshots((previous) => {
        const project = previous[projectId];
        if (!project) {
          return previous;
        }

        return {
          ...previous,
          [projectId]: {
            ...project,
            attachments: project.attachments.filter(
              (attachment) => attachment.id !== attachmentId,
            ),
          },
        };
      });
      void syncProject(projectId, { force: true });
    },
    async moveItem(projectId, itemId, stageId, beforeItemId) {
      const projectSnapshot = projectSnapshots[projectId];
      const previousItem =
        projectSnapshot?.items.find((item) => item.id === itemId) ?? null;
      const stagesByOrder = projectSnapshot
        ? [...projectSnapshot.stages].sort(
            (left, right) => left.order - right.order,
          )
        : [];
      const optimisticItem =
        previousItem && previousItem.stage_id !== stageId
          ? {
              ...previousItem,
              stage_id: stageId,
              progress: calculateStageProgress(stagesByOrder, stageId),
              sort_order:
                calculateOptimisticSortOrder(
                  projectSnapshot.items,
                  itemId,
                  stageId,
                  beforeItemId,
                ) ?? previousItem.sort_order,
            }
          : null;

      if (optimisticItem) {
        startTransition(() => {
          setProjectSnapshots((previous) =>
            replaceProjectItem(previous, projectId, itemId, optimisticItem),
          );
        });
      }

      try {
        const item = await withAuthorizedCall((accessToken) =>
          client.moveItem(accessToken, projectId, itemId, stageId, beforeItemId),
        );
        startTransition(() => {
          setProjectSnapshots((previous) =>
            replaceProjectItem(previous, projectId, itemId, item),
          );
        });
      } catch (error) {
        if (previousItem) {
          startTransition(() => {
            setProjectSnapshots((previous) =>
              replaceProjectItem(previous, projectId, itemId, previousItem),
            );
          });
        }
        throw error;
      } finally {
        void syncProject(projectId, { force: true });
      }
    },
    async addComment(projectId, itemId, body) {
      const trimmedBody = body.trim();
      if (!trimmedBody) {
        return;
      }

      const comment = await withAuthorizedCall((accessToken) =>
        client.addComment(accessToken, projectId, itemId, trimmedBody),
      );
      startTransition(() => {
        setProjectSnapshots((previous) => {
          const project = previous[projectId];
          if (!project) {
            return previous;
          }

          return {
            ...previous,
            [projectId]: {
              ...project,
              comments: [
                comment,
                ...project.comments.filter(
                  (existing) => existing.id !== comment.id,
                ),
              ],
            },
          };
        });
      });
      void syncProject(projectId, { force: true });
    },
  };

  return (
    <KompleteFlowContext.Provider value={value}>
      {children}
    </KompleteFlowContext.Provider>
  );
}

export function useKompleteFlow() {
  const context = useContext(KompleteFlowContext);
  if (!context) {
    throw new Error("useKompleteFlow must be used within KompleteFlowProvider.");
  }
  return context;
}

function ensureProjectSubscription(
  client: KompleteFlowApiClient,
  subscriptions: Record<string, () => void>,
  projectId: string,
  getAccessToken: () => Promise<string | null>,
  syncProject: (
    projectId: string,
    options?: { force?: boolean },
  ) => Promise<void>,
) {
  if (subscriptions[projectId]) {
    return;
  }

  subscriptions[projectId] = client.subscribeProject(
    projectId,
    getAccessToken,
    () => {
      void syncProject(projectId, { force: true });
    },
  );
}

function closeProjectSubscription(
  subscriptions: Record<string, () => void>,
  projectId: string,
) {
  subscriptions[projectId]?.();
  delete subscriptions[projectId];
}

function closeProjectSubscriptions(subscriptions: Record<string, () => void>) {
  Object.values(subscriptions).forEach((unsubscribe) => unsubscribe());
}

function upsertProjectReport(
  reports: ApiProjectReport[],
  nextReport: ApiProjectReport,
) {
  const remainingReports = reports.filter(
    (report) => report.project_id !== nextReport.project_id,
  );
  return [...remainingReports, nextReport];
}

function upsertProject(projects: ApiProject[], nextProject: ApiProject) {
  const remainingProjects = projects.filter(
    (project) => project.id !== nextProject.id,
  );
  return [nextProject, ...remainingProjects];
}

function replaceProjectItem(
  snapshots: Record<string, ProjectSnapshotModel>,
  projectId: string,
  itemId: string,
  nextItem: ApiWorkItem,
) {
  const project = snapshots[projectId];
  if (!project) {
    return snapshots;
  }

  return {
    ...snapshots,
    [projectId]: {
      ...project,
      items: project.items.map((existing) =>
        existing.id === itemId ? nextItem : existing,
      ),
    },
  };
}

function calculateStageProgress(stages: ApiStage[], stageId: string) {
  const stageIndex = stages.findIndex((candidate) => candidate.id === stageId);
  if (stageIndex < 0) {
    return 0;
  }

  switch (stages[stageIndex]?.category) {
    case "backlog":
    case "todo":
      return 0;
    case "done":
      return 100;
    default:
      return Math.round((stageIndex / Math.max(stages.length - 1, 1)) * 100);
  }
}

function calculateOptimisticSortOrder(
  items: ApiWorkItem[],
  movingItemId: string,
  stageId: string,
  beforeItemId?: string | null,
) {
  const stageItems = items
    .filter((item) => item.stage_id === stageId && item.id !== movingItemId)
    .sort(compareWorkItemOrder);
  const beforeIndex = beforeItemId
    ? stageItems.findIndex((item) => item.id === beforeItemId)
    : -1;
  if (beforeItemId && beforeIndex < 0) {
    return null;
  }
  if (beforeIndex < 0) {
    return (stageItems.at(-1)?.sort_order ?? 0) + 1024;
  }
  const previousOrder = stageItems[beforeIndex - 1]?.sort_order ?? 0;
  const nextOrder = stageItems[beforeIndex]?.sort_order ?? previousOrder + 1024;
  return Math.floor((previousOrder + nextOrder) / 2);
}

function compareWorkItemOrder(left: ApiWorkItem, right: ApiWorkItem) {
  const leftSortOrder = left.sort_order ?? 0;
  const rightSortOrder = right.sort_order ?? 0;
  if (leftSortOrder !== rightSortOrder) {
    return leftSortOrder - rightSortOrder;
  }
  return left.key.localeCompare(right.key);
}

function canManageProjectSnapshot(
  project: ProjectSnapshotModel | null,
  activeCompanyRole: CompanyRole | null,
  userId: string | null,
) {
  if (activeCompanyRole === "admin") {
    return true;
  }
  if (!project || !userId) {
    return false;
  }
  return project.members.some(
    (member) =>
      member.user_id === userId &&
      (member.role === "owner" || member.role === "manager"),
  );
}
