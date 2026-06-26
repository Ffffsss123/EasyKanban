import type {
  ApiAttachment,
  ApiAuditEventView,
  ApiComment,
  ApiCompany,
  ApiCompanyAudit,
  ApiCompanyOperations,
  ApiCompanyReport,
  CompanyBulkInvitationFailure,
  CompanyBulkInvitationSummary,
  CompanyRole,
  DigestDelivery,
  ApiOperationRun,
  ApiProjectShareListItem,
  ApiShareGrant,
  NotificationPreferences,
  ApiProject,
  ApiProjectReport,
  ApiStage,
  ApiWorkItem,
  CompanyMemberView,
  CompanyMembersPage,
  ProjectSnapshotModel,
  ProjectMemberGuardReason,
  ShareExpiryOption,
  UploadAttachmentInput,
  UploadCurrentUserAvatarInput,
  UpdateWorkItemInput,
} from "@/api/contracts";
import { KompleteFlowApiError, type KompleteFlowApiClient } from "@/api/client";
import {
  createDemoSeed,
  demoManagerAvatarURL,
  nextItemKey,
} from "@/demo/demo-data";
import { buildProjectReport } from "@/lib/project-report";

type DemoSeed = ReturnType<typeof createDemoSeed>;

function clonePlainData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function demoDownloadURLForUpload(input: UploadAttachmentInput) {
  if (input.content_type.startsWith("image/")) {
    return demoManagerAvatarURL;
  }
  return `data:${input.content_type || "application/octet-stream"};base64,`;
}

