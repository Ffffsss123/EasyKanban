import type {
  ApiAttachment,
  ApiAuditEventView,
  ApiComment,
  ApiCompanyAudit,
  ApiCompanyOperations,
  ApiCompany,
  ApiCompanyReport,
  ApiProjectShareListItem,
  DigestDelivery,
  ApiOperationRun,
  ApiShareGrant,
  NotificationPreferences,
  ApiProject,
  ApiProjectReport,
  ApiStage,
  ApiStageCount,
  ApiWorkItem,
  CompanyBulkInvitationSummary,
  CompanyMemberView,
  CompanyMembersPage,
  CompanyRole,
  CompanyWithRole,
  ProjectRole,
  ProjectSnapshotModel,
  NotificationPreferencesInput,
  ProjectSocketEvent,
  SessionUser,
  SessionBootstrap,
  ShareExpiryOption,
  UploadAttachmentInput,
  UploadCurrentUserAvatarInput,
  UpdateProjectInput,
  UpdateWorkItemInput,
} from "@/api/contracts";
import { getMobileRuntimeConfig } from "@/config/runtime";

export class KompleteFlowApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "KompleteFlowApiError";
    this.status = status;
  }
}

export type ProjectEventListener = (event: ProjectSocketEvent) => void;

export type KompleteFlowApiClient = {
  bootstrapSession: (accessToken: string) => Promise<SessionBootstrap>;
  updateCurrentUserProfile: (
    accessToken: string,
    input: { display_name: string | null },
  ) => Promise<SessionUser>;
  uploadCurrentUserAvatar: (
    accessToken: string,
    input: UploadCurrentUserAvatarInput,
  ) => Promise<SessionUser>;
  removeCurrentUserAvatar: (accessToken: string) => Promise<SessionUser>;
  listCompanies: (accessToken: string) => Promise<CompanyWithRole[]>;
  listCompanyMembers: (
    accessToken: string,
    companyId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) => Promise<CompanyMembersPage>;
  listProjectCompanyMembers: (
    accessToken: string,
    projectId: string,
    input?: {
      limit?: number;
      offset?: number;
      query?: string;
    },
  ) => Promise<CompanyMembersPage>;
  getNotificationPreferences: (
    accessToken: string,
  ) => Promise<NotificationPreferences>;
  sendDigest: (
    accessToken: string,
    companyId: string,
  ) => Promise<DigestDelivery>;
  updateNotificationPreferences: (
    accessToken: string,
    input: NotificationPreferencesInput,
  ) => Promise<NotificationPreferences>;
  registerPushToken: (
    accessToken: string,
    input: { token: string; platform: "ios" | "android" },
  ) => Promise<void>;
  unregisterPushToken: (
    accessToken: string,
    input: { token: string },
  ) => Promise<void>;
  createCompanyInvitation: (
    accessToken: string,
    companyId: string,
    input: {
      email: string;
      role: CompanyRole;
      projectIds?: string[];
    },
  ) => Promise<void>;
  createCompanyInvitationsBulk: (
    accessToken: string,
    companyId: string,
    input: {
      emails: string[];
      role: CompanyRole;
      projectIds?: string[];
    },
  ) => Promise<CompanyBulkInvitationSummary>;
  updateCompanyMemberRole: (
    accessToken: string,
    companyId: string,
    userId: string,
    role: CompanyRole,
  ) => Promise<void>;
  listProjects: (
    accessToken: string,
    companyId: string,
    options?: { archived?: boolean },
  ) => Promise<ApiProject[]>;
  updateProject: (
    accessToken: string,
    projectId: string,
    input: UpdateProjectInput,
  ) => Promise<ApiProject>;
  deleteProject: (accessToken: string, projectId: string) => Promise<void>;
  createProject: (
    accessToken: string,
    input: {
      companyId: string;
      name: string;
      keyPrefix: string;
      description: string;
      ownerUserId?: string;
    },
  ) => Promise<ApiProject>;
  createProjectShare: (
    accessToken: string,
    projectId: string,
    input: {
      includeDescription: boolean;
      expiry: ShareExpiryOption;
    },
  ) => Promise<ApiShareGrant>;
  listMyProjectShares: (
    accessToken: string,
    companyId: string,
  ) => Promise<ApiProjectShareListItem[]>;
  deleteProjectShare: (
    accessToken: string,
    companyId: string,
    shareId: string,
  ) => Promise<void>;
  getProject: (
    accessToken: string,
    projectId: string,
  ) => Promise<ProjectSnapshotModel>;
  addProjectMember: (
    accessToken: string,
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => Promise<void>;
  updateProjectMemberRole: (
    accessToken: string,
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => Promise<void>;
  createProjectInvitation: (
    accessToken: string,
    projectId: string,
    input: {
      email: string;
      role: ProjectRole;
    },
  ) => Promise<void>;
  removeProjectMember: (
    accessToken: string,
    projectId: string,
    userId: string,
  ) => Promise<void>;
  updateStages: (
    accessToken: string,
    projectId: string,
    stages: {
      id?: string;
      name: string;
      order: number;
      category: string;
      wip_limit?: number | null;
    }[],
  ) => Promise<ApiStage[]>;
  createItem: (
    accessToken: string,
    projectId: string,
    title: string,
  ) => Promise<ApiWorkItem>;
  updateItem: (
    accessToken: string,
    projectId: string,
    itemId: string,
    input: UpdateWorkItemInput,
  ) => Promise<ApiWorkItem>;
  duplicateItem: (
    accessToken: string,
    projectId: string,
    itemId: string,
  ) => Promise<ApiWorkItem>;
  deleteItem: (
    accessToken: string,
    projectId: string,
    itemId: string,
  ) => Promise<void>;
  uploadAttachment: (
    accessToken: string,
    projectId: string,
    itemId: string,
    input: UploadAttachmentInput,
  ) => Promise<ApiAttachment>;
  deleteAttachment: (
    accessToken: string,
    projectId: string,
    itemId: string,
    attachmentId: string,
  ) => Promise<void>;
  moveItem: (
    accessToken: string,
    projectId: string,
    itemId: string,
    stageId: string,
    beforeItemId?: string | null,
  ) => Promise<ApiWorkItem>;
  addComment: (
    accessToken: string,
    projectId: string,
    itemId: string,
    body: string,
  ) => Promise<ApiComment>;
  getReport: (
    accessToken: string,
    companyId: string,
  ) => Promise<ApiCompanyReport>;
  getAudit: (
    accessToken: string,
    companyId: string,
  ) => Promise<ApiCompanyAudit>;
  getOperations: (
    accessToken: string,
    companyId: string,
  ) => Promise<ApiCompanyOperations>;
  subscribeProject: (
    projectId: string,
    getAccessToken: () => Promise<string | null>,
    listener: ProjectEventListener,
  ) => () => void;
};

const projectSocketReconnectDelaysMs = [500, 1000, 2000, 5000] as const;

export function createHttpKompleteFlowApiClient({
  apiBaseUrl,
  wsBaseUrl,
}: {
  apiBaseUrl?: string;
  wsBaseUrl?: string;
} = {}): KompleteFlowApiClient {
  const runtimeConfig = getMobileRuntimeConfig();
  const normalizedApiBaseUrl = (apiBaseUrl ?? runtimeConfig.apiBaseUrl).replace(
    /\/$/,
    "",
  );
  const normalizedWsBaseUrl = (wsBaseUrl ?? runtimeConfig.wsBaseUrl).replace(
    /\/$/,
    "",
  );

  async function request<T>({
    path,
    method = "GET",
    accessToken,
    body,
  }: {
    path: string;
    method?: string;
    accessToken?: string;
    body?: unknown;
  }): Promise<T> {
    const response = await fetch(`${normalizedApiBaseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const rawText = await response.text();
    const payload = rawText ? tryParseJSON(rawText) : null;
    if (!response.ok) {
      const message =
        readString((payload as { error?: string } | null)?.error) ??
        readString((payload as { message?: string } | null)?.message) ??
        `Request failed with status ${response.status}`;
      throw new KompleteFlowApiError(message, response.status);
    }
    return payload as T;
  }

  return {
    async bootstrapSession(accessToken) {
      const payload = await request<unknown>({
        path: "/auth/bootstrap",
        accessToken,
      });
      return normalizeSessionBootstrap(payload);
    },
    async updateCurrentUserProfile(accessToken, input) {
      const payload = await request<unknown>({
        path: "/auth/me",
        method: "PATCH",
        accessToken,
        body: input,
      });
      return normalizeUser(payload);
    },
    async uploadCurrentUserAvatar(accessToken, input) {
      const payload = await uploadBinary({
        url: `${normalizedApiBaseUrl}/auth/me/avatar`,
        method: "PUT",
        accessToken,
        input,
      });
      return normalizeUser(payload);
    },
    async removeCurrentUserAvatar(accessToken) {
      const payload = await request<unknown>({
        path: "/auth/me/avatar",
        method: "DELETE",
        accessToken,
      });
      return normalizeUser(payload);
    },
    async listCompanies(accessToken) {
      const payload = await request<{ companies?: unknown[] }>({
        path: "/companies",
        accessToken,
      });
      return (payload.companies ?? []).map(normalizeCompanyWithRole);
    },
    async listCompanyMembers(accessToken, companyId, input) {
      const query = new URLSearchParams();
      if (typeof input?.limit === "number") {
        query.set("limit", String(input.limit));
      }
      if (typeof input?.offset === "number") {
        query.set("offset", String(input.offset));
      }
      if (input?.query?.trim()) {
        query.set("query", input.query.trim());
      }
      const payload = await request<unknown>({
        path: `/companies/${encodeURIComponent(companyId)}/members${query.size > 0 ? `?${query.toString()}` : ""}`,
        accessToken,
      });
      return normalizeCompanyMembersPage(payload);
    },
    async listProjectCompanyMembers(accessToken, projectId, input) {
      const query = new URLSearchParams();
      if (typeof input?.limit === "number") {
        query.set("limit", String(input.limit));
      }
      if (typeof input?.offset === "number") {
        query.set("offset", String(input.offset));
      }
      if (input?.query?.trim()) {
        query.set("query", input.query.trim());
      }
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/company-members${query.size > 0 ? `?${query.toString()}` : ""}`,
        accessToken,
      });
      return normalizeCompanyMembersPage(payload);
    },
    async getNotificationPreferences(accessToken) {
      const payload = await request<unknown>({
        path: "/notifications/preferences",
        accessToken,
      });
      return normalizeNotificationPreferences(payload);
    },
    async sendDigest(accessToken, companyId) {
      const payload = await request<unknown>({
        path: "/notifications/digest",
        method: "POST",
        accessToken,
        body: { company_id: companyId },
      });
      return normalizeDigestDelivery(payload);
    },
    async updateNotificationPreferences(accessToken, input) {
      const payload = await request<unknown>({
        path: "/notifications/preferences",
        method: "PATCH",
        accessToken,
        body: input,
      });
      return normalizeNotificationPreferences(payload);
    },
    async registerPushToken(accessToken, input) {
      await request<unknown>({
        path: "/notifications/push-tokens",
        method: "POST",
        accessToken,
        body: input,
      });
    },
    async unregisterPushToken(accessToken, input) {
      await request<unknown>({
        path: "/notifications/push-tokens",
        method: "DELETE",
        accessToken,
        body: input,
      });
    },
    async createCompanyInvitation(accessToken, companyId, input) {
      await request<unknown>({
        path: `/companies/${encodeURIComponent(companyId)}/invitations`,
        method: "POST",
        accessToken,
        body: {
          email: input.email,
          role: input.role,
          project_ids: input.projectIds ?? [],
        },
      });
    },
    async createCompanyInvitationsBulk(accessToken, companyId, input) {
      const payload = await request<unknown>({
        path: `/companies/${encodeURIComponent(companyId)}/invitations/bulk`,
        method: "POST",
        accessToken,
        body: {
          emails: input.emails,
          role: input.role,
          project_ids: input.projectIds ?? [],
        },
      });
      return normalizeCompanyBulkInvitationSummary(payload);
    },
    async updateCompanyMemberRole(accessToken, companyId, userId, role) {
      await request({
        path: `/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(userId)}`,
        method: "PATCH",
        accessToken,
        body: { role },
      });
    },
    async listProjects(accessToken, companyId, options) {
      const archivedQuery = options?.archived ? "&archived=true" : "";
      const payload = await request<{ projects?: unknown[] }>({
        path: `/projects?companyId=${encodeURIComponent(companyId)}${archivedQuery}`,
        accessToken,
      });
      return (payload.projects ?? []).map(normalizeProject);
    },
    async createProject(accessToken, input) {
      const payload = await request<unknown>({
        path: "/projects",
        method: "POST",
        accessToken,
        body: {
          company_id: input.companyId,
          name: input.name,
          key_prefix: input.keyPrefix,
          description: input.description,
          owner_user_id: input.ownerUserId,
        },
      });
      return normalizeProject(payload);
    },
    async updateProject(accessToken, projectId, input) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}`,
        method: "PATCH",
        accessToken,
        body: input,
      });
      return normalizeProject(payload);
    },
    async deleteProject(accessToken, projectId) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}`,
        method: "DELETE",
        accessToken,
      });
    },
    async createProjectShare(accessToken, projectId, input) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/shares/project`,
        method: "POST",
        accessToken,
        body: {
          include_description: input.includeDescription,
          expiry: input.expiry,
        },
      });
      return normalizeShareGrant(payload);
    },
    async listMyProjectShares(accessToken, companyId) {
      const payload = await request<{ shares?: unknown[] }>({
        path: `/companies/${encodeURIComponent(companyId)}/shares/mine`,
        accessToken,
      });
      return (payload.shares ?? []).map(normalizeProjectShareListItem);
    },
    async deleteProjectShare(accessToken, companyId, shareId) {
      await request({
        path: `/companies/${encodeURIComponent(companyId)}/shares/${encodeURIComponent(shareId)}`,
        method: "DELETE",
        accessToken,
      });
    },
    async getProject(accessToken, projectId) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}`,
        accessToken,
      });
      return normalizeProjectSnapshot(payload);
    },
    async addProjectMember(accessToken, projectId, userId, role) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/members`,
        method: "POST",
        accessToken,
        body: { user_id: userId, role },
      });
    },
    async updateProjectMemberRole(accessToken, projectId, userId, role) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
        method: "PATCH",
        accessToken,
        body: { role },
      });
    },
    async createProjectInvitation(accessToken, projectId, input) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/invitations`,
        method: "POST",
        accessToken,
        body: {
          email: input.email,
          role: input.role,
        },
      });
    },
    async removeProjectMember(accessToken, projectId, userId) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
        method: "DELETE",
        accessToken,
      });
    },
    async updateStages(accessToken, projectId, stages) {
      const payload = await request<{ stages?: unknown[] }>({
        path: `/projects/${encodeURIComponent(projectId)}/stages`,
        method: "PATCH",
        accessToken,
        body: { stages },
      });
      return (payload.stages ?? []).map(normalizeStage);
    },
    async createItem(accessToken, projectId, title) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/items`,
        method: "POST",
        accessToken,
        body: {
          title,
          priority: "medium",
          labels: [],
        },
      });
      return normalizeWorkItem(payload);
    },
    async updateItem(accessToken, projectId, itemId, input) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}`,
        method: "PATCH",
        accessToken,
        body: input,
      });
      return normalizeWorkItem(payload);
    },
    async duplicateItem(accessToken, projectId, itemId) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}/duplicate`,
        method: "POST",
        accessToken,
      });
      return normalizeWorkItem(payload);
    },
    async deleteItem(accessToken, projectId, itemId) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}`,
        method: "DELETE",
        accessToken,
      });
    },
    async uploadAttachment(accessToken, projectId, itemId, input) {
      const payload = await uploadBinary({
        url: `${normalizedApiBaseUrl}/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}/attachments`,
        method: "POST",
        accessToken,
        input,
      });
      return normalizeAttachment(payload);
    },
    async deleteAttachment(accessToken, projectId, itemId, attachmentId) {
      await request({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}/attachments/${encodeURIComponent(attachmentId)}`,
        method: "DELETE",
        accessToken,
      });
    },
    async moveItem(accessToken, projectId, itemId, stageId, beforeItemId) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}/move`,
        method: "POST",
        accessToken,
        body: { stage_id: stageId, before_item_id: beforeItemId ?? null },
      });
      return normalizeWorkItem(payload);
    },
    async addComment(accessToken, projectId, itemId, body) {
      const payload = await request<unknown>({
        path: `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}/comments`,
        method: "POST",
        accessToken,
        body: { body },
      });
      return normalizeComment(payload);
    },
    async getReport(accessToken, companyId) {
      const payload = await request<unknown>({
        path: `/reports?companyId=${encodeURIComponent(companyId)}`,
        accessToken,
      });
      return normalizeCompanyReport(payload);
    },
    async getAudit(accessToken, companyId) {
      const payload = await request<unknown>({
        path: `/audit?companyId=${encodeURIComponent(companyId)}`,
        accessToken,
      });
      return normalizeCompanyAudit(payload);
    },
    async getOperations(accessToken, companyId) {
      const payload = await request<unknown>({
        path: `/operations?companyId=${encodeURIComponent(companyId)}`,
        accessToken,
      });
      return normalizeCompanyOperations(payload);
    },
    subscribeProject(projectId, getAccessToken, listener) {
      let active = true;
      let socket: WebSocket | null = null;
      let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
      let reconnectAttempt = 0;
      let connectInFlight = false;

      const clearReconnectTimeout = () => {
        if (reconnectTimeout !== null) {
          clearTimeout(reconnectTimeout);
          reconnectTimeout = null;
        }
      };

      const disconnectSocket = () => {
        if (!socket) {
          return;
        }

        const currentSocket = socket;
        socket = null;
        currentSocket.onopen = null;
        currentSocket.onmessage = null;
        currentSocket.onerror = null;
        currentSocket.onclose = null;

        if (
          currentSocket.readyState === WebSocket.CONNECTING ||
          currentSocket.readyState === WebSocket.OPEN
        ) {
          currentSocket.close();
        }
      };

      const scheduleReconnect = () => {
        if (!active || reconnectTimeout !== null) {
          return;
        }

        const delay =
          projectSocketReconnectDelaysMs[
            Math.min(
              reconnectAttempt,
              projectSocketReconnectDelaysMs.length - 1,
            )
          ];
        reconnectAttempt += 1;
        reconnectTimeout = setTimeout(() => {
          reconnectTimeout = null;
          void connect();
        }, delay);
      };

      const connect = async () => {
        if (!active || connectInFlight) {
          return;
        }
        connectInFlight = true;

        let accessToken: string | null = null;
        try {
          accessToken = await getAccessToken();
        } catch {
          accessToken = null;
        }
        connectInFlight = false;
        if (!active) {
          return;
        }
        if (!accessToken) {
          scheduleReconnect();
          return;
        }

        const socketURL = `${normalizedWsBaseUrl}/ws/projects/${encodeURIComponent(projectId)}?access_token=${encodeURIComponent(accessToken)}`;

        let nextSocket: WebSocket;
        try {
          nextSocket = new WebSocket(socketURL);
        } catch {
          scheduleReconnect();
          return;
        }

        socket = nextSocket;

        nextSocket.onopen = () => {
          if (!active || socket !== nextSocket) {
            return;
          }
          reconnectAttempt = 0;
        };

        nextSocket.onmessage = (message) => {
          if (!active || socket !== nextSocket) {
            return;
          }
          try {
            listener(
              normalizeProjectSocketEvent(JSON.parse(String(message.data))),
            );
          } catch {
            listener({ type: "socket.message.invalid" });
          }
        };

        nextSocket.onerror = () => {
          if (!active || socket !== nextSocket) {
            return;
          }
          nextSocket.close();
        };

        nextSocket.onclose = () => {
          if (socket === nextSocket) {
            socket = null;
          }
          if (!active) {
            return;
          }
          scheduleReconnect();
        };
      };

      void connect();

      return () => {
        active = false;
        clearReconnectTimeout();
        disconnectSocket();
      };
    },
  };
}

