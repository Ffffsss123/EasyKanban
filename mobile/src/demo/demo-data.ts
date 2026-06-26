import type {
  ApiActivityEvent,
  ApiAttachment,
  ApiAuditEventView,
  ApiComment,
  ApiCompany,
  ApiProject,
  ApiStage,
  ApiWorkItem,
  CompanyMemberView,
  CompanyWithRole,
  ProjectSnapshotModel,
  SessionUser,
} from "@/api/contracts";

type DemoSeed = {
  companies: CompanyWithRole[];
  companyMembersByCompany: Record<string, CompanyMemberView[]>;
  companyActivityByCompany: Record<string, ApiAuditEventView[]>;
  currentUser: SessionUser;
  projectsByCompany: Record<string, ApiProject[]>;
  projectSnapshots: Record<string, ProjectSnapshotModel>;
};

export { buildProjectReport, buildStageCounts } from "@/lib/project-report";

export const demoManagerAvatarURL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

export const demoAuthChecklistURL =
  "data:text/plain;base64,QXV0aCBjaGVja2xpc3Q=";

const manager: SessionUser = {
  id: "usr_000001",
  username: "manager",
  display_name: "Komplete Manager",
  email: "manager@example.com",
  avatar_url: demoManagerAvatarURL,
};

const worker: SessionUser = {
  id: "usr_000002",
  username: "worker",
  display_name: "Alex Worker",
  email: "worker@example.com",
};

const analyst: SessionUser = {
  id: "usr_000003",
  username: "analyst",
  display_name: "Riley Analyst",
  email: "analyst@example.com",
};

const company: ApiCompany = {
  id: "co_000001",
  name: "Komplete Labs",
  slug: "komplete-labs",
};

const launchProject: ApiProject = {
  id: "prj_000001",
  company_id: company.id,
  name: "Mobile Launch",
  key_prefix: "KFL",
  description: "Core delivery board for the mobile launch.",
};

const operationsProject: ApiProject = {
  id: "prj_000002",
  company_id: company.id,
  name: "Ops Readiness",
  key_prefix: "OPS",
  description: "Cutover and readiness tracking.",
};

const stages: ApiStage[] = [
  {
    id: "stg_backlog",
    project_id: launchProject.id,
    name: "Backlog",
    order: 0,
    category: "backlog",
  },
  {
    id: "stg_todo",
    project_id: launchProject.id,
    name: "Todo",
    order: 1,
    category: "todo",
  },
  {
    id: "stg_progress",
    project_id: launchProject.id,
    name: "In Progress",
    order: 2,
    category: "in_progress",
  },
  {
    id: "stg_done",
    project_id: launchProject.id,
    name: "Done",
    order: 3,
    category: "done",
  },
];

const workItems: ApiWorkItem[] = [
  {
    id: "itm_000001",
    project_id: launchProject.id,
    key: "KFL-1",
    title: "Ship authentication flow",
    description_json: '{"type":"doc"}',
    description_text: "Finalize login and company switcher flow.",
    assignee_user_id: worker.id,
    stage_id: "stg_progress",
    start_time: "2026-04-08T09:00:00.000Z",
    end_time: "2026-04-12T17:00:00.000Z",
    priority: "high",
    labels: ["mobile", "phase1"],
    estimate_points: 8,
    blocked: false,
    blocked_reason: "",
    progress: 50,
    sort_order: 1024,
  },
  {
    id: "itm_000002",
    project_id: launchProject.id,
    key: "KFL-2",
    title: "Board detail interactions",
    description_json: '{"type":"doc"}',
    description_text: "Support stage changes from the item detail screen.",
    assignee_user_id: manager.id,
    stage_id: "stg_todo",
    priority: "medium",
    labels: ["ux"],
    estimate_points: 3,
    blocked: true,
    blocked_reason: "Waiting for interaction copy",
    progress: 0,
    sort_order: 1024,
  },
  {
    id: "itm_000003",
    project_id: launchProject.id,
    key: "KFL-3",
    title: "Shared overview hardening",
    description_json: '{"type":"doc"}',
    description_text: "Sanitize project shares for external viewers.",
    stage_id: "stg_done",
    priority: "high",
    labels: ["security"],
    estimate_points: 5,
    blocked: false,
    blocked_reason: "",
    progress: 100,
    sort_order: 1024,
  },
];

const comments: ApiComment[] = [
  {
    id: "cmt_000001",
    project_id: launchProject.id,
    work_item_id: "itm_000001",
    author_id: manager.id,
    body: "Keep the company switcher one tap away from the board.",
    created_at: "2026-04-08T09:30:00.000Z",
  },
  {
    id: "cmt_000002",
    project_id: launchProject.id,
    work_item_id: "itm_000002",
    author_id: worker.id,
    body: "The detail view is the safe place for move-to-stage on mobile.",
    created_at: "2026-04-08T11:15:00.000Z",
  },
];

const attachments: ApiAttachment[] = [
  {
    id: "att_000001",
    project_id: launchProject.id,
    work_item_id: "itm_000001",
    file_name: "auth-checklist.txt",
    content_type: "text/plain",
    size_bytes: 512,
    source: "direct",
    uploaded_by: manager.id,
    created_at: "2026-04-08T10:00:00.000Z",
    download_url: demoAuthChecklistURL,
  },
];