export function createMockKompleteFlowApiClient(
  seed: DemoSeed = createDemoSeed(),
): KompleteFlowApiClient {
  const state = {
    currentUser: { ...seed.currentUser },
    companies: [...seed.companies],
    companyMembersByCompany: clonePlainData(seed.companyMembersByCompany),
    companyActivityByCompany: clonePlainData(seed.companyActivityByCompany),
    notificationPreferences: createDefaultNotificationPreferences(
      seed.currentUser.id,
    ),
    projectsByCompany: clonePlainData(seed.projectsByCompany),
    projectSnapshots: clonePlainData(seed.projectSnapshots),
    shareSequence: 0,
    projectShares: [] as (ApiProjectShareListItem & {
      company_id: string;
      created_by: string;
    })[],
  };
  for (const projectId of Object.keys(state.projectSnapshots)) {
    state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
      state,
      state.projectSnapshots[projectId],
    );
  }

  return {
    async bootstrapSession() {
      const activeCompanyId = state.companies[0]?.company.id ?? null;
      const projects = activeCompanyId
        ? visibleProjectsForActor(state, activeCompanyId)
        : [];
      return {
        user: { ...state.currentUser },
        companies: [...state.companies],
        active_company_id: activeCompanyId,
        active_company_overview: activeCompanyId
          ? {
              projects,
              reports: projects
                .map((project): ApiProjectReport | undefined => {
                  const snapshot = state.projectSnapshots[project.id];
                  return snapshot ? buildProjectReport(snapshot) : undefined;
                })
                .filter((report): report is ApiProjectReport =>
                  Boolean(report),
                ),
            }
          : null,
        notification_preferences: { ...state.notificationPreferences },
      };
    },
    async updateCurrentUserProfile(_accessToken, input) {
      state.currentUser = {
        ...state.currentUser,
        display_name: input.display_name ?? undefined,
      };
      applyCurrentUserIdentity(state);
      return { ...state.currentUser };
    },
    async uploadCurrentUserAvatar(
      _accessToken,
      _input: UploadCurrentUserAvatarInput,
    ) {
      state.currentUser = {
        ...state.currentUser,
        avatar_url: demoManagerAvatarURL,
      };
      applyCurrentUserIdentity(state);
      return { ...state.currentUser };
    },
    async removeCurrentUserAvatar() {
      state.currentUser = {
        ...state.currentUser,
        avatar_url: undefined,
      };
      applyCurrentUserIdentity(state);
      return { ...state.currentUser };
    },
    async listCompanies() {
      return [...state.companies];
    },
    async listCompanyMembers(_accessToken, companyId, input) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      return buildCompanyMembersPage(
        state.companyMembersByCompany[companyId] ?? [],
        input,
      );
    },
    async listProjectCompanyMembers(_accessToken, projectId, input) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      return buildCompanyMembersPage(
        state.companyMembersByCompany[project.project.company_id] ?? [],
        input,
      );
    },
    async getNotificationPreferences() {
      return { ...state.notificationPreferences };
    },
    async sendDigest(_accessToken, companyId) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const recipientEmail = state.currentUser.email;
      if (!recipientEmail) {
        throw new KompleteFlowApiError(
          "account email is required for digest delivery",
          400,
        );
      }
      if (
        !state.notificationPreferences.email_enabled ||
        !state.notificationPreferences.project_digest_emails
      ) {
        throw new KompleteFlowApiError(
          "project digest emails are disabled",
          400,
        );
      }

      const report = {
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: (state.projectsByCompany[companyId] ?? [])
          .filter((project) => !project.archived_at)
          .map((project): ApiProjectReport | undefined => {
            const snapshot = state.projectSnapshots[project.id];
            return snapshot ? buildProjectReport(snapshot) : undefined;
          })
          .filter((project): project is ApiProjectReport => Boolean(project)),
      } satisfies ApiCompanyReport;
      const itemCount = report.project_reports.reduce(
        (total, project) => total + project.item_count,
        0,
      );
      const overdueCount = report.project_reports.reduce(
        (total, project) => total + project.overdue_count,
        0,
      );
      const completionPct =
        report.project_reports.length === 0
          ? 0
          : Math.round(
              report.project_reports.reduce(
                (total, project) => total + project.completion_pct,
                0,
              ) / report.project_reports.length,
            );
      const delivery: DigestDelivery = {
        id: `dgt_mobile_${Date.now()}`,
        company_id: companyId,
        recipient_email: recipientEmail,
        subject: `KompleteFlow digest for ${state.companies.find((company) => company.company.id === companyId)?.company.name ?? "Workspace"}`,
        status: "sent",
        project_count: report.project_reports.length,
        item_count: itemCount,
        overdue_count: overdueCount,
        completion_pct: completionPct,
        generated_at: new Date().toISOString(),
      };
      addCompanyActivity(state.companyActivityByCompany, companyId, {
        id: delivery.id,
        scope: "company",
        actor_id: state.currentUser.id,
        actor_username: state.currentUser.username,
        actor_display_name: state.currentUser.display_name,
        actor_email: state.currentUser.email,
        actor_avatar_url: state.currentUser.avatar_url,
        kind: "digest.sent",
        payload: {
          digest_id: delivery.id,
          recipient_email: recipientEmail,
          subject: delivery.subject,
          status: delivery.status,
          project_count: delivery.project_count,
          item_count: delivery.item_count,
          overdue_count: delivery.overdue_count,
          completion_pct: delivery.completion_pct,
        },
        created_at: delivery.generated_at,
      });
      return delivery;
    },
    async updateNotificationPreferences(_accessToken, input) {
      state.notificationPreferences = {
        ...state.notificationPreferences,
        ...input,
        updated_at: new Date().toISOString(),
      };
      return { ...state.notificationPreferences };
    },
    async registerPushToken() {
      return undefined;
    },
    async unregisterPushToken() {
      return undefined;
    },
    async createCompanyInvitation(_accessToken, companyId, input) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const normalizedEmail = input.email.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new KompleteFlowApiError("Email is required.", 400);
      }

      let existing = (state.companyMembersByCompany[companyId] ?? []).find(
        (member) => member.email?.toLowerCase() === normalizedEmail,
      );
      if (!existing) {
        existing = {
          company_id: companyId,
          user_id: `usr_mobile_${(state.companyMembersByCompany[companyId] ?? []).length + 1}`,
          role: input.role,
          username: normalizedEmail.split("@")[0] || normalizedEmail,
          email: normalizedEmail,
        };
      } else {
        existing = {
          ...existing,
          role: input.role,
          email: normalizedEmail,
        };
      }

      state.companyMembersByCompany[companyId] = mergeCompanyMemberView(
        state.companyMembersByCompany[companyId] ?? [],
        existing,
      );
      addCompanyActivity(state.companyActivityByCompany, companyId, {
        id: `evt_company_${(state.companyActivityByCompany[companyId] ?? []).length + 1}`,
        scope: "company",
        actor_id: state.currentUser.id,
        actor_username: state.currentUser.username,
        actor_display_name: state.currentUser.display_name,
        actor_email: state.currentUser.email,
        actor_avatar_url: state.currentUser.avatar_url,
        kind: "company.member.invited",
        payload: {
          user_id: existing.user_id,
          role: existing.role,
          email: normalizedEmail,
        },
        created_at: new Date().toISOString(),
      });

      for (const projectId of input.projectIds ?? []) {
        const project = state.projectSnapshots[projectId];
        if (!project || project.project.company_id !== companyId) {
          continue;
        }
        state.projectSnapshots[projectId] = {
          ...project,
          members: upsertProjectMemberView(project.members, {
            project_id: projectId,
            user_id: existing.user_id,
            role: "member",
            username: existing.username ?? existing.user_id,
            display_name: existing.display_name,
            email: existing.email,
            avatar_url: existing.avatar_url,
            can_update_role: false,
            can_remove: false,
            invited_by: state.currentUser.id,
            invited_via: "company_invitation",
          }),
        };
        state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
          state,
          state.projectSnapshots[projectId],
        );
        appendProjectActivity(state.projectSnapshots, projectId, {
          id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
          project_id: projectId,
          actor_id: state.currentUser.id,
          kind: "project.member.invited",
          payload: {
            user_id: existing.user_id,
            role: "member",
            email: normalizedEmail,
          },
          created_at: new Date().toISOString(),
        });
      }
    },
    async createCompanyInvitationsBulk(_accessToken, companyId, input) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }

      const normalizedEmails = input.emails
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);
      const uniqueEmails = [...new Set(normalizedEmails)];
      const validEmails: string[] = [];
      const invalidEmails: string[] = [];
      const failed: CompanyBulkInvitationFailure[] = [];
      let invitedCount = 0;
      let promotedCount = 0;
      let unchangedCount = 0;

      for (const email of uniqueEmails) {
        if (!isValidEmailAddress(email)) {
          invalidEmails.push(email);
          continue;
        }
        validEmails.push(email);
      }

      for (const email of validEmails) {
        const existingMember = (
          state.companyMembersByCompany[companyId] ?? []
        ).find((member) => member.email?.toLowerCase() === email);
        if (!existingMember) {
          invitedCount += 1;
          continue;
        }

        state.companyMembersByCompany[companyId] = mergeCompanyMemberView(
          state.companyMembersByCompany[companyId] ?? [],
          {
            ...existingMember,
            role: input.role,
          },
        );
        if (existingMember.role === input.role) {
          unchangedCount += 1;
        } else {
          promotedCount += 1;
        }

        for (const projectId of input.projectIds ?? []) {
          const project = state.projectSnapshots[projectId];
          if (!project || project.project.company_id !== companyId) {
            continue;
          }
          state.projectSnapshots[projectId] = {
            ...project,
            members: upsertProjectMemberView(project.members, {
              project_id: projectId,
              user_id: existingMember.user_id,
              role: "member",
              username: existingMember.username ?? existingMember.user_id,
              display_name: existingMember.display_name,
              email: existingMember.email,
              avatar_url: existingMember.avatar_url,
              can_update_role: false,
              can_remove: false,
              invited_by: state.currentUser.id,
              invited_via: "company_bulk_invitation",
            }),
          };
          state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
            state,
            state.projectSnapshots[projectId],
          );
        }
      }

      addCompanyActivity(state.companyActivityByCompany, companyId, {
        id: `evt_company_bulk_${(state.companyActivityByCompany[companyId] ?? []).length + 1}`,
        scope: "company",
        actor_id: state.currentUser.id,
        actor_username: state.currentUser.username,
        actor_display_name: state.currentUser.display_name,
        actor_email: state.currentUser.email,
        actor_avatar_url: state.currentUser.avatar_url,
        kind: "company.invitation.bulk_created",
        payload: {
          submitted_count: input.emails.length,
          invited_count: invitedCount,
          promoted_count: promotedCount,
          unchanged_count: unchangedCount,
          invalid_count: invalidEmails.length,
        },
        created_at: new Date().toISOString(),
      });

      return {
        submitted_count: input.emails.length,
        unique_count: uniqueEmails.length,
        invited_count: invitedCount,
        promoted_count: promotedCount,
        unchanged_count: unchangedCount,
        invalid_count: invalidEmails.length,
        failed_count: failed.length,
        invalid_emails: invalidEmails,
        failed,
      } satisfies CompanyBulkInvitationSummary;
    },
    async updateCompanyMemberRole(_accessToken, companyId, userId, role) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const memberships = state.companyMembersByCompany[companyId] ?? [];
      const targetMember = memberships.find(
        (member) => member.user_id === userId,
      );
      const adminCount = memberships.filter(
        (member) => member.role === "admin",
      ).length;

      if (
        targetMember?.role === "admin" &&
        role !== "admin" &&
        adminCount <= 1
      ) {
        throw new KompleteFlowApiError(
          "This workspace must always keep at least one admin.",
          409,
        );
      }

      state.companyMembersByCompany[companyId] = (
        state.companyMembersByCompany[companyId] ?? []
      ).map((member) =>
        member.user_id === userId ? { ...member, role } : member,
      );
      for (const [projectId, project] of Object.entries(
        state.projectSnapshots,
      )) {
        if (project.project.company_id !== companyId) {
          continue;
        }
        state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
          state,
          project,
        );
      }
      addCompanyActivity(state.companyActivityByCompany, companyId, {
        id: `evt_company_${(state.companyActivityByCompany[companyId] ?? []).length + 1}`,
        scope: "company",
        actor_id: state.currentUser.id,
        actor_username: state.currentUser.username,
        actor_display_name: state.currentUser.display_name,
        actor_email: state.currentUser.email,
        actor_avatar_url: state.currentUser.avatar_url,
        kind: "company.member.role.updated",
        payload: { user_id: userId, role },
        created_at: new Date().toISOString(),
      });
    },
    async listProjects(_accessToken, companyId, options) {
      return visibleProjectsForActor(
        state,
        companyId,
        Boolean(options?.archived),
      );
    },
    async createProject(_accessToken, input) {
      if (currentActorCompanyRole(state, input.companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const ownerUserId = input.ownerUserId ?? state.currentUser.id;
      const ownerMember = findCompanyMember(
        state.companyMembersByCompany,
        input.companyId,
        ownerUserId,
      );
      if (!ownerMember) {
        throw new KompleteFlowApiError("Owner must be a company member.", 400);
      }
      const project: ApiProject = {
        id: `prj_mobile_${(state.projectsByCompany[input.companyId] ?? []).length + 1}`,
        company_id: input.companyId,
        name: input.name.trim(),
        key_prefix: input.keyPrefix.trim().toUpperCase(),
        description: input.description.trim(),
        archived_at: null,
      };
      state.projectsByCompany[input.companyId] = [
        project,
        ...(state.projectsByCompany[input.companyId] ?? []),
      ];
      state.projectSnapshots[project.id] = {
        project,
        members: [
          {
            project_id: project.id,
            user_id: ownerMember.user_id,
            role: "owner",
            username: ownerMember.username ?? ownerMember.user_id,
            display_name: ownerMember.display_name,
            email: ownerMember.email,
            avatar_url: ownerMember.avatar_url,
            can_update_role: false,
            can_remove: false,
            invited_by: state.currentUser.id,
            invited_via: "company_admin",
          },
        ],
        stages: defaultMockStages(project.id),
        items: [],
        attachments: [],
        comments: [],
        activity_events: [
          {
            id: "evt_mobile_1",
            project_id: project.id,
            actor_id: state.currentUser.id,
            kind: "project.created",
            payload: { project_id: project.id },
            created_at: new Date().toISOString(),
          },
        ],
      };
      state.projectSnapshots[project.id] = decorateProjectSnapshotForActor(
        state,
        state.projectSnapshots[project.id],
      );
      return project;
    },
    async updateProject(_accessToken, projectId, input) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const snapshot = requireProject(state.projectSnapshots, projectId);
      const current = snapshot.project;
      const nextProject = {
        ...current,
        ...(input.name !== undefined
          ? { name: String(input.name ?? "").trim() }
          : {}),
        ...(input.archived !== undefined
          ? {
              archived_at: input.archived
                ? (current.archived_at ?? new Date().toISOString())
                : null,
            }
          : {}),
      };
      if (!nextProject.name) {
        throw new KompleteFlowApiError("Project name is required.", 400);
      }
      state.projectSnapshots[projectId] = {
        ...snapshot,
        project: nextProject,
      };
      const companyProjects = state.projectsByCompany[current.company_id] ?? [];
      state.projectsByCompany[current.company_id] = companyProjects.map(
        (project) => (project.id === projectId ? nextProject : project),
      );
      return nextProject;
    },
    async deleteProject(_accessToken, projectId) {
      const snapshot = requireProject(state.projectSnapshots, projectId);
      const actorProjectRole = currentActorProjectRole(state, projectId);
      const actorCompanyRole = currentActorCompanyRole(
        state,
        snapshot.project.company_id,
      );
      if (actorCompanyRole !== "admin" && actorProjectRole !== "owner") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      state.projectsByCompany[snapshot.project.company_id] = (
        state.projectsByCompany[snapshot.project.company_id] ?? []
      ).filter((project) => project.id !== projectId);
      delete state.projectSnapshots[projectId];
      state.projectShares = state.projectShares.filter(
        (share) => share.project_id !== projectId,
      );
    },
    async createProjectShare(_accessToken, projectId, input) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const expiresAt = resolveShareExpiry(input.expiry);

      state.shareSequence += 1;
      const grant = {
        id: `shr_mobile_${state.shareSequence}`,
        token: `project_share_mobile_${state.shareSequence}`,
        target_type: "project",
        target_id: projectId,
        project_id: projectId,
        include_description: input.includeDescription,
        expires_at: expiresAt,
        created_by: state.currentUser.id,
        created_at: new Date().toISOString(),
      } satisfies ApiShareGrant;
      state.projectShares = [
        {
          id: grant.id,
          token: grant.token,
          project_id: projectId,
          project_name: project.project.name,
          include_description: grant.include_description,
          expires_at: grant.expires_at,
          created_at: grant.created_at,
          company_id: project.project.company_id,
          created_by: state.currentUser.id,
        },
        ...state.projectShares,
      ];
      appendProjectActivity(state.projectSnapshots, projectId, {
        id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
        project_id: projectId,
        actor_id: state.currentUser.id,
        kind: "share.created",
        payload: {
          target_type: "project",
          target_id: projectId,
          include_description: input.includeDescription,
          expiry: input.expiry,
        },
        created_at: new Date().toISOString(),
      });
      return grant;
    },
    async listMyProjectShares(_accessToken, companyId) {
      const now = Date.now();
      const visibleProjectIDs = new Set(
        visibleProjectsForActor(state, companyId).map((project) => project.id),
      );
      return state.projectShares
        .filter(
          (share) =>
            share.company_id === companyId &&
            share.created_by === state.currentUser.id &&
            visibleProjectIDs.has(share.project_id) &&
            (!share.expires_at || new Date(share.expires_at).getTime() > now),
        )
        .sort(
          (left, right) =>
            new Date(right.created_at).getTime() -
            new Date(left.created_at).getTime(),
        )
        .map(
          ({ company_id: _companyId, created_by: _createdBy, ...share }) => ({
            ...share,
          }),
        );
    },
    async deleteProjectShare(_accessToken, companyId, shareId) {
      const share = state.projectShares.find((entry) => entry.id === shareId);
      if (!share) {
        throw new KompleteFlowApiError("Not found", 404);
      }
      const companyRole = currentActorCompanyRole(state, companyId);
      if (
        share.company_id !== companyId ||
        companyRole === null ||
        (share.created_by !== state.currentUser.id &&
          !canManageProject(state, share.project_id))
      ) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      state.projectShares = state.projectShares.filter(
        (entry) => entry.id !== shareId,
      );
      appendProjectActivity(state.projectSnapshots, share.project_id, {
        id: `evt_mobile_${state.projectSnapshots[share.project_id].activity_events.length + 1}`,
        project_id: share.project_id,
        actor_id: state.currentUser.id,
        kind: "share.revoked",
        payload: {
          share_id: share.id,
          target_type: "project",
          target_id: share.project_id,
        },
        created_at: new Date().toISOString(),
      });
    },
    async getProject(_accessToken, projectId) {
      const project = state.projectSnapshots[projectId];
      if (!project) {
        throw new KompleteFlowApiError("Project not found.", 404);
      }
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      return clonePlainData(decorateProjectSnapshotForActor(state, project));
    },
    async getAudit(_accessToken, companyId) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      return buildCompanyAudit(
        state.companyActivityByCompany,
        state.companyMembersByCompany,
        state.projectsByCompany,
        state.projectSnapshots,
        companyId,
      );
    },
    async getOperations(_accessToken, companyId) {
      if (currentActorCompanyRole(state, companyId) !== "admin") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      return buildCompanyOperations(
        state.companyActivityByCompany,
        state.companyMembersByCompany,
        state.projectsByCompany,
        state.projectSnapshots,
        companyId,
      );
    },
    async addProjectMember(_accessToken, projectId, userId, role) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      if (role === "owner") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const companyMember = findCompanyMember(
        state.companyMembersByCompany,
        project.project.company_id,
        userId,
      );
      if (!companyMember) {
        throw new KompleteFlowApiError("Company member not found.", 404);
      }

      state.projectSnapshots[projectId] = {
        ...project,
        members: upsertProjectMemberView(project.members, {
          project_id: projectId,
          user_id: companyMember.user_id,
          role,
          username: companyMember.username ?? companyMember.user_id,
          display_name: companyMember.display_name,
          email: companyMember.email,
          avatar_url: companyMember.avatar_url,
          can_update_role: false,
          can_remove: false,
          invited_by: state.currentUser.id,
          invited_via: "project",
        }),
      };
      state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
        state,
        state.projectSnapshots[projectId],
      );
      appendProjectActivity(state.projectSnapshots, projectId, {
        id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
        project_id: projectId,
        actor_id: state.currentUser.id,
        kind: project.members.some((member) => member.user_id === userId)
          ? "project.member.role.updated"
          : "project.member.added",
        payload: { user_id: userId, role },
        created_at: new Date().toISOString(),
      });
    },
    async updateProjectMemberRole(_accessToken, projectId, userId, role) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      if (role === "owner") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const member = project.members.find(
        (candidate) => candidate.user_id === userId,
      );
      if (!member) {
        throw new KompleteFlowApiError("Not found", 404);
      }
      const permissions = projectMemberMutationPermission(
        state,
        project,
        userId,
      );
      if (!permissions.can_update_role) {
        throw projectMemberMutationError(permissions.guard_reason);
      }
      if (member.role === role) {
        return;
      }
      state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
        state,
        {
          ...project,
          members: project.members.map((candidate) =>
            candidate.user_id === userId
              ? {
                  ...candidate,
                  role,
                  invited_by: state.currentUser.id,
                  invited_via: "project_role_update",
                }
              : candidate,
          ),
        },
      );
      appendProjectActivity(state.projectSnapshots, projectId, {
        id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
        project_id: projectId,
        actor_id: state.currentUser.id,
        kind: "project.member.role.updated",
        payload: { user_id: userId, role },
        created_at: new Date().toISOString(),
      });
    },
    async createProjectInvitation(_accessToken, projectId, input) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      if (input.role === "owner") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const normalizedEmail = input.email.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new KompleteFlowApiError("Email is required.", 400);
      }

      let companyMember = (
        state.companyMembersByCompany[project.project.company_id] ?? []
      ).find((member) => member.email?.toLowerCase() === normalizedEmail);

      if (!companyMember) {
        companyMember = {
          company_id: project.project.company_id,
          user_id: `usr_mobile_${(state.companyMembersByCompany[project.project.company_id] ?? []).length + 1}`,
          role: "user",
          username: normalizedEmail.split("@")[0] || normalizedEmail,
          email: normalizedEmail,
        };
        state.companyMembersByCompany[project.project.company_id] =
          mergeCompanyMemberView(
            state.companyMembersByCompany[project.project.company_id] ?? [],
            companyMember,
          );
      }

      state.projectSnapshots[projectId] = {
        ...project,
        members: upsertProjectMemberView(project.members, {
          project_id: projectId,
          user_id: companyMember.user_id,
          role: input.role,
          username: companyMember.username ?? companyMember.user_id,
          display_name: companyMember.display_name,
          email: companyMember.email,
          avatar_url: companyMember.avatar_url,
          can_update_role: false,
          can_remove: false,
          invited_by: state.currentUser.id,
          invited_via: "project_invitation",
        }),
      };
      state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
        state,
        state.projectSnapshots[projectId],
      );
      appendProjectActivity(state.projectSnapshots, projectId, {
        id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
        project_id: projectId,
        actor_id: state.currentUser.id,
        kind: "project.member.invited",
        payload: {
          user_id: companyMember.user_id,
          role: input.role,
          email: normalizedEmail,
        },
        created_at: new Date().toISOString(),
      });
    },
    async removeProjectMember(_accessToken, projectId, userId) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const member = project.members.find(
        (candidate) => candidate.user_id === userId,
      );
      if (!member) {
        throw new KompleteFlowApiError("Not found", 404);
      }
      const permissions = projectMemberMutationPermission(
        state,
        project,
        userId,
      );
      if (!permissions.can_remove) {
        throw projectMemberMutationError(permissions.guard_reason);
      }
      state.projectSnapshots[projectId] = {
        ...project,
        members: project.members.filter((member) => member.user_id !== userId),
      };
      state.projectSnapshots[projectId] = decorateProjectSnapshotForActor(
        state,
        state.projectSnapshots[projectId],
      );
      appendProjectActivity(state.projectSnapshots, projectId, {
        id: `evt_mobile_${state.projectSnapshots[projectId].activity_events.length + 1}`,
        project_id: projectId,
        actor_id: state.currentUser.id,
        kind: "project.member.removed",
        payload: { user_id: userId },
        created_at: new Date().toISOString(),
      });
    },
    async updateStages(_accessToken, projectId, stages) {
      if (!canManageProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      if (stages.length === 0) {
        throw new KompleteFlowApiError(
          "Project must have at least one stage.",
          400,
        );
      }

      const nextStages = stages
        .map((stage, index) => {
          const name = stage.name.trim();
          if (!name) {
            throw new KompleteFlowApiError("Stage name is required.", 400);
          }

          return {
            id: stage.id ?? `stg_mobile_${index + 1}`,
            project_id: projectId,
            name,
            order: index,
            category: assertStageCategory(stage.category),
            wip_limit: stage.wip_limit ?? null,
          } satisfies ApiStage;
        })
        .sort((left, right) => left.order - right.order)
        .map((stage, index) => ({ ...stage, order: index }));

      const nextStageIDs = new Set(nextStages.map((stage) => stage.id));
      if (project.items.some((item) => !nextStageIDs.has(item.stage_id))) {
        throw new KompleteFlowApiError(
          "Stages in use by work items cannot be removed.",
          409,
        );
      }

      const nextItems = project.items.map((item) => ({
        ...item,
        progress: calculateStageProgress(nextStages, item.stage_id),
      }));

      state.projectSnapshots[projectId] = {
        ...project,
        stages: nextStages,
        items: nextItems,
      };

      return nextStages;
    },
    async createItem(_accessToken, projectId, title) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const firstStage = [...project.stages].sort(
        (left, right) => left.order - right.order,
      )[0];
      if (!firstStage) {
        throw new KompleteFlowApiError("Project has no stages.", 400);
      }

      const nextItem: ApiWorkItem = {
        id: `itm_mobile_${project.items.length + 1}`,
        project_id: project.project.id,
        key: nextItemKey(project.project, project.items),
        title: title.trim(),
        description_json: '{"type":"doc","content":[]}',
        description_text: "",
        creator_user_id: state.currentUser.id,
        stage_id: firstStage.id,
        priority: "medium",
        labels: [],
        estimate_points: undefined,
        blocked: false,
        blocked_reason: "",
        sort_order: nextWorkItemSortOrder(project.items, firstStage.id),
        archived_at: undefined,
        progress: 0,
      };

      state.projectSnapshots[projectId] = {
        ...project,
        items: [nextItem, ...project.items],
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: nextItem.id,
            kind: "item.created",
            payload: { item_id: nextItem.id, title: nextItem.title },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      return nextItem;
    },
    async updateItem(
      _accessToken,
      projectId,
      itemId,
      input: UpdateWorkItemInput,
    ) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const existingItem = project.items.find((item) => item.id === itemId);
      if (!existingItem) {
        throw new KompleteFlowApiError("Item not found.", 404);
      }

      let nextAssignee =
        input.assignee_user_id === undefined
          ? existingItem.assignee_user_id
          : (input.assignee_user_id ?? undefined);
      let nextAssigneeDisplayName =
        input.assignee_display_name === undefined
          ? existingItem.assignee_display_name
          : input.assignee_display_name?.trim() || undefined;

      if (
        input.assignee_user_id !== undefined &&
        input.assignee_display_name !== undefined &&
        nextAssignee &&
        nextAssigneeDisplayName
      ) {
        throw new KompleteFlowApiError(
          "Assignee cannot be both a teammate and display-only name.",
          400,
        );
      }
      if (input.assignee_user_id !== undefined && nextAssignee) {
        nextAssigneeDisplayName = undefined;
      }
      if (
        input.assignee_user_id !== undefined &&
        !nextAssignee &&
        input.assignee_display_name === undefined
      ) {
        nextAssigneeDisplayName = undefined;
      }
      if (
        input.assignee_display_name !== undefined &&
        nextAssigneeDisplayName
      ) {
        nextAssignee = undefined;
      }
      if (nextAssignee) {
        const projectMember = project.members.find(
          (member) => member.user_id === nextAssignee,
        );
        if (!projectMember) {
          throw new KompleteFlowApiError(
            "Assignee must be a project member.",
            400,
          );
        }
      }

      const nextStartTime =
        input.start_time === undefined
          ? existingItem.start_time
          : (input.start_time ?? undefined);
      const nextEndTime =
        input.end_time === undefined
          ? existingItem.end_time
          : (input.end_time ?? undefined);
      if (
        nextStartTime &&
        nextEndTime &&
        new Date(nextEndTime).getTime() < new Date(nextStartTime).getTime()
      ) {
        throw new KompleteFlowApiError(
          "End time must be after start time.",
          400,
        );
      }

      const nextStageID = input.stage_id ?? existingItem.stage_id;
      const targetStage = project.stages.find(
        (candidate) => candidate.id === nextStageID,
      );
      if (!targetStage) {
        throw new KompleteFlowApiError("Stage not found.", 404);
      }

      const stagesByOrder = [...project.stages].sort(
        (left, right) => left.order - right.order,
      );
      const progress = calculateStageProgress(stagesByOrder, nextStageID);
      const nextBlocked =
        input.blocked === undefined || input.blocked === null
          ? existingItem.blocked
          : input.blocked;
      const nextBlockedReason =
        input.blocked_reason === undefined
          ? existingItem.blocked_reason
          : (input.blocked_reason ?? "");
      const nextEstimatePoints =
        input.estimate_points === undefined
          ? (existingItem.estimate_points ?? undefined)
          : (input.estimate_points ?? undefined);
      if (
        nextEstimatePoints !== undefined &&
        (!Number.isInteger(nextEstimatePoints) || nextEstimatePoints <= 0)
      ) {
        throw new KompleteFlowApiError(
          "Story points must be a positive whole number.",
          400,
        );
      }
      const nextArchivedAt =
        input.archived === undefined || input.archived === null
          ? existingItem.archived_at
          : input.archived
            ? (existingItem.archived_at ?? new Date().toISOString())
            : undefined;

      const nextItem: ApiWorkItem = {
        ...existingItem,
        title: input.title?.trim() || existingItem.title,
        description_text:
          input.description_text?.trim() ?? existingItem.description_text,
        description_json:
          input.description_json?.trim() ?? existingItem.description_json,
        assignee_user_id: nextAssignee,
        assignee_display_name: nextAssigneeDisplayName,
        start_time: nextStartTime,
        end_time: nextEndTime,
        priority: input.priority?.trim() || existingItem.priority,
        labels:
          input.labels === undefined
            ? existingItem.labels
            : Array.from(
                new Set(
                  input.labels.map((label) => label.trim()).filter(Boolean),
                ),
              ),
        estimate_points: nextEstimatePoints,
        blocked: nextBlocked,
        blocked_reason: nextBlocked ? nextBlockedReason.trim() : "",
        archived_at: nextArchivedAt,
        stage_id: nextStageID,
        progress,
      };

      state.projectSnapshots[projectId] = {
        ...project,
        items: project.items.map((item) =>
          item.id === itemId ? nextItem : item,
        ),
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: itemId,
            kind: "item.updated",
            payload: { item_id: itemId },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      return nextItem;
    },
    async duplicateItem(_accessToken, projectId, itemId) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const existingItem = project.items.find((item) => item.id === itemId);
      if (!existingItem) {
        throw new KompleteFlowApiError("Item not found.", 404);
      }

      const stagesByOrder = [...project.stages].sort(
        (left, right) => left.order - right.order,
      );
      const trimmedTitle = existingItem.title.trim();
      const nextItem: ApiWorkItem = {
        ...existingItem,
        id: `itm_mobile_${project.items.length + 1}`,
        key: nextItemKey(project.project, project.items),
        title: trimmedTitle ? `Copy of ${trimmedTitle}` : "Copy",
        creator_user_id: state.currentUser.id,
        progress: calculateStageProgress(stagesByOrder, existingItem.stage_id),
        sort_order: nextWorkItemSortOrder(project.items, existingItem.stage_id),
        archived_at: undefined,
      };

      state.projectSnapshots[projectId] = {
        ...project,
        items: [nextItem, ...project.items],
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: nextItem.id,
            kind: "item.created",
            payload: {
              item_id: nextItem.id,
              source_item_id: existingItem.id,
              title: nextItem.title,
            },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      return nextItem;
    },
    async deleteItem(_accessToken, projectId, itemId) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      if (!project.items.some((item) => item.id === itemId)) {
        throw new KompleteFlowApiError("Item not found.", 404);
      }

      state.projectSnapshots[projectId] = {
        ...project,
        items: project.items.filter((item) => item.id !== itemId),
        attachments: project.attachments.filter(
          (attachment) => attachment.work_item_id !== itemId,
        ),
        comments: project.comments.filter(
          (comment) => comment.work_item_id !== itemId,
        ),
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            kind: "item.deleted",
            payload: { item_id: itemId },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events.filter(
            (event) => event.work_item_id !== itemId,
          ),
        ],
      };
    },
    async uploadAttachment(
      _accessToken,
      projectId,
      itemId,
      input: UploadAttachmentInput,
    ) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const item = project.items.find((candidate) => candidate.id === itemId);
      if (!item) {
        throw new KompleteFlowApiError("Item not found.", 404);
      }

      const attachment: ApiAttachment = {
        id: `att_mobile_${project.attachments.length + 1}`,
        project_id: projectId,
        work_item_id: itemId,
        file_name: input.file_name.trim(),
        content_type: input.content_type || "application/octet-stream",
        size_bytes: input.size_bytes,
        source: input.source ?? "direct",
        uploaded_by: state.currentUser.id,
        created_at: new Date().toISOString(),
        download_url: demoDownloadURLForUpload(input),
      };

      state.projectSnapshots[projectId] = {
        ...project,
        attachments: [attachment, ...project.attachments],
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: itemId,
            kind: "attachment.uploaded",
            payload: {
              attachment_id: attachment.id,
              file_name: attachment.file_name,
            },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      return attachment;
    },
    async deleteAttachment(_accessToken, projectId, itemId, attachmentId) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const attachment = project.attachments.find(
        (candidate) =>
          candidate.id === attachmentId && candidate.work_item_id === itemId,
      );
      if (!attachment) {
        throw new KompleteFlowApiError("Attachment not found.", 404);
      }
      if (attachment.source !== "direct") {
        throw new KompleteFlowApiError("Forbidden", 403);
      }

      state.projectSnapshots[projectId] = {
        ...project,
        attachments: project.attachments.filter(
          (candidate) => candidate.id !== attachmentId,
        ),
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: itemId,
            kind: "attachment.deleted",
            payload: {
              attachment_id: attachment.id,
              file_name: attachment.file_name,
            },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };
    },
    async moveItem(_accessToken, projectId, itemId, stageId, beforeItemId) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const targetStage = project.stages.find(
        (candidate) => candidate.id === stageId,
      );
      if (!targetStage) {
        throw new KompleteFlowApiError("Stage not found.", 404);
      }

      const stagesByOrder = [...project.stages].sort(
        (left, right) => left.order - right.order,
      );
      const progress = calculateStageProgress(stagesByOrder, stageId);

      let movedItem: ApiWorkItem | null = null;
      const reorderedItems = reorderProjectItemsForMove(
        project.items,
        itemId,
        stageId,
        beforeItemId,
        progress,
      );
      if (!reorderedItems) {
        throw new KompleteFlowApiError("Invalid card order.", 400);
      }
      movedItem = reorderedItems.find((item) => item.id === itemId) ?? null;
      state.projectSnapshots[projectId] = {
        ...project,
        items: reorderedItems,
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: itemId,
            kind: "item.moved",
            payload: { stage_id: stageId },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      if (!movedItem) {
        throw new KompleteFlowApiError("Item not found.", 404);
      }
      return movedItem;
    },
    async addComment(_accessToken, projectId, itemId, body) {
      if (!canAccessProject(state, projectId)) {
        throw new KompleteFlowApiError("Forbidden", 403);
      }
      const project = requireProject(state.projectSnapshots, projectId);
      const comment: ApiComment = {
        id: `cmt_mobile_${project.comments.length + 1}`,
        project_id: projectId,
        work_item_id: itemId,
        author_id: state.currentUser.id,
        body: body.trim(),
        created_at: new Date().toISOString(),
      };

      state.projectSnapshots[projectId] = {
        ...project,
        comments: [comment, ...project.comments],
        activity_events: [
          {
            id: `evt_mobile_${project.activity_events.length + 1}`,
            project_id: project.project.id,
            actor_id: state.currentUser.id,
            work_item_id: itemId,
            kind: "comment.created",
            payload: { comment_id: comment.id },
            created_at: new Date().toISOString(),
          },
          ...project.activity_events,
        ],
      };

      return comment;
    },
    async getReport(_accessToken, companyId) {
      const projects = visibleProjectsForActor(state, companyId);
      return {
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: projects
          .map((project): ApiProjectReport | undefined => {
            const snapshot = state.projectSnapshots[project.id];
            return snapshot ? buildProjectReport(snapshot) : undefined;
          })
          .filter((report): report is ApiProjectReport => Boolean(report)),
      } satisfies ApiCompanyReport;
    },
    subscribeProject(_projectId, _getAccessToken, _listener) {
      return () => undefined;
    },
  };
}