export function buildProjectShareURL(
  token: string,
  shareBaseUrl = getMobileRuntimeConfig().shareBaseUrl,
) {
  return `${normalizeShareBaseUrl(shareBaseUrl)}/shares/project/${encodeURIComponent(token)}`;
}

function normalizeShareBaseUrl(shareBaseUrl: string) {
  const normalizedShareBaseUrl = shareBaseUrl.trim().replace(/\/$/, "");
  try {
    const shareURL = new URL(normalizedShareBaseUrl);
    if (shareURL.protocol !== "http:" && shareURL.protocol !== "https:") {
      throw new Error("invalid share protocol");
    }
    return shareURL.toString().replace(/\/$/, "");
  } catch {
    throw new Error(
      "EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL must be a valid absolute URL.",
    );
  }
}

function tryParseJSON(rawText: string): unknown {
  try {
    return JSON.parse(rawText);
  } catch {
    return { message: rawText };
  }
}

function readString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readNumber(value: unknown, fallback = 0) {
  return typeof value === "number" ? value : fallback;
}

function readOptionalNumber(value: unknown) {
  return typeof value === "number" ? value : undefined;
}

function readNullableNumber(value: unknown) {
  return typeof value === "number" ? value : null;
}

function readBoolean(value: unknown, fallback = false) {
  return typeof value === "boolean" ? value : fallback;
}

function readStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === "string");
}

function readArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

async function uploadBinary({
  url,
  method,
  accessToken,
  input,
}: {
  url: string;
  method: "POST" | "PUT";
  accessToken: string;
  input: {
    file_name: string;
    content_type: string;
    size_bytes: number;
    file_uri: string;
    source?: "direct" | "description";
  };
}) {
  const [{ fetch: expoFetch }, { File }] = await Promise.all([
    import("expo/fetch"),
    import("expo-file-system"),
  ]);
  const file = new File(input.file_uri);
  const response = await expoFetch(url, {
    method,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": input.content_type || "application/octet-stream",
      "X-KompleteFlow-File-Name": input.file_name,
      "X-KompleteFlow-File-Size": String(input.size_bytes),
      ...(input.source
        ? { "X-KompleteFlow-Attachment-Source": input.source }
        : {}),
    },
    body: file,
  });

  const rawText = await response.text();
  const payload = rawText ? tryParseJSON(rawText) : null;
  if (!response.ok) {
    const message =
      readString((payload as { error?: string } | null)?.error) ??
      readString((payload as { message?: string } | null)?.message) ??
      `Request failed with status ${response.status}`;
    throw new KompleteFlowApiError(message, response.status);
  }
  return payload;
}

function normalizeUser(raw: unknown): SessionUser {
  const user = toRecord(raw);
  return {
    id: readString(user.id),
    username: readString(user.username),
    display_name: readOptionalString(user.display_name),
    email: readString(user.email),
    avatar_url: readOptionalString(user.avatar_url),
  };
}

