import type { components } from "@/api/openapi";

type RawCompany = components["schemas"]["Company"];
type RawProject = components["schemas"]["Project"];
type RawStage = components["schemas"]["Stage"];
type RawWorkItem = components["schemas"]["WorkItem"];
type RawAttachment = components["schemas"]["AttachmentView"];
type RawComment = components["schemas"]["Comment"];
type RawActivityEvent = components["schemas"]["ActivityEvent"];
type RawNotificationPreferences =
  components["schemas"]["NotificationPreferences"];
type RawNotificationPreferencesInput =
  components["schemas"]["NotificationPreferencesInput"];
type RawSessionBootstrap = components["schemas"]["SessionBootstrap"];
type RawShareGrant = components["schemas"]["ShareGrant"];
type RawUser = components["schemas"]["User"];
type RawOperationRun = components["schemas"]["OperationRun"];
type RawCompanyOperations = components["schemas"]["CompanyOperations"];

export type ApiCompany = Pick<RawCompany, "id" | "name" | "slug">;

export type ApiProject = Pick<
  RawProject,
  | "id"
  | "company_id"
  | "name"
  | "key_prefix"
  | "description"
  | "viewer_role"
  | "archived_at"
>;

export type ApiStage = Pick<
  RawStage,
  "id" | "project_id" | "name" | "order" | "category" | "wip_limit"
>;

export type ApiWorkItem = Pick<
  RawWorkItem,
  | "id"
  | "project_id"
  | "key"
  | "title"
  | "description_json"
  | "description_text"
  | "stage_id"
  | "priority"
  | "labels"
  | "estimate_points"
  | "blocked"
  | "blocked_reason"
  | "progress"
  | "sort_order"
  | "archived_at"
> & {
  creator_user_id?: RawWorkItem["creator_user_id"];
  assignee_user_id?: RawWorkItem["assignee_user_id"];
  assignee_display_name?: RawWorkItem["assignee_display_name"];
  start_time?: RawWorkItem["start_time"];
  end_time?: RawWorkItem["end_time"];
};

export type ApiAttachment = Pick<
  RawAttachment,
  | "id"
  | "project_id"
  | "work_item_id"
  | "file_name"
  | "content_type"
  | "size_bytes"
  | "source"
  | "uploaded_by"
  | "created_at"
  | "download_url"
>;

export type AttachmentSource = ApiAttachment["source"];

export type UpdateWorkItemInput = {
  title?: string;
  description_text?: string;
  description_json?: string;
  assignee_user_id?: string | null;
  assignee_display_name?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  priority?: string;
  labels?: string[];
  estimate_points?: number | null;
  blocked?: boolean | null;
  blocked_reason?: string | null;
  archived?: boolean | null;
  stage_id?: string;
};

export type UpdateProjectInput = {
  name?: string | null;
  archived?: boolean | null;
};

export type ApiComment = Pick<
  RawComment,
  "id" | "project_id" | "work_item_id" | "author_id" | "body" | "created_at"
>;

export type ApiActivityEvent = Pick<
  RawActivityEvent,
  | "id"
  | "project_id"
  | "work_item_id"
  | "actor_id"
  | "kind"
  | "payload"
  | "created_at"
>;

export type ApiStageCount = {
  stage_id: string;
  stage_name: string;
  count: number;
};

export type ApiProjectReport = {
  project_id: string;
  project_name: string;
  item_count: number;
  completion_pct: number;
  overdue_count: number;
  stage_counts: ApiStageCount[];
};

export type ApiCompanyReport = {
  company_id: string;
  generated_at?: string;
  project_reports: ApiProjectReport[];
};

export type ApiCompanyOverview = {
  projects: ApiProject[];
  reports: ApiProjectReport[];
};