function createDefaultNotificationPreferences(
  userID: string,
): NotificationPreferences {
  return {
    user_id: userID,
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
  };
}

function requireProject(
  projects: Record<string, ProjectSnapshotModel>,
  projectId: string,
) {
  const project = projects[projectId];
  if (!project) {
    throw new KompleteFlowApiError("Project not found.", 404);
  }
  return project;
}

function findCompanyMember(
  companyMembersByCompany: Record<string, CompanyMemberView[]>,
  companyId: string,
  userId: string,
) {
  return (companyMembersByCompany[companyId] ?? []).find(
    (member) => member.user_id === userId,
  );
}

function mergeCompanyMemberView(
  members: CompanyMemberView[],
  nextMember: CompanyMemberView,
) {
  return [
    ...members.filter((member) => member.user_id !== nextMember.user_id),
    nextMember,
  ];
}

function buildCompanyMembersPage(
  members: CompanyMemberView[],
  input?: {
    limit?: number;
    offset?: number;
    query?: string;
  },
): CompanyMembersPage {
  const normalizedQuery = input?.query?.trim().toLowerCase() ?? "";
  const filteredMembers = [...members]
    .filter((member) => {
      if (!normalizedQuery) {
        return true;
      }
      return [
        member.email,
        member.username,
        member.display_name,
        member.user_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery);
    })
    .sort((left, right) => {
      const leftLabel = left.email ?? left.username ?? left.user_id;
      const rightLabel = right.email ?? right.username ?? right.user_id;
      return leftLabel.localeCompare(rightLabel);
    });
  const limit = input?.limit && input.limit > 0 ? input.limit : 50;
  const offset = input?.offset && input.offset > 0 ? input.offset : 0;
  const pageMembers = filteredMembers.slice(offset, offset + limit);
  const nextOffset =
    offset + limit < filteredMembers.length ? offset + limit : undefined;

  return {
    members: pageMembers,
    total_count: filteredMembers.length,
    limit,
    offset,
    next_offset: nextOffset,
  };
}

function isValidEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function upsertProjectMemberView(
  projectMembers: ProjectSnapshotModel["members"],
  nextMember: ProjectSnapshotModel["members"][number],
) {
  return [
    ...projectMembers.filter((member) => member.user_id !== nextMember.user_id),
    nextMember,
  ];
}

function decorateProjectSnapshotForActor(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  snapshot: ProjectSnapshotModel,
): ProjectSnapshotModel {
  const permissionsByUserID = projectMemberPermissions(state, snapshot);
  const companyRolesByUserID = new Map(
    (state.companyMembersByCompany[snapshot.project.company_id] ?? []).map(
      (member) => [member.user_id, member.role] as const,
    ),
  );
  return {
    ...snapshot,
    members: snapshot.members.map((member) => {
      const permission = permissionsByUserID.get(member.user_id);
      return {
        ...member,
        company_role: companyRolesByUserID.get(member.user_id),
        can_update_role: permission?.can_update_role ?? false,
        can_remove: permission?.can_remove ?? false,
        guard_reason: permission?.guard_reason,
      };
    }),
  };
}

function projectMemberPermissions(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  snapshot: ProjectSnapshotModel,
) {
  const permissions = new Map<
    string,
    {
      can_update_role: boolean;
      can_remove: boolean;
      guard_reason?: ProjectMemberGuardReason;
    }
  >();
  if (!canManageProject(state, snapshot.project.id)) {
    return permissions;
  }

  for (const member of snapshot.members) {
    let guardReason: ProjectMemberGuardReason | undefined;
    if (member.user_id === state.currentUser.id) {
      guardReason = "self";
    } else if (member.role === "owner") {
      guardReason = "owner";
    }
    permissions.set(member.user_id, {
      can_update_role: guardReason === undefined,
      can_remove: guardReason === undefined,
      guard_reason: guardReason,
    });
  }
  return permissions;
}