function normalizeCompany(raw: unknown): ApiCompany {
  const company = toRecord(raw);
  return {
    id: readString(company.id),
    name: readString(company.name),
    slug: readString(company.slug),
  };
}

function normalizeCompanyWithRole(raw: unknown): CompanyWithRole {
  const companyWithRole = toRecord(raw);
  return {
    company: normalizeCompany(companyWithRole.company),
    role: normalizeCompanyRole(companyWithRole.role),
  };
}

function normalizeCompanyMember(raw: unknown): CompanyMemberView {
  const member = toRecord(raw);
  return {
    company_id: readString(member.company_id),
    user_id: readString(member.user_id),
    role: normalizeCompanyRole(member.role),
    username: readOptionalString(member.username),
    display_name: readOptionalString(member.display_name),
    email: readOptionalString(member.email),
    avatar_url: readOptionalString(member.avatar_url),
  };
}

function normalizeCompanyMembersPage(raw: unknown): CompanyMembersPage {
  const page = toRecord(raw);
  return {
    members: readArray(page.members).map(normalizeCompanyMember),
    total_count: readNumber(page.total_count),
    limit: readNumber(page.limit),
    offset: readNumber(page.offset),
    next_offset: readOptionalNumber(page.next_offset),
  };
}

function normalizeCompanyBulkInvitationSummary(
  raw: unknown,
): CompanyBulkInvitationSummary {
  const summary = toRecord(raw);
  return {
    submitted_count: readNumber(summary.submitted_count),
    unique_count: readNumber(summary.unique_count),
    invited_count: readNumber(summary.invited_count),
    promoted_count: readNumber(summary.promoted_count),
    unchanged_count: readNumber(summary.unchanged_count),
    invalid_count: readNumber(summary.invalid_count),
    failed_count: readNumber(summary.failed_count),
    invalid_emails: readStringArray(summary.invalid_emails),
    failed: readArray(summary.failed).map((rawFailure: unknown) => {
      const failure = toRecord(rawFailure);
      return {
        email: readString(failure.email),
        error: readString(failure.error),
      };
    }),
  };
}