const activityEvents: ApiActivityEvent[] = [
  {
    id: "evt_000001",
    project_id: launchProject.id,
    actor_id: manager.id,
    kind: "project.created",
    payload: { project_id: launchProject.id },
    created_at: "2026-04-08T08:00:00.000Z",
  },
  {
    id: "evt_000002",
    project_id: launchProject.id,
    work_item_id: "itm_000001",
    actor_id: worker.id,
    kind: "item.moved",
    payload: { stage_id: "stg_progress" },
    created_at: "2026-04-08T12:00:00.000Z",
  },
];

const companyActivityEvents: ApiAuditEventView[] = [
  {
    id: "evt_company_000001",
    scope: "company",
    actor_id: manager.id,
    actor_username: manager.username,
    actor_display_name: manager.display_name,
    actor_email: manager.email,
    actor_avatar_url: manager.avatar_url,
    kind: "company.member.upserted",
    payload: { user_id: worker.id, role: "user" },
    created_at: "2026-04-08T07:30:00.000Z",
  },
  {
    id: "evt_company_000002",
    scope: "company",
    actor_id: manager.id,
    actor_username: manager.username,
    actor_display_name: manager.display_name,
    actor_email: manager.email,
    actor_avatar_url: manager.avatar_url,
    kind: "company.member.upserted",
    payload: { user_id: analyst.id, role: "user" },
    created_at: "2026-04-08T07:45:00.000Z",
  },
  {
    id: "evt_company_000003",
    scope: "company",
    actor_id: manager.id,
    actor_username: manager.username,
    actor_display_name: manager.display_name,
    actor_email: manager.email,
    actor_avatar_url: manager.avatar_url,
    kind: "digest.sent",
    payload: {
      digest_id: "dgt_000001",
      recipient_email: manager.email,
      subject: "KompleteFlow digest for Komplete Labs",
      status: "sent",
      project_count: 2,
      item_count: 4,
      overdue_count: 0,
      completion_pct: 25,
    },
    created_at: "2026-04-08T13:30:00.000Z",
  },
];

export const createDemoSeed = (): DemoSeed => ({
  companies: [{ company, role: "admin" }],
  companyMembersByCompany: {
    [company.id]: [
      {
        company_id: company.id,
        user_id: manager.id,
        role: "admin",
        username: manager.username,
        display_name: manager.display_name,
        email: manager.email,
        avatar_url: manager.avatar_url,
      },
      {
        company_id: company.id,
        user_id: worker.id,
        role: "user",
        username: worker.username,
        display_name: worker.display_name,
        email: worker.email,
      },
      {
        company_id: company.id,
        user_id: analyst.id,
        role: "user",
        username: analyst.username,
        display_name: analyst.display_name,
        email: analyst.email,
      },
    ],
  },
  companyActivityByCompany: {
    [company.id]: companyActivityEvents,
  },
  currentUser: manager,
  projectsByCompany: {
    [company.id]: [launchProject, operationsProject],
  },
  projectSnapshots: {
    [launchProject.id]: {
      project: launchProject,
      members: [
        {
          project_id: launchProject.id,
          user_id: manager.id,
          role: "owner",
          company_role: "admin",
          username: manager.username,
          display_name: manager.display_name,
          email: manager.email,
          avatar_url: manager.avatar_url,
          can_update_role: false,
          can_remove: false,
          guard_reason: "self",
          invited_by: manager.id,
          invited_via: "company_admin",
        },
        {
          project_id: launchProject.id,
          user_id: worker.id,
          role: "member",
          company_role: "user",
          username: worker.username,
          display_name: worker.display_name,
          email: worker.email,
          can_update_role: true,
          can_remove: true,
          invited_by: manager.id,
          invited_via: "project",
        },
      ],
      stages,
      items: workItems,
      attachments,
      comments,
      activity_events: activityEvents,
    },
    [operationsProject.id]: {
      project: operationsProject,
      members: [
        {
          project_id: operationsProject.id,
          user_id: manager.id,
          role: "owner",
          company_role: "admin",
          username: manager.username,
          display_name: manager.display_name,
          email: manager.email,
          avatar_url: manager.avatar_url,
          can_update_role: false,
          can_remove: false,
          guard_reason: "self",
          invited_by: manager.id,
          invited_via: "company_admin",
        },
      ],
      stages: stages.map((stage) => ({
        ...stage,
        project_id: operationsProject.id,
        id: `${stage.id}_ops`,
      })),
      items: [
        {
          id: "itm_100001",
          project_id: operationsProject.id,
          key: "OPS-1",
          title: "Cutover checklist",
          description_json: '{"type":"doc"}',
          description_text: "Prepare launch-day operating checks.",
          stage_id: "stg_progress_ops",
          priority: "medium",
          labels: ["ops"],
          estimate_points: 2,
          blocked: false,
          blocked_reason: "",
          progress: 50,
          sort_order: 1024,
        },
      ],
      attachments: [],
      comments: [],
      activity_events: [],
    },
  },
});

export const nextItemKey = (project: ApiProject, items: ApiWorkItem[]) => {
  const lastSequence = items.reduce((max, item) => {
    const [, rawSequence] = item.key.split("-");
    const sequence = Number(rawSequence);
    return Number.isNaN(sequence) ? max : Math.max(max, sequence);
  }, 0);

  return `${project.key_prefix}-${lastSequence + 1}`;
};