function projectMemberMutationPermission(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  snapshot: ProjectSnapshotModel,
  userId: string,
) {
  return (
    projectMemberPermissions(state, snapshot).get(userId) ?? {
      can_update_role: false,
      can_remove: false,
    }
  );
}

function projectMemberMutationError(reason?: ProjectMemberGuardReason) {
  if (reason === "self") {
    return new KompleteFlowApiError(
      "You can’t change your own project role here.",
      403,
    );
  }
  if (reason === "owner") {
    return new KompleteFlowApiError(
      "You can’t change the project owner here.",
      403,
    );
  }
  return new KompleteFlowApiError("Forbidden", 403);
}

function currentActorCompanyRole(
  state: {
    companies: { company: ApiCompany; role: CompanyRole }[];
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    currentUser: { id: string };
  },
  companyId: string,
) {
  return (
    state.companies.find((company) => company.company.id === companyId)?.role ??
    findCompanyMember(
      state.companyMembersByCompany,
      companyId,
      state.currentUser.id,
    )?.role ??
    null
  );
}

function currentActorProjectRole(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  projectId: string,
) {
  const project = state.projectSnapshots[projectId];
  if (!project) {
    return null;
  }
  return (
    project.members.find((member) => member.user_id === state.currentUser.id)
      ?.role ?? null
  );
}