function normalizeProject(raw: unknown): ApiProject {
  const project = toRecord(raw);
  const viewerRole = readOptionalString(project.viewer_role);
  return {
    id: readString(project.id),
    company_id: readString(project.company_id),
    name: readString(project.name),
    key_prefix: readString(project.key_prefix),
    description: readString(project.description),
    ...(viewerRole ? { viewer_role: normalizeProjectRole(viewerRole) } : {}),
    archived_at: readOptionalString(project.archived_at) ?? null,
  };
}

function normalizeStage(raw: unknown): ApiStage {
  const stage = toRecord(raw);
  return {
    id: readString(stage.id),
    project_id: readString(stage.project_id),
    name: readString(stage.name),
    order: readNumber(stage.order),
    category: normalizeStageCategory(stage.category),
    wip_limit: readNullableNumber(stage.wip_limit),
  };
}

function normalizeWorkItem(raw: unknown): ApiWorkItem {
  const item = toRecord(raw);
  return {
    id: readString(item.id),
    project_id: readString(item.project_id),
    key: readString(item.key),
    title: readString(item.title),
    description_json: readString(item.description_json),
    description_text: readString(item.description_text),
    creator_user_id: readOptionalString(item.creator_user_id),
    assignee_user_id: readOptionalString(item.assignee_user_id),
    assignee_display_name: readOptionalString(item.assignee_display_name),
    stage_id: readString(item.stage_id),
    start_time: readOptionalString(item.start_time),
    end_time: readOptionalString(item.end_time),
    priority: readString(item.priority, "medium"),
    labels: readStringArray(item.labels),
    estimate_points: readOptionalNumber(item.estimate_points),
    blocked: readBoolean(item.blocked),
    blocked_reason: readString(item.blocked_reason),
    progress: readNumber(item.progress),
    sort_order: readNumber(item.sort_order),
    archived_at: readOptionalString(item.archived_at),
  };
}

