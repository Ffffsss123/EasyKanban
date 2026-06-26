import type {
  ApiAuditEventView,
  ApiCompanyAudit,
  ApiCompanyOperations,
  ApiOperationRun,
  CompanyMemberView,
  CompanyWithRole,
  NotificationPreferences,
  ProjectSnapshotModel,
  SessionUser,
} from "@/api/contracts";
import { buildProjectReport, createDemoSeed } from "@/demo/demo-data";

type DemoSeed = ReturnType<typeof createDemoSeed>;

export type DemoWorkspaceSeed = {
  currentUser: SessionUser;
  companies: CompanyWithRole[];
  companyMembersByCompany: Record<string, CompanyMemberView[]>;
  notificationPreferences: NotificationPreferences;
  activeCompanyId: string | null;
  projectsByCompany: Record<string, DemoSeed["projectsByCompany"][string]>;
  reportsByCompany: Record<string, ReturnType<typeof buildProjectReport>[]>;
  auditByCompany: Record<string, ApiCompanyAudit>;
  operationsByCompany: Record<string, ApiCompanyOperations>;
  projectSnapshots: Record<string, ProjectSnapshotModel>;
};

export function createDemoWorkspaceSeed(
  seed: DemoSeed = createDemoSeed(),
): DemoWorkspaceSeed {
  const activeCompanyId = seed.companies[0]?.company.id ?? null;
  const scopedProjectsByCompany = Object.fromEntries(
    seed.companies.map(({ company, role }) => [
      company.id,
      visibleProjectsForSeed(seed, company.id, role),
    ]),
  );
  const scopedCompanyMembersByCompany = Object.fromEntries(
    seed.companies.map(({ company, role }) => [
      company.id,
      role === "admin" ? (seed.companyMembersByCompany[company.id] ?? []) : [],
    ]),
  );
  const reportsByCompany = Object.fromEntries(
    seed.companies.map(({ company }) => [
      company.id,
      (scopedProjectsByCompany[company.id] ?? [])
        .map((project) => seed.projectSnapshots[project.id])
        .filter((project): project is ProjectSnapshotModel => Boolean(project))
        .map((project) => buildProjectReport(project)),
    ]),
  );
  const auditByCompany = Object.fromEntries(
    seed.companies
      .filter(({ role }) => role === "admin")
      .map(({ company }) => [company.id, buildCompanyAudit(seed, company.id)]),
  );
  const operationsByCompany = Object.fromEntries(
    seed.companies
      .filter(({ role }) => role === "admin")
      .map(({ company }) => [
        company.id,
        buildCompanyOperations(seed, company.id),
      ]),
  );

  return {
    currentUser: seed.currentUser,
    companies: seed.companies,
    companyMembersByCompany: scopedCompanyMembersByCompany,
    notificationPreferences: {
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
    activeCompanyId,
    projectsByCompany: scopedProjectsByCompany,
    reportsByCompany,
    auditByCompany,
    operationsByCompany,
    projectSnapshots: seed.projectSnapshots,
  };
}

function buildCompanyAudit(
  seed: DemoSeed,
  companyId: string,
): ApiCompanyAudit {
  const companyMembers = seed.companyMembersByCompany[companyId] ?? [];
  const companyEventViews = seed.companyActivityByCompany[companyId] ?? [];
  const projectEventViews = (seed.projectsByCompany[companyId] ?? []).flatMap(
    (project) => {
      const snapshot = seed.projectSnapshots[project.id];
      if (!snapshot) {
        return [];
      }
      return snapshot.activity_events.map((event): ApiAuditEventView => {
        const actor = companyMembers.find(
          (member) => member.user_id === event.actor_id,
        );
        return {
          id: event.id,
          scope: "project",
          project_id: project.id,
          project_name: project.name,
          work_item_id: event.work_item_id ?? undefined,
          actor_id: event.actor_id,
          actor_username: actor?.username,
          actor_display_name: actor?.display_name,
          actor_email: actor?.email,
          actor_avatar_url: actor?.avatar_url,
          kind: event.kind,
          payload: event.payload,
          created_at: event.created_at,
        };
      });
    },
  );

  return {
    company_id: companyId,
    generated_at: new Date().toISOString(),
    events: [...companyEventViews, ...projectEventViews].sort(
      (left, right) =>
        new Date(right.created_at).getTime() -
        new Date(left.created_at).getTime(),
    ),
  };
}

function buildCompanyOperations(
  seed: DemoSeed,
  companyId: string,
): ApiCompanyOperations {
  const audit = buildCompanyAudit(seed, companyId);
  return {
    company_id: companyId,
    generated_at: new Date().toISOString(),
    runs: audit.events
      .map((event) => buildOperationRun(event, companyId))
      .filter((run): run is ApiOperationRun => Boolean(run)),
  };
}

function buildOperationRun(
  event: ApiAuditEventView,
  companyId: string,
): ApiOperationRun | null {
  if (event.kind === "digest.sent") {
    return {
      id: readStringValue(event.payload.digest_id) ?? event.id,
      company_id: companyId,
      scope: event.scope,
      kind: "digest",
      status: readStringValue(event.payload.status) ?? "sent",
      actor_id: event.actor_id,
      actor_username: event.actor_username,
      actor_display_name: event.actor_display_name,
      actor_email: event.actor_email,
      actor_avatar_url: event.actor_avatar_url,
      recipient_email: readStringValue(event.payload.recipient_email),
      subject: readStringValue(event.payload.subject),
      project_count: readNumberValue(event.payload.project_count),
      item_count: readNumberValue(event.payload.item_count),
      overdue_count: readNumberValue(event.payload.overdue_count),
      completion_pct: readNumberValue(event.payload.completion_pct),
      created_at: event.created_at,
    };
  }

  if (event.kind === "export.generated") {
    return {
      id: readStringValue(event.payload.export_id) ?? event.id,
      company_id: companyId,
      scope: event.scope,
      kind: "export",
      status: readStringValue(event.payload.status) ?? "completed",
      project_id: event.project_id,
      project_name: event.project_name,
      actor_id: event.actor_id,
      actor_username: event.actor_username,
      actor_display_name: event.actor_display_name,
      actor_email: event.actor_email,
      actor_avatar_url: event.actor_avatar_url,
      format: readStringValue(event.payload.format),
      file_name: readStringValue(event.payload.file_name),
      created_at: event.created_at,
    };
  }

  return null;
}

function readStringValue(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readNumberValue(value: unknown) {
  return typeof value === "number" ? value : undefined;
}

function visibleProjectsForSeed(
  seed: DemoSeed,
  companyId: string,
  role: "admin" | "user",
) {
  const projects = (seed.projectsByCompany[companyId] ?? []).filter(
    (project) => !project.archived_at,
  );
  const withViewerRole = (project: (typeof projects)[number]) => {
    const viewerRole = seed.projectSnapshots[project.id]?.members.find(
      (member) => member.user_id === seed.currentUser.id,
    )?.role;
    return viewerRole ? { ...project, viewer_role: viewerRole } : project;
  };
  if (role === "admin") {
    return projects.map(withViewerRole);
  }
  return projects
    .filter((project) =>
      seed.projectSnapshots[project.id]?.members.some(
        (member) => member.user_id === seed.currentUser.id,
      ),
    )
    .map(withViewerRole);
}