function visibleProjectsForActor(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectsByCompany: Record<string, ApiProject[]>;
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  companyId: string,
  archived = false,
) {
  const projects = [...(state.projectsByCompany[companyId] ?? [])].filter(
    (project) => Boolean(project.archived_at) === archived,
  );
  const withViewerRole = (project: ApiProject): ApiProject => {
    const viewerRole = currentActorProjectRole(state, project.id);
    return viewerRole ? { ...project, viewer_role: viewerRole } : project;
  };
  if (currentActorCompanyRole(state, companyId) === "admin") {
    return projects.map(withViewerRole);
  }
  return projects
    .filter((project) => canAccessProject(state, project.id))
    .map(withViewerRole);
}

function canAccessProject(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  projectId: string,
) {
  const project = state.projectSnapshots[projectId];
  if (!project) {
    return false;
  }
  if (currentActorCompanyRole(state, project.project.company_id) === "admin") {
    return true;
  }
  return currentActorProjectRole(state, projectId) !== null;
}

function canManageProject(
  state: {
    companyMembersByCompany: Record<string, CompanyMemberView[]>;
    companies: { company: ApiCompany; role: CompanyRole }[];
    currentUser: { id: string };
    projectSnapshots: Record<string, ProjectSnapshotModel>;
  },
  projectId: string,
) {
  const project = state.projectSnapshots[projectId];
  if (!project) {
    return false;
  }
  if (currentActorCompanyRole(state, project.project.company_id) === "admin") {
    return true;
  }
  const projectRole = currentActorProjectRole(state, projectId);
  return projectRole === "owner" || projectRole === "manager";
}