function normalizeComment(raw: unknown): ApiComment {
  const comment = toRecord(raw);
  return {
    id: readString(comment.id),
    project_id: readString(comment.project_id),
    work_item_id: readString(comment.work_item_id),
    author_id: readString(comment.author_id),
    body: readString(comment.body),
    created_at: readString(comment.created_at, new Date(0).toISOString()),
  };
}

function normalizeAttachment(raw: unknown): ApiAttachment {
  const attachment = toRecord(raw);
  return {
    id: readString(attachment.id),
    project_id: readString(attachment.project_id),
    work_item_id: readString(attachment.work_item_id),
    file_name: readString(attachment.file_name),
    content_type: readString(
      attachment.content_type,
      "application/octet-stream",
    ),
    size_bytes: readNumber(attachment.size_bytes),
    source: normalizeAttachmentSource(attachment.source),
    uploaded_by: readString(attachment.uploaded_by),
    created_at: readString(attachment.created_at),
    download_url: readOptionalString(attachment.download_url),
  };
}

function normalizeAttachmentSource(value: unknown): ApiAttachment["source"] {
  return value === "description" ? "description" : "direct";
}

function normalizeNotificationPreferences(
  raw: unknown,
): NotificationPreferences {
  const preferences = toRecord(raw);
  return {
    user_id: readString(preferences.user_id),
    email_enabled: readBoolean(preferences.email_enabled),
    invite_emails: readBoolean(preferences.invite_emails),
    assignment_emails: readBoolean(preferences.assignment_emails),
    comment_emails: readBoolean(preferences.comment_emails),
    attachment_emails: readBoolean(preferences.attachment_emails),
    project_digest_emails: readBoolean(preferences.project_digest_emails),
    stage_change_emails: readBoolean(preferences.stage_change_emails, true),
    managed_project_assignment_emails: readBoolean(
      preferences.managed_project_assignment_emails,
    ),
    managed_project_comment_emails: readBoolean(
      preferences.managed_project_comment_emails,
    ),
    managed_project_attachment_emails: readBoolean(
      preferences.managed_project_attachment_emails,
    ),
    managed_project_stage_change_emails: readBoolean(
      preferences.managed_project_stage_change_emails,
    ),
    managed_project_task_update_emails: readBoolean(
      preferences.managed_project_task_update_emails,
    ),
    managed_project_access_emails: readBoolean(
      preferences.managed_project_access_emails,
    ),
    managed_project_settings_emails: readBoolean(
      preferences.managed_project_settings_emails,
    ),
    push_enabled: readBoolean(preferences.push_enabled),
    invite_push: readBoolean(preferences.invite_push, true),
    assignment_push: readBoolean(preferences.assignment_push, true),
    comment_push: readBoolean(preferences.comment_push, true),
    attachment_push: readBoolean(preferences.attachment_push, true),
    stage_change_push: readBoolean(preferences.stage_change_push, true),
    managed_project_assignment_push: readBoolean(
      preferences.managed_project_assignment_push,
    ),
    managed_project_comment_push: readBoolean(
      preferences.managed_project_comment_push,
    ),
    managed_project_attachment_push: readBoolean(
      preferences.managed_project_attachment_push,
    ),
    managed_project_stage_change_push: readBoolean(
      preferences.managed_project_stage_change_push,
    ),
    managed_project_task_update_push: readBoolean(
      preferences.managed_project_task_update_push,
    ),
    managed_project_access_push: readBoolean(
      preferences.managed_project_access_push,
    ),
    managed_project_settings_push: readBoolean(
      preferences.managed_project_settings_push,
    ),
    updated_at: readString(preferences.updated_at, new Date(0).toISOString()),
  };
}