export type ApiAuditEventView = {
  id: string;
  scope: string;
  project_id?: string;
  project_name?: string;
  work_item_id?: string;
  actor_id: string;
  actor_username?: string;
  actor_display_name?: string;
  actor_email?: string;
  actor_avatar_url?: string;
  kind: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export type ApiCompanyAudit = {
  company_id: string;
  generated_at?: string;
  events: ApiAuditEventView[];
};

export type ApiOperationRun = Pick<
  RawOperationRun,
  "id" | "company_id" | "scope" | "kind" | "status" | "actor_id" | "created_at"
> & {
  project_id?: RawOperationRun["project_id"];
  project_name?: RawOperationRun["project_name"];
  actor_username?: RawOperationRun["actor_username"];
  actor_display_name?: RawOperationRun["actor_display_name"];
  actor_email?: RawOperationRun["actor_email"];
  actor_avatar_url?: RawOperationRun["actor_avatar_url"];
  recipient_email?: RawOperationRun["recipient_email"];
  format?: RawOperationRun["format"];
  file_name?: RawOperationRun["file_name"];
  subject?: RawOperationRun["subject"];
  project_count?: RawOperationRun["project_count"];
  item_count?: RawOperationRun["item_count"];
  overdue_count?: RawOperationRun["overdue_count"];
  completion_pct?: RawOperationRun["completion_pct"];
  error_message?: RawOperationRun["error_message"];
};

export type ApiCompanyOperations = Pick<
  RawCompanyOperations,
  "company_id" | "generated_at"
> & {
  runs: ApiOperationRun[];
};

export type ApiProjectSnapshot = {
  project: ApiProject;
  members: {
    project_id: string;
    user_id: string;
    role: string;
  }[];
  stages: ApiStage[];
  items: ApiWorkItem[];
  attachments: ApiAttachment[];
  comments: ApiComment[];
  activity_events: ApiActivityEvent[];
};
export type CompanyRole = "admin" | "user";
export type ProjectRole = "owner" | "manager" | "member";

export type SessionUser = {
  id: string;
  username: string;
  display_name?: string;
  email: string;
  avatar_url?: string;
};

export type ApiUser = Pick<
  RawUser,
  "id" | "username" | "display_name" | "email" | "avatar_url"
>;

export type CompanyWithRole = {
  company: ApiCompany;
  role: CompanyRole;
};

export type SessionBootstrap = Pick<
  RawSessionBootstrap,
  "active_company_id"
> & {
  user: SessionUser;
  companies: CompanyWithRole[];
  active_company_overview: ApiCompanyOverview | null;
  notification_preferences: NotificationPreferences;
};

export type CompanyMemberView = {
  company_id: string;
  user_id: string;
  role: CompanyRole;
  username?: string;
  display_name?: string;
  email?: string;
  avatar_url?: string;
};

export type CompanyMembersPage = {
  members: CompanyMemberView[];
  total_count: number;
  limit: number;
  offset: number;
  next_offset?: number;
};

export type CompanyBulkInvitationFailure = {
  email: string;
  error: string;
};

export type CompanyBulkInvitationSummary = {
  submitted_count: number;
  unique_count: number;
  invited_count: number;
  promoted_count: number;
  unchanged_count: number;
  invalid_count: number;
  failed_count: number;
  invalid_emails: string[];
  failed: CompanyBulkInvitationFailure[];
};

export type ProjectMemberGuardReason = "self" | "owner";

export type ProjectMemberView = {
  project_id: string;
  user_id: string;
  role: ProjectRole;
  company_role?: CompanyRole;
  username: string;
  display_name?: string;
  email?: string;
  avatar_url?: string;
  can_update_role: boolean;
  can_remove: boolean;
  guard_reason?: ProjectMemberGuardReason;
  invited_by?: string;
  invited_via?: string;
};

export type ProjectSnapshotModel = Omit<ApiProjectSnapshot, "members"> & {
  members: ProjectMemberView[];
};

export type UploadAttachmentInput = {
  file_name: string;
  content_type: string;
  size_bytes: number;
  file_uri: string;
  source?: AttachmentSource;
};

export type UploadCurrentUserAvatarInput = {
  file_name: string;
  content_type: string;
  size_bytes: number;
  file_uri: string;
};

export type NotificationPreferences = Pick<
  RawNotificationPreferences,
  | "user_id"
  | "email_enabled"
  | "invite_emails"
  | "assignment_emails"
  | "comment_emails"
  | "attachment_emails"
  | "project_digest_emails"
  | "stage_change_emails"
  | "managed_project_assignment_emails"
  | "managed_project_comment_emails"
  | "managed_project_attachment_emails"
  | "managed_project_stage_change_emails"
  | "managed_project_task_update_emails"
  | "managed_project_access_emails"
  | "managed_project_settings_emails"
  | "push_enabled"
  | "invite_push"
  | "assignment_push"
  | "comment_push"
  | "attachment_push"
  | "stage_change_push"
  | "managed_project_assignment_push"
  | "managed_project_comment_push"
  | "managed_project_attachment_push"
  | "managed_project_stage_change_push"
  | "managed_project_task_update_push"
  | "managed_project_access_push"
  | "managed_project_settings_push"
  | "updated_at"
>;

export type NotificationPreferencesInput = RawNotificationPreferencesInput;

export type DigestDelivery = {
  id: string;
  company_id: string;
  recipient_email: string;
  subject: string;
  status: string;
  project_count: number;
  item_count: number;
  overdue_count: number;
  completion_pct: number;
  generated_at: string;
};

export type ApiShareGrant = Pick<
  RawShareGrant,
  | "id"
  | "token"
  | "target_type"
  | "target_id"
  | "project_id"
  | "include_description"
  | "expires_at"
  | "created_by"
  | "created_at"
>;

export type ApiProjectShareListItem = {
  id: string;
  token: string;
  project_id: string;
  project_name: string;
  include_description: boolean;
  expires_at?: string;
  created_at: string;
};

export type ShareExpiryOption = "24h" | "7d" | "30d" | "never";

export type ProjectSocketEvent = {
  type: string;
  project_id?: string;
  payload?: unknown;
};