function applyCurrentUserIdentity(state: {
  currentUser: {
    id: string;
    username: string;
    display_name?: string;
    email?: string;
    avatar_url?: string;
  };
  companyMembersByCompany: Record<string, CompanyMemberView[]>;
  companyActivityByCompany: Record<string, ApiAuditEventView[]>;
  projectSnapshots: Record<string, ProjectSnapshotModel>;
}) {
  for (const companyId of Object.keys(state.companyMembersByCompany)) {
    state.companyMembersByCompany[companyId] = (
      state.companyMembersByCompany[companyId] ?? []
    ).map((member) =>
      member.user_id === state.currentUser.id
        ? {
            ...member,
            username: state.currentUser.username,
            display_name: state.currentUser.display_name,
            email: state.currentUser.email,
            avatar_url: state.currentUser.avatar_url,
          }
        : member,
    );
  }

  for (const companyId of Object.keys(state.companyActivityByCompany)) {
    state.companyActivityByCompany[companyId] = (
      state.companyActivityByCompany[companyId] ?? []
    ).map((event) =>
      event.actor_id === state.currentUser.id
        ? {
            ...event,
            actor_username: state.currentUser.username,
            actor_display_name: state.currentUser.display_name,
            actor_email: state.currentUser.email,
            actor_avatar_url: state.currentUser.avatar_url,
          }
        : event,
    );
  }

  for (const projectId of Object.keys(state.projectSnapshots)) {
    const project = state.projectSnapshots[projectId];
    state.projectSnapshots[projectId] = {
      ...project,
      members: project.members.map((member) =>
        member.user_id === state.currentUser.id
          ? {
              ...member,
              username: state.currentUser.username,
              display_name: state.currentUser.display_name,
              email: state.currentUser.email,
              avatar_url: state.currentUser.avatar_url,
            }
          : member,
      ),
    };
  }
}