function normalizeDigestDelivery(raw: unknown): DigestDelivery {
  const delivery = toRecord(raw);
  return {
    id: readString(delivery.id),
    company_id: readString(delivery.company_id),
    recipient_email: readString(delivery.recipient_email),
    subject: readString(delivery.subject),
    status: readString(delivery.status),
    project_count: readNumber(delivery.project_count),
    item_count: readNumber(delivery.item_count),
    overdue_count: readNumber(delivery.overdue_count),
    completion_pct: readNumber(delivery.completion_pct),
    generated_at: readString(delivery.generated_at, new Date(0).toISOString()),
  };
}

function normalizeShareGrant(raw: unknown): ApiShareGrant {
  const shareGrant = toRecord(raw);
  return {
    id: readString(shareGrant.id),
    token: readString(shareGrant.token),
    target_type: "project",
    target_id: readString(shareGrant.target_id),
    project_id: readString(shareGrant.project_id),
    include_description: readBoolean(shareGrant.include_description),
    expires_at: readOptionalString(shareGrant.expires_at),
    created_by: readString(shareGrant.created_by),
    created_at: readString(shareGrant.created_at),
  };
}

function normalizeProjectShareListItem(raw: unknown): ApiProjectShareListItem {
  const share = toRecord(raw);
  return {
    id: readString(share.id),
    token: readString(share.token),
    project_id: readString(share.project_id),
    project_name: readString(share.project_name),
    include_description: readBoolean(share.include_description),
    expires_at: readOptionalString(share.expires_at),
    created_at: readString(share.created_at),
  };
}

function normalizeActivityEvent(raw: unknown) {
  const event = toRecord(raw);
  return {
    id: readString(event.id),
    project_id: readString(event.project_id),
    actor_id: readString(event.actor_id),
    kind: readString(event.kind),
    payload: isRecord(event.payload) ? event.payload : {},
    created_at: readString(event.created_at, new Date(0).toISOString()),
    ...(readOptionalString(event.work_item_id)
      ? { work_item_id: readOptionalString(event.work_item_id) }
      : {}),
  };
}

function normalizeStageCount(raw: unknown): ApiStageCount {
  const stageCount = toRecord(raw);
  return {
    stage_id: readString(stageCount.stage_id),
    stage_name: readString(stageCount.stage_name),
    count: readNumber(stageCount.count),
  };
}

function normalizeProjectReport(raw: unknown): ApiProjectReport {
  const report = toRecord(raw);
  return {
    project_id: readString(report.project_id),
    project_name: readString(report.project_name),
    item_count: readNumber(report.item_count),
    completion_pct: readNumber(report.completion_pct),
    overdue_count: readNumber(report.overdue_count),
    stage_counts: Array.isArray(report.stage_counts)
      ? report.stage_counts.map(normalizeStageCount)
      : [],
  };
}

function normalizeCompanyOverview(raw: unknown) {
  if (!raw) {
    return null;
  }
  const overview = toRecord(raw);
  return {
    projects: Array.isArray(overview.projects)
      ? overview.projects.map(normalizeProject)
      : [],
    reports: Array.isArray(overview.reports)
      ? overview.reports.map(normalizeProjectReport)
      : [],
  };
}

function normalizeSessionBootstrap(raw: unknown): SessionBootstrap {
  const payload = toRecord(raw);
  return {
    user: normalizeUser(payload.user),
    companies: Array.isArray(payload.companies)
      ? payload.companies.map(normalizeCompanyWithRole)
      : [],
    active_company_id: readOptionalString(payload.active_company_id) ?? null,
    active_company_overview: normalizeCompanyOverview(
      payload.active_company_overview,
    ),
    notification_preferences: normalizeNotificationPreferences(
      payload.notification_preferences,
    ),
  };
}

function normalizeAuditEventView(raw: unknown): ApiAuditEventView {
  const event = toRecord(raw);
  return {
    id: readString(event.id),
    scope: readString(event.scope),
    project_id: readOptionalString(event.project_id),
    project_name: readOptionalString(event.project_name),
    work_item_id: readOptionalString(event.work_item_id),
    actor_id: readString(event.actor_id),
    actor_username: readOptionalString(event.actor_username),
    actor_display_name: readOptionalString(event.actor_display_name),
    actor_email: readOptionalString(event.actor_email),
    actor_avatar_url: readOptionalString(event.actor_avatar_url),
    kind: readString(event.kind),
    payload: isRecord(event.payload) ? event.payload : {},
    created_at: readString(event.created_at, new Date(0).toISOString()),
  };
}

function normalizeCompanyAudit(raw: unknown): ApiCompanyAudit {
  const audit = toRecord(raw);
  return {
    company_id: readString(audit.company_id),
    generated_at: readOptionalString(audit.generated_at),
    events: Array.isArray(audit.events)
      ? audit.events.map(normalizeAuditEventView)
      : [],
  };
}

function normalizeOperationRun(raw: unknown): ApiOperationRun {
  const run = toRecord(raw);
  return {
    id: readString(run.id),
    company_id: readString(run.company_id),
    scope: readString(run.scope),
    kind: readString(run.kind),
    status: readString(run.status),
    project_id: readOptionalString(run.project_id),
    project_name: readOptionalString(run.project_name),
    actor_id: readString(run.actor_id),
    actor_username: readOptionalString(run.actor_username),
    actor_display_name: readOptionalString(run.actor_display_name),
    actor_email: readOptionalString(run.actor_email),
    actor_avatar_url: readOptionalString(run.actor_avatar_url),
    recipient_email: readOptionalString(run.recipient_email),
    format: readOptionalString(run.format),
    file_name: readOptionalString(run.file_name),
    subject: readOptionalString(run.subject),
    project_count:
      typeof run.project_count === "number" ? run.project_count : undefined,
    item_count: typeof run.item_count === "number" ? run.item_count : undefined,
    overdue_count:
      typeof run.overdue_count === "number" ? run.overdue_count : undefined,
    completion_pct:
      typeof run.completion_pct === "number" ? run.completion_pct : undefined,
    error_message: readOptionalString(run.error_message),
    created_at: readString(run.created_at, new Date(0).toISOString()),
  };
}

function normalizeCompanyOperations(raw: unknown): ApiCompanyOperations {
  const operations = toRecord(raw);
  return {
    company_id: readString(operations.company_id),
    generated_at: readString(
      operations.generated_at,
      new Date(0).toISOString(),
    ),
    runs: Array.isArray(operations.runs)
      ? operations.runs.map(normalizeOperationRun)
      : [],
  };
}

function normalizeCompanyReport(raw: unknown): ApiCompanyReport {
  const report = toRecord(raw);
  return {
    company_id: readString(report.company_id),
    generated_at: readOptionalString(report.generated_at),
    project_reports: Array.isArray(report.project_reports)
      ? report.project_reports.map(normalizeProjectReport)
      : [],
  };
}

function normalizeProjectSnapshot(raw: unknown): ProjectSnapshotModel {
  const snapshot = toRecord(raw);
  return {
    project: normalizeProject(snapshot.project),
    members: Array.isArray(snapshot.members)
      ? snapshot.members.map((member) => {
          const record = toRecord(member);
          const userID = readString(record.user_id);
          return {
            project_id: readString(record.project_id),
            user_id: userID,
            role: normalizeProjectRole(record.role),
            company_role: normalizeOptionalCompanyRole(record.company_role),
            username: readString(record.username, userID),
            display_name: readOptionalString(record.display_name),
            email: readOptionalString(record.email),
            avatar_url: readOptionalString(record.avatar_url),
            can_update_role: readBoolean(record.can_update_role),
            can_remove: readBoolean(record.can_remove),
            guard_reason: normalizeProjectMemberGuardReason(
              record.guard_reason,
            ),
            invited_by: readOptionalString(record.invited_by),
            invited_via: readOptionalString(record.invited_via),
          };
        })
      : [],
    stages: Array.isArray(snapshot.stages)
      ? snapshot.stages.map(normalizeStage)
      : [],
    items: Array.isArray(snapshot.items)
      ? snapshot.items.map(normalizeWorkItem)
      : [],
    attachments: Array.isArray(snapshot.attachments)
      ? snapshot.attachments.map(normalizeAttachment)
      : [],
    comments: Array.isArray(snapshot.comments)
      ? snapshot.comments.map(normalizeComment)
      : [],
    activity_events: Array.isArray(snapshot.activity_events)
      ? snapshot.activity_events.map(normalizeActivityEvent)
      : [],
  };
}

function normalizeProjectSocketEvent(raw: unknown): ProjectSocketEvent {
  const event = toRecord(raw);
  return {
    type: readString(event.type),
    project_id: readOptionalString(event.project_id),
    payload: event.payload,
  };
}

function normalizeCompanyRole(value: unknown): CompanyRole {
  return value === "user" ? "user" : "admin";
}

function normalizeOptionalCompanyRole(value: unknown): CompanyRole | undefined {
  if (value === "admin" || value === "user") {
    return value;
  }
  return undefined;
}

function normalizeProjectRole(value: unknown): ProjectRole {
  switch (value) {
    case "owner":
    case "manager":
    case "member":
      return value;
    default:
      return "member";
  }
}

function normalizeProjectMemberGuardReason(value: unknown) {
  switch (value) {
    case "self":
    case "owner":
      return value;
    default:
      return undefined;
  }
}

function normalizeStageCategory(value: unknown): ApiStage["category"] {
  switch (value) {
    case "backlog":
    case "todo":
    case "in_progress":
    case "done":
      return value;
    default:
      return "todo";
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