function addCompanyActivity(
  companyActivityByCompany: Record<string, ApiAuditEventView[]>,
  companyId: string,
  event: ApiAuditEventView,
) {
  companyActivityByCompany[companyId] = [
    event,
    ...(companyActivityByCompany[companyId] ?? []),
  ];
}

function appendProjectActivity(
  projects: Record<string, ProjectSnapshotModel>,
  projectId: string,
  event: ProjectSnapshotModel["activity_events"][number],
) {
  const project = requireProject(projects, projectId);
  projects[projectId] = {
    ...project,
    activity_events: [event, ...project.activity_events],
  };
}

function buildAuditEventView(
  companyMembersByCompany: Record<string, CompanyMemberView[]>,
  projectsByCompany: Record<string, ApiProject[]>,
  companyId: string,
  event: ProjectSnapshotModel["activity_events"][number],
): ApiAuditEventView {
  const actor = findCompanyMember(
    companyMembersByCompany,
    companyId,
    event.actor_id,
  );
  const project = (projectsByCompany[companyId] ?? []).find(
    (candidate) => candidate.id === event.project_id,
  );
  return {
    id: event.id,
    scope: "project",
    project_id: event.project_id,
    project_name: project?.name,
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
}

function buildCompanyAudit(
  companyActivityByCompany: Record<string, ApiAuditEventView[]>,
  companyMembersByCompany: Record<string, CompanyMemberView[]>,
  projectsByCompany: Record<string, ApiProject[]>,
  projectSnapshots: Record<string, ProjectSnapshotModel>,
  companyId: string,
): ApiCompanyAudit {
  const companyEvents = [...(companyActivityByCompany[companyId] ?? [])];
  const projectEvents = (projectsByCompany[companyId] ?? []).flatMap(
    (project) =>
      (projectSnapshots[project.id]?.activity_events ?? []).map((event) =>
        buildAuditEventView(
          companyMembersByCompany,
          projectsByCompany,
          companyId,
          event,
        ),
      ),
  );
  return {
    company_id: companyId,
    generated_at: new Date().toISOString(),
    events: [...companyEvents, ...projectEvents].sort(
      (left, right) =>
        new Date(right.created_at).getTime() -
        new Date(left.created_at).getTime(),
    ),
  } satisfies ApiCompanyAudit;
}

function buildCompanyOperations(
  companyActivityByCompany: Record<string, ApiAuditEventView[]>,
  companyMembersByCompany: Record<string, CompanyMemberView[]>,
  projectsByCompany: Record<string, ApiProject[]>,
  projectSnapshots: Record<string, ProjectSnapshotModel>,
  companyId: string,
): ApiCompanyOperations {
  const audit = buildCompanyAudit(
    companyActivityByCompany,
    companyMembersByCompany,
    projectsByCompany,
    projectSnapshots,
    companyId,
  );
  return {
    company_id: companyId,
    generated_at: new Date().toISOString(),
    runs: audit.events
      .map((event) => buildOperationRun(event, companyId))
      .filter((run): run is ApiOperationRun => Boolean(run)),
  } satisfies ApiCompanyOperations;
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

function defaultMockStages(projectId: string): ApiStage[] {
  return [
    {
      id: `${projectId}_backlog`,
      project_id: projectId,
      name: "Backlog",
      order: 0,
      category: "backlog",
    },
    {
      id: `${projectId}_todo`,
      project_id: projectId,
      name: "Todo",
      order: 1,
      category: "todo",
    },
    {
      id: `${projectId}_progress`,
      project_id: projectId,
      name: "In Progress",
      order: 2,
      category: "in_progress",
    },
    {
      id: `${projectId}_done`,
      project_id: projectId,
      name: "Done",
      order: 3,
      category: "done",
    },
  ];
}

function normalizeStageCategory(value: string): ApiStage["category"] {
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

function assertStageCategory(value: string): ApiStage["category"] {
  const normalized = normalizeStageCategory(value);
  if (normalized !== value) {
    throw new KompleteFlowApiError("Invalid stage category.", 400);
  }
  return normalized;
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
  }
  return Math.round((stageIndex / Math.max(stages.length - 1, 1)) * 100);
}

function nextWorkItemSortOrder(items: ApiWorkItem[], stageId: string) {
  return (
    items.reduce(
      (maxOrder, item) =>
        item.stage_id === stageId
          ? Math.max(maxOrder, item.sort_order ?? 0)
          : maxOrder,
      0,
    ) + 1024
  );
}

function reorderProjectItemsForMove(
  items: ApiWorkItem[],
  itemId: string,
  stageId: string,
  beforeItemId: string | null | undefined,
  progress: number,
) {
  const existingItem = items.find((item) => item.id === itemId);
  if (!existingItem) {
    return null;
  }

  const targetItems = items
    .filter((item) => item.stage_id === stageId && item.id !== itemId)
    .sort(compareWorkItemOrder);
  const normalizedBeforeItemId =
    beforeItemId && beforeItemId !== itemId ? beforeItemId : null;
  const movedItem: ApiWorkItem = {
    ...existingItem,
    stage_id: stageId,
    progress,
  };
  const nextStageItems: ApiWorkItem[] = [];
  let inserted = false;
  for (const item of targetItems) {
    if (normalizedBeforeItemId && item.id === normalizedBeforeItemId) {
      nextStageItems.push(movedItem);
      inserted = true;
    }
    nextStageItems.push(item);
  }
  if (normalizedBeforeItemId && !inserted) {
    return null;
  }
  if (!inserted) {
    nextStageItems.push(movedItem);
  }

  const reorderedStageItemsById = new Map(
    nextStageItems.map((item, index) => [
      item.id,
      { ...item, sort_order: (index + 1) * 1024 },
    ]),
  );
  return items.map((item) => reorderedStageItemsById.get(item.id) ?? item);
}

function compareWorkItemOrder(left: ApiWorkItem, right: ApiWorkItem) {
  const leftSortOrder = left.sort_order ?? 0;
  const rightSortOrder = right.sort_order ?? 0;
  if (leftSortOrder !== rightSortOrder) {
    return leftSortOrder - rightSortOrder;
  }
  return left.key.localeCompare(right.key);
}

function resolveShareExpiry(expiry: ShareExpiryOption) {
  const now = new Date();
  switch (expiry) {
    case "24h":
      return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    case "30d":
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    case "never":
      return undefined;
    case "7d":
    default:
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  }
}
