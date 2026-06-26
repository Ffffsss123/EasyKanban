import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Trash2,
} from "lucide-react-native";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import type { ApiStage, ProjectRole } from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { ModalRoot } from "@/components/ui/modal-root";
import { SelectableChip } from "@/components/ui/selectable-chip";
import { Typography } from "@/components/ui/typography";
import { useCompanyDirectory } from "@/hooks/use-company-directory";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { getUserDisplayName, getUserSecondaryName } from "@/lib/user-identity";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type ProjectSettingsScreenProps = {
  projectId: string;
};

type StageDraft = {
  id?: string;
  name: string;
  order: number;
  category: string;
  wip_limit?: number | null;
};

type ProjectSettingsTab = "project" | "workflow" | "access";
type ProjectActionConfirmation = "archive" | "restore" | "delete" | null;

type RemovalConfirmation =
  | {
      kind: "member";
      userId: string;
      label: string;
    }
  | {
      kind: "stage";
      index: number;
      label: string;
    }
  | null;

const stageCategories = ["backlog", "todo", "in_progress", "done"];
const androidModalKeyboardFallbackInset = 320;

export function ProjectSettingsScreen({
  projectId,
}: ProjectSettingsScreenProps) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useI18n();
  const {
    addProjectMember,
    activeCompanyId,
    activeCompanyRole,
    canManageProject,
    currentUser,
    deleteProject,
    getProject,
    inviteProjectMember,
    isProjectLoading,
    loadArchivedProjects,
    loadProject,
    removeProjectMember,
    saveProjectStages,
    updateProject,
    updateProjectMemberRole,
  } = useKompleteFlow();

  const [draftStageOverridesByProjectId, setDraftStageOverridesByProjectId] =
    useState<Record<string, StageDraft[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [pendingInviteUserIDs, setPendingInviteUserIDs] = useState<string[]>(
    [],
  );
  const [activeTab, setActiveTab] = useState<ProjectSettingsTab>("project");
  const [projectName, setProjectName] = useState("");
  const [isSavingProjectName, setIsSavingProjectName] = useState(false);
  const [isUpdatingArchiveState, setIsUpdatingArchiveState] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [pendingProjectAction, setPendingProjectAction] =
    useState<ProjectActionConfirmation>(null);
  const [savingStages, setSavingStages] = useState(false);
  const [pendingRoleUpdateUserID, setPendingRoleUpdateUserID] = useState<
    string | null
  >(null);
  const [isRemovingMember, setIsRemovingMember] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<ProjectRole>("member");
  const [isInvitingByEmail, setIsInvitingByEmail] = useState(false);
  const [companySearchQuery, setCompanySearchQuery] = useState("");
  const [pendingRemoval, setPendingRemoval] =
    useState<RemovalConfirmation>(null);
  const project = getProject(projectId);
  const loading = isProjectLoading(projectId);
  const {
    members: companyDirectoryMembers,
    setQuery: setCompanyDirectoryQuery,
    hasMore: hasMoreCompanyMembers,
    isLoading: isCompanyDirectoryLoading,
    isLoadingMore: isCompanyDirectoryLoadingMore,
    error: companyDirectoryError,
    loadMore: loadMoreCompanyMembers,
  } = useCompanyDirectory({
    companyId: project?.project.company_id ?? null,
    projectId,
    enabled: canManageProject(projectId) && activeTab === "access",
  });

  useEffect(() => {
    void loadProject(projectId).catch(() => undefined);
    // loadProject comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);
  useEffect(() => {
    setProjectName(project?.project.name ?? "");
  }, [project?.project.name]);
  useEffect(() => {
    setCompanyDirectoryQuery(companySearchQuery);
  }, [companySearchQuery, setCompanyDirectoryQuery]);

  if (!project && loading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-background"
        edges={["bottom"]}
      >
        <Typography variant="body">
          {t("projectSettings.loadingSettings")}
        </Typography>
      </SafeAreaView>
    );
  }

  if (!project) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-background"
        edges={["bottom"]}
      >
        <Typography variant="body">{t("project.notFound")}</Typography>
      </SafeAreaView>
    );
  }

  const memberIDs = new Set(project.members.map((member) => member.user_id));
  const availableMembers = companyDirectoryMembers.filter(
    (member) =>
      !memberIDs.has(member.user_id) &&
      !pendingInviteUserIDs.includes(member.user_id),
  );
  const draftStages =
    draftStageOverridesByProjectId[project.project.id] ??
    buildStageDrafts(project.stages);
  const stageCardCounts = project.items.reduce<Record<string, number>>(
    (counts, item) => {
      counts[item.stage_id] = (counts[item.stage_id] ?? 0) + 1;
      return counts;
    },
    {},
  );
  const updateDraftStages = (
    updater: (stages: StageDraft[]) => StageDraft[],
  ) => {
    setDraftStageOverridesByProjectId((previous) => ({
      ...previous,
      [project.project.id]: updater(
        previous[project.project.id] ?? buildStageDrafts(project.stages),
      ),
    }));
  };
  const currentUserProjectRole =
    project.members.find((member) => member.user_id === currentUser?.id)
      ?.role ?? null;
  const canManageCurrentProject = canManageProject(projectId);
  const canDeleteProject =
    activeCompanyRole === "admin" || currentUserProjectRole === "owner";
  const isProjectArchived = Boolean(project.project.archived_at);
  const canSubmitDelete = deleteConfirmationText.trim() === project.project.name;

  const saveProjectName = async () => {
    const normalizedName = projectName.trim();
    if (!normalizedName) {
      setError(t("projectSettings.projectNameRequired"));
      return;
    }
    try {
      setError(null);
      setIsSavingProjectName(true);
      const updatedProject = await updateProject(projectId, {
        name: normalizedName,
      });
      setProjectName(updatedProject.name);
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("projectSettings.renameFailed"),
      );
    } finally {
      setIsSavingProjectName(false);
    }
  };
  const confirmProjectAction = async () => {
    if (!pendingProjectAction) {
      return;
    }

    try {
      setError(null);
      if (pendingProjectAction === "archive") {
        if (!canManageCurrentProject) {
          return;
        }
        setIsUpdatingArchiveState(true);
        await updateProject(projectId, { archived: true });
        if (activeCompanyId) {
          await loadArchivedProjects(activeCompanyId);
        }
        router.replace({
          pathname: "/(tabs)/projects",
          params: { view: "archived" },
        });
        return;
      }
      if (pendingProjectAction === "restore") {
        if (!canManageCurrentProject) {
          return;
        }
        setIsUpdatingArchiveState(true);
        await updateProject(projectId, { archived: false });
        router.replace({
          pathname: "/project/[projectId]",
          params: { projectId },
        });
        return;
      }
      if (pendingProjectAction === "delete") {
        if (!canDeleteProject || !canSubmitDelete) {
          return;
        }
        setIsDeletingProject(true);
        await deleteProject(projectId);
        router.replace("/(tabs)/projects");
      }
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("projectSettings.projectActionFailed"),
      );
    } finally {
      setIsUpdatingArchiveState(false);
      setIsDeletingProject(false);
      setPendingProjectAction(null);
      setDeleteConfirmationText("");
    }
  };
  const confirmRemoval = async () => {
    if (!pendingRemoval) {
      return;
    }

    try {
      setError(null);
      if (pendingRemoval.kind === "member") {
        setIsRemovingMember(true);
        await removeProjectMember(projectId, pendingRemoval.userId);
      } else {
        updateDraftStages((previous) =>
          previous
            .filter(
              (_, candidateIndex) => candidateIndex !== pendingRemoval.index,
            )
            .map((candidate, nextIndex) => ({
              ...candidate,
              order: nextIndex,
            })),
        );
      }
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("projectSettings.removalFailed"),
      );
    } finally {
      setIsRemovingMember(false);
      setPendingRemoval(null);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-12 pt-4"
        contentContainerStyle={withWebContentFrame()}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <View
          className="rounded-[28px] px-5 py-6"
          style={{ backgroundColor: alphaColor(theme.primary, 0.06) }}
        >
          <Typography variant="label">{t("projectSettings.title")}</Typography>
          <Typography variant="h1" className="mt-2">
            {project.project.name}
          </Typography>
          <Typography variant="body" className="mt-2 text-muted-foreground">
            {t("projectSettings.manageCopy")}
          </Typography>
        </View>

        <View
          className="flex-row rounded-full border border-border bg-muted/10 p-1"
          accessibilityLabel={t("projectSettings.tabs")}
        >
          <ProjectSettingsTabButton
            active={activeTab === "project"}
            label={t("projectSettings.project")}
            onPress={() => setActiveTab("project")}
            theme={theme}
          />
          <ProjectSettingsTabButton
            active={activeTab === "access"}
            label={t("projectSettings.access")}
            onPress={() => setActiveTab("access")}
            theme={theme}
          />
          <ProjectSettingsTabButton
            active={activeTab === "workflow"}
            label={t("projectSettings.workflow")}
            onPress={() => setActiveTab("workflow")}
            theme={theme}
          />
        </View>

        {activeTab === "project" ? (
          <>
            <Card className="p-5">
              <Typography variant="h3">
                {t("projectSettings.projectName")}
              </Typography>
              <Input
                accessibilityLabel={t("projectSettings.projectName")}
                containerClassName="mt-4"
                label={t("projectSettings.projectName")}
                onChangeText={(value) => {
                  setProjectName(value);
                  setError(null);
                }}
                value={projectName}
              />
              <Button
                className="mt-4 rounded-full"
                disabled={
                  !canManageCurrentProject ||
                  isSavingProjectName ||
                  projectName.trim() === project.project.name
                }
                label={
                  isSavingProjectName
                    ? t("common.saving")
                    : t("projectSettings.saveProjectName")
                }
                onPress={() => {
                  void saveProjectName();
                }}
                variant="primary"
              />
            </Card>

            <Card className="p-5">
              <Typography variant="h3">
                {t("projectSettings.archiveProject")}
              </Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {isProjectArchived
                  ? t("projectSettings.archivedProjectCopy")
                  : t("projectSettings.archiveProjectCopy")}
              </Typography>
              {!canManageCurrentProject ? (
                <Typography
                  variant="caption"
                  className="mt-3 text-muted-foreground"
                >
                  {t("projectSettings.projectManagePermission")}
                </Typography>
              ) : null}
              <Button
                className="mt-4 rounded-full"
                disabled={!canManageCurrentProject || isUpdatingArchiveState}
                label={
                  isUpdatingArchiveState
                    ? t("common.updating")
                    : isProjectArchived
                      ? t("projectSettings.restoreProject")
                      : t("projectSettings.archiveProject")
                }
                onPress={() =>
                  setPendingProjectAction(
                    isProjectArchived ? "restore" : "archive",
                  )
                }
                variant={isProjectArchived ? "primary" : "secondary"}
              />
            </Card>

            <Card className="border-destructive/20 p-5">
              <Typography variant="h3">
                {t("projectSettings.dangerZone")}
              </Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {t("projectSettings.deleteProjectCopy")}
              </Typography>
              {!canDeleteProject ? (
                <Typography
                  variant="caption"
                  className="mt-3 text-muted-foreground"
                >
                  {t("projectSettings.deleteProjectPermission")}
                </Typography>
              ) : null}
              <Button
                className="mt-4 rounded-full"
                disabled={!canDeleteProject || isDeletingProject}
                label={
                  isDeletingProject
                    ? t("projectSettings.deletingProject")
                    : t("projectSettings.deleteProject")
                }
                onPress={() => setPendingProjectAction("delete")}
                variant="destructive"
              />
            </Card>

            {error ? (
              <Typography
                variant="caption"
                className="text-destructive text-center"
              >
                {error}
              </Typography>
            ) : null}
          </>
        ) : activeTab === "workflow" ? (
          <>
            <View>
              <Typography variant="h3">{t("projectSettings.stageFlow")}</Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {t("projectSettings.stageFlowCopy")}
              </Typography>
              <View className="mt-4 gap-3">
                {draftStages.map((stage, index) => (
                  <View
                    key={stage.id ?? `new-${index}`}
                    className="rounded-[22px] border p-4"
                    style={stageCardStyle(stage.category, theme)}
                  >
                    <View className="flex-row items-center justify-between gap-3">
                      <Typography
                        variant="caption"
                        className="font-bold"
                        style={{
                          color: stageAccentColor(stage.category, theme),
                        }}
                      >
                        {formatStageWorkInProgressCount(
                          stageCardCounts[stage.id ?? ""] ?? 0,
                          stage.wip_limit,
                          t,
                        )}
                      </Typography>
                      <Button
                        size="icon"
                        variant="destructive"
                        accessibilityLabel={t("projectSettings.removeStage", {
                          stage: stage.name || String(index + 1),
                        })}
                        disabled={
                          draftStages.length <= 1 ||
                          (stageCardCounts[stage.id ?? ""] ?? 0) > 0
                        }
                        onPress={() =>
                          setPendingRemoval({
                            kind: "stage",
                            index,
                            label:
                              stage.name ||
                              t("projectSettings.stageNameNumber", {
                                number: index + 1,
                              }),
                          })
                        }
                        icon={
                          <Trash2 color="#FFFFFF" size={18} strokeWidth={2.2} />
                        }
                        className="h-11 w-11 rounded-full"
                      />
                    </View>

                    <Input
                      accessibilityLabel={t("projectSettings.stageNameNumber", {
                        number: index + 1,
                      })}
                      containerClassName="mt-3"
                      style={{
                        borderColor: alphaColor(
                          stageAccentColor(stage.category, theme),
                          0.22,
                        ),
                      }}
                      onChangeText={(value) => {
                        updateDraftStages((previous) =>
                          previous.map((candidate, candidateIndex) =>
                            candidateIndex === index
                              ? { ...candidate, name: value }
                              : candidate,
                          ),
                        );
                      }}
                      placeholder={t("projectSettings.stageName")}
                      value={stage.name}
                    />

                    <Input
                      accessibilityLabel={t("projectSettings.wipLimitFor", {
                        stage:
                          stage.name ||
                          t("projectSettings.stageNameNumber", {
                            number: index + 1,
                          }),
                      })}
                      containerClassName="mt-3"
                      keyboardType="number-pad"
                      label={t("projectSettings.wipLimit")}
                      onChangeText={(value) => {
                        const digitsOnly = value.replace(/\D/g, "");
                        const parsedLimit = digitsOnly
                          ? Number.parseInt(digitsOnly, 10)
                          : null;
                        updateDraftStages((previous) =>
                          previous.map((candidate, candidateIndex) =>
                            candidateIndex === index
                              ? {
                                  ...candidate,
                                  wip_limit:
                                    parsedLimit && parsedLimit > 0
                                      ? parsedLimit
                                      : null,
                                }
                              : candidate,
                          ),
                        );
                      }}
                      placeholder={t("projectSettings.wipLimitPlaceholder")}
                      value={stage.wip_limit ? String(stage.wip_limit) : ""}
                    />
                    <Typography
                      variant="caption"
                      className="mt-2 text-muted-foreground"
                    >
                      {t("projectSettings.wipLimitCopy")}
                    </Typography>

                    <View className="mt-3 flex-row items-center gap-2">
                      <Pressable
                        accessibilityLabel={t("projectSettings.cycleCategory", {
                          stage:
                            stage.name ||
                            t("projectSettings.stageNameNumber", {
                              number: index + 1,
                            }),
                        })}
                        className="flex-row items-center gap-2 rounded-full border px-4 py-2.5"
                        onPress={() => {
                          updateDraftStages((previous) =>
                            previous.map((candidate, candidateIndex) =>
                              candidateIndex === index
                                ? {
                                    ...candidate,
                                    category:
                                      stageCategories[
                                        (stageCategories.indexOf(
                                          candidate.category,
                                        ) +
                                          1) %
                                          stageCategories.length
                                      ],
                                  }
                                : candidate,
                            ),
                          );
                        }}
                        style={stageCategoryChipStyle(stage.category, theme)}
                      >
                        <View
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: stageAccentColor(
                              stage.category,
                              theme,
                            ),
                          }}
                        />
                        <Typography
                          variant="caption"
                          className="font-bold"
                          style={{
                            color: stageAccentColor(stage.category, theme),
                          }}
                        >
                          {formatStageCategory(stage.category, t)}
                        </Typography>
                      </Pressable>
                      <View className="ml-auto flex-row gap-2">
                        <Button
                          size="icon"
                          variant="secondary"
                          accessibilityLabel={`Move stage ${stage.name || index + 1} up`}
                          disabled={index === 0}
                          onPress={() =>
                            updateDraftStages((previous) =>
                              moveStage(previous, index, index - 1),
                            )
                          }
                          icon={
                            <ArrowUp
                              color={theme.foreground}
                              size={18}
                              strokeWidth={2.2}
                            />
                          }
                          className={`h-11 w-11 rounded-full ${index === 0 ? "opacity-40" : ""}`}
                        />
                        <Button
                          size="icon"
                          variant="secondary"
                          accessibilityLabel={`Move stage ${stage.name || index + 1} down`}
                          disabled={index === draftStages.length - 1}
                          onPress={() =>
                            updateDraftStages((previous) =>
                              moveStage(previous, index, index + 1),
                            )
                          }
                          icon={
                            <ArrowDown
                              color={theme.foreground}
                              size={18}
                              strokeWidth={2.2}
                            />
                          }
                          className={`h-11 w-11 rounded-full ${index === draftStages.length - 1 ? "opacity-40" : ""}`}
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              <View className="mt-4 flex-row gap-3">
                <Button
                  variant="secondary"
                  className="flex-1 rounded-full"
                  onPress={() =>
                    updateDraftStages((previous) => [
                      ...previous,
                      {
                        name: t("projectSettings.stageNameNumber", {
                          number: previous.length + 1,
                        }),
                        order: previous.length,
                        category: "todo",
                        wip_limit: null,
                      },
                    ])
                  }
                  label={t("projectSettings.addStage")}
                />
                <Button
                  variant="primary"
                  className="flex-1 rounded-full"
                  accessibilityLabel={t("projectSettings.saveStageFlow")}
                  disabled={savingStages}
                  onPress={async () => {
                    try {
                      setSavingStages(true);
                      setError(null);
                      await saveProjectStages(
                        projectId,
                        draftStages.map((stage, index) => ({
                          ...stage,
                          order: index,
                        })),
                      );
                      setDraftStageOverridesByProjectId((previous) => {
                        const next = { ...previous };
                        delete next[projectId];
                        return next;
                      });
                    } catch (nextError) {
                      setError(
                        nextError instanceof Error
                          ? nextError.message
                          : t("projectSettings.saveStagesFailed"),
                      );
                    } finally {
                      setSavingStages(false);
                    }
                  }}
                  label={
                    savingStages
                      ? t("common.saving")
                      : t("projectSettings.saveStages")
                  }
                />
              </View>
            </View>

            {error ? (
              <Typography
                variant="caption"
                className="text-destructive text-center"
              >
                {error}
              </Typography>
            ) : null}
          </>
        ) : (
          <>
            <Card className="p-5">
              <Typography variant="h3">
                {t("projectSettings.projectMembers")}
              </Typography>
              <View className="mt-4 gap-3">
                {project.members.map((member) => (
                  <View
                    key={member.user_id}
                    className="rounded-[22px] border border-border bg-muted/5 p-4"
                    testID={`project-member-row-${member.user_id}`}
                  >
                    {(() => {
                      const memberName = getUserDisplayName(
                        member,
                        member.user_id,
                      );
                      const secondaryName = getUserSecondaryName(member);
                      const isRoleUpdating =
                        pendingRoleUpdateUserID === member.user_id;
                      const isRemoving =
                        isRemovingMember &&
                        pendingRemoval?.kind === "member" &&
                        pendingRemoval.userId === member.user_id;
                      const isRowBusy = isRoleUpdating || isRemoving;
                      const isOwner = member.role === "owner";
                      const editableProjectRole =
                        member.role === "manager" ? "manager" : "member";
                      const nextProjectRole: Exclude<ProjectRole, "owner"> =
                        member.role === "manager" ? "member" : "manager";
                      const canSwitchProjectRole =
                        Boolean(member.can_update_role) && !isRowBusy;

                      return (
                        <>
                          <View className="flex-row items-center justify-between gap-3">
                            <View className="flex-1">
                              <View className="flex-row items-center gap-2">
                                <Typography
                                  variant="body"
                                  className="font-semibold"
                                >
                                  {memberName}
                                </Typography>
                                {isOwner ? (
                                  <ProjectOwnerBadge
                                    testID={`project-owner-badge-${member.user_id}`}
                                    theme={theme}
                                  />
                                ) : (
                                  <ProjectRoleChip
                                    busy={isRoleUpdating}
                                    disabled={!canSwitchProjectRole}
                                    onPress={
                                      canSwitchProjectRole
                                        ? async () => {
                                            try {
                                              setError(null);
                                              setPendingRoleUpdateUserID(
                                                member.user_id,
                                              );
                                              await updateProjectMemberRole(
                                                projectId,
                                                member.user_id,
                                                nextProjectRole,
                                              );
                                            } catch (nextError) {
                                              setError(
                                                nextError instanceof Error
                                                  ? nextError.message
                                                  : t("projectSettings.updateRoleFailed"),
                                              );
                                            } finally {
                                              setPendingRoleUpdateUserID(null);
                                            }
                                          }
                                        : undefined
                                    }
                                    role={editableProjectRole}
                                    targetLabel={memberName}
                                    testID={`project-role-chip-${member.user_id}`}
                                    theme={theme}
                                  />
                                )}
                              </View>
                              {member.email ? (
                                <Typography variant="caption" className="mt-1">
                                  {member.email}
                                </Typography>
                              ) : null}
                              {secondaryName ? (
                                <Typography
                                  variant="caption"
                                  className="mt-1 text-muted-foreground"
                                >
                                  {secondaryName}
                                </Typography>
                              ) : null}
                            </View>
                            <Button
                              accessibilityLabel={t("projectSettings.removeMember", {
                                name: memberName,
                              })}
                              variant="destructive"
                              size="icon"
                              disabled={!member.can_remove || isRowBusy}
                              className={`h-11 w-11 rounded-full ${
                                !member.can_remove || isRowBusy
                                  ? "opacity-40"
                                  : ""
                              }`}
                              onPress={() =>
                                setPendingRemoval({
                                  kind: "member",
                                  userId: member.user_id,
                                  label: memberName,
                                })
                              }
                              icon={
                                <Trash2
                                  color="#FFFFFF"
                                  size={18}
                                  strokeWidth={2.2}
                                />
                              }
                            />
                          </View>
                        </>
                      );
                    })()}
                  </View>
                ))}
              </View>
            </Card>

            <Card className="p-5">
              <Typography variant="h3">
                {t("projectSettings.inviteByEmail")}
              </Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {t("projectSettings.inviteByEmailCopy")}
              </Typography>
              <View className="mt-4 gap-3">
                <Input
                  accessibilityLabel={t("projectSettings.inviteTeammateByEmail")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  label={t("common.email")}
                  onChangeText={(value) => {
                    setInviteEmail(value);
                    setError(null);
                  }}
                  placeholder="teammate@example.com"
                  value={inviteEmail}
                />
                <View className="gap-2">
                  <Typography
                    variant="caption"
                    className="font-bold text-muted-foreground"
                  >
                    {t("projectSettings.projectRole")}
                  </Typography>
                  <View className="flex-row gap-2">
                    <InlineRoleOption
                      active={inviteRole === "member"}
                      label={t("roles.member")}
                      onPress={() => setInviteRole("member")}
                    />
                    <InlineRoleOption
                      active={inviteRole === "manager"}
                      label={t("roles.manager")}
                      onPress={() => setInviteRole("manager")}
                    />
                  </View>
                </View>
                <Button
                  label={
                    isInvitingByEmail
                      ? t("projectSettings.sendingInvite")
                      : t("projectSettings.inviteByEmail")
                  }
                  disabled={isInvitingByEmail}
                  onPress={async () => {
                    const normalizedEmail = inviteEmail.trim().toLowerCase();
                    if (!normalizedEmail) {
                      setError(t("projectSettings.emailRequired"));
                      return;
                    }

                    try {
                      setError(null);
                      setIsInvitingByEmail(true);
                      await inviteProjectMember(
                        projectId,
                        normalizedEmail,
                        inviteRole,
                      );
                      setInviteEmail("");
                      setInviteRole("member");
                    } catch (nextError) {
                      setError(
                        nextError instanceof Error
                          ? nextError.message
                          : t("company.inviteFailed"),
                      );
                    } finally {
                      setIsInvitingByEmail(false);
                    }
                  }}
                />
              </View>
            </Card>

            <Card className="p-5">
              <Typography variant="h3">
                {t("projectSettings.inviteFromCompany")}
              </Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {t("projectSettings.inviteFromCompanyCopy")}
              </Typography>
              <View className="mt-4 gap-3">
                {canManageProject(projectId) ? (
                  <Input
                    accessibilityLabel={t("projectSettings.searchCompanyTeammates")}
                    autoCapitalize="none"
                    onChangeText={setCompanySearchQuery}
                    placeholder={t("projectSettings.searchCompanyTeammates")}
                    value={companySearchQuery}
                  />
                ) : null}
                {!canManageProject(projectId) ? (
                  <Typography
                    variant="body"
                    className="text-muted-foreground italic text-center"
                  >
                    {t("projectSettings.noDirectoryAccess")}
                  </Typography>
                ) : null}
                {companyDirectoryError ? (
                  <Typography variant="caption" className="text-destructive">
                    {companyDirectoryError}
                  </Typography>
                ) : null}
                {canManageProject(projectId) &&
                availableMembers.length === 0 &&
                !isCompanyDirectoryLoading ? (
                  <Typography
                    variant="body"
                    className="text-muted-foreground italic text-center"
                  >
                    {t("projectSettings.availableMembersEmpty")}
                  </Typography>
                ) : null}
                {isCompanyDirectoryLoading ? (
                  <Typography variant="caption" className="text-center">
                    {t("projectSettings.loadingCompanyTeammates")}
                  </Typography>
                ) : null}
                {availableMembers.map((member) => (
                  <View
                    key={member.user_id}
                    className="rounded-[22px] border border-border bg-muted/5 p-4"
                  >
                    <Typography variant="body" className="font-semibold">
                      {getUserDisplayName(member, member.user_id)}
                    </Typography>
                    <Typography variant="caption" className="mt-1">
                      {member.email ?? member.user_id}
                    </Typography>
                    {getUserSecondaryName(member) ? (
                      <Typography
                        variant="caption"
                        className="mt-1 text-muted-foreground"
                      >
                        {getUserSecondaryName(member)}
                      </Typography>
                    ) : null}
                    <View className="mt-3 flex-row gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        accessibilityLabel={t("projectSettings.addUserAsMember", {
                          name: getUserDisplayName(member, member.user_id),
                        })}
                        onPress={async () => {
                          try {
                            setError(null);
                            setPendingInviteUserIDs((previous) => [
                              ...previous,
                              member.user_id,
                            ]);
                            await addProjectMember(
                              projectId,
                              member.user_id,
                              "member",
                            );
                            setPendingInviteUserIDs((previous) =>
                              previous.filter(
                                (candidate) => candidate !== member.user_id,
                              ),
                            );
                          } catch (nextError) {
                            setPendingInviteUserIDs((previous) =>
                              previous.filter(
                                (candidate) => candidate !== member.user_id,
                              ),
                            );
                            setError(
                              nextError instanceof Error
                                ? nextError.message
                                : t("projectSettings.addMemberFailed"),
                            );
                          }
                        }}
                        label={t("projectSettings.addMember")}
                        className="rounded-full"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        accessibilityLabel={t("projectSettings.addUserAsManager", {
                          name: getUserDisplayName(member, member.user_id),
                        })}
                        onPress={async () => {
                          try {
                            setError(null);
                            setPendingInviteUserIDs((previous) => [
                              ...previous,
                              member.user_id,
                            ]);
                            await addProjectMember(
                              projectId,
                              member.user_id,
                              "manager",
                            );
                            setPendingInviteUserIDs((previous) =>
                              previous.filter(
                                (candidate) => candidate !== member.user_id,
                              ),
                            );
                          } catch (nextError) {
                            setPendingInviteUserIDs((previous) =>
                              previous.filter(
                                (candidate) => candidate !== member.user_id,
                              ),
                            );
                            setError(
                              nextError instanceof Error
                                ? nextError.message
                                : t("projectSettings.addManagerFailed"),
                            );
                          }
                        }}
                        label={t("projectSettings.addManager")}
                        className="rounded-full"
                      />
                    </View>
                  </View>
                ))}
                {canManageProject(projectId) && hasMoreCompanyMembers ? (
                  <Button
                    disabled={isCompanyDirectoryLoadingMore}
                    label={
                      isCompanyDirectoryLoadingMore
                        ? t("common.loadingMore")
                        : t("projectSettings.loadMoreTeammates")
                    }
                    onPress={() => void loadMoreCompanyMembers()}
                    variant="secondary"
                  />
                ) : null}
              </View>
            </Card>

            {error ? (
              <Typography
                variant="caption"
                className="text-destructive text-center"
              >
                {error}
              </Typography>
            ) : null}
          </>
        )}
      </ScrollView>

      <Modal
        animationType="fade"
        onRequestClose={() => {
          setPendingProjectAction(null);
          setDeleteConfirmationText("");
        }}
        transparent
        visible={Boolean(pendingProjectAction)}
      >
        <ModalRoot>
          <KeyboardAwareModalFrame active={Boolean(pendingProjectAction)}>
            <View className="flex-1 items-center justify-center bg-foreground/30 px-5">
              <Pressable
                className="absolute inset-0"
                onPress={() => {
                  setPendingProjectAction(null);
                  setDeleteConfirmationText("");
                }}
              />
              <Card
                testID="project-settings-action-confirmation"
                className="w-full max-w-md gap-4 p-5"
              >
                <View>
                  <Typography variant="h3">
                    {pendingProjectAction === "archive"
                      ? t("projectSettings.archiveProjectQuestion")
                      : pendingProjectAction === "restore"
                        ? t("projectSettings.restoreProjectQuestion")
                        : t("projectSettings.deleteProjectQuestion")}
                  </Typography>
                  <Typography
                    variant="body"
                    className="mt-2 text-muted-foreground"
                  >
                    {pendingProjectAction === "archive"
                      ? t("projectSettings.archiveProjectConfirmCopy")
                      : pendingProjectAction === "restore"
                        ? t("projectSettings.restoreProjectConfirmCopy")
                        : t("projectSettings.deleteProjectConfirmCopy", {
                            name: project.project.name,
                          })}
                  </Typography>
                </View>
                {pendingProjectAction === "delete" ? (
                  <Input
                    accessibilityLabel={t(
                      "projectSettings.deleteProjectConfirmationInput",
                    )}
                    autoCapitalize="none"
                    onChangeText={setDeleteConfirmationText}
                    placeholder={project.project.name}
                    value={deleteConfirmationText}
                  />
                ) : null}
                <View className="flex-row gap-3">
                  <Button
                    accessibilityLabel={t("projectSettings.cancelProjectAction")}
                    className="flex-1"
                    label={t("common.cancel")}
                    onPress={() => {
                      setPendingProjectAction(null);
                      setDeleteConfirmationText("");
                    }}
                    variant="secondary"
                  />
                  <Button
                    accessibilityLabel={t("projectSettings.confirmProjectAction")}
                    className="flex-1"
                    disabled={
                      pendingProjectAction === "delete" && !canSubmitDelete
                    }
                    label={
                      pendingProjectAction === "archive"
                        ? t("projectSettings.archiveProjectAction")
                        : pendingProjectAction === "restore"
                          ? t("projectSettings.restoreProject")
                          : t("common.delete")
                    }
                    onPress={() => {
                      void confirmProjectAction();
                    }}
                    variant={
                      pendingProjectAction === "delete"
                        ? "destructive"
                        : "primary"
                    }
                  />
                </View>
              </Card>
            </View>
          </KeyboardAwareModalFrame>
        </ModalRoot>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setPendingRemoval(null)}
        transparent
        visible={Boolean(pendingRemoval)}
      >
        <ModalRoot>
          <View className="flex-1 items-center justify-center bg-foreground/30 px-5">
            <Pressable
              className="absolute inset-0"
              onPress={() => setPendingRemoval(null)}
            />
            <Card
              testID="project-settings-remove-confirmation"
              className="w-full max-w-md gap-4 p-5"
            >
              <View>
                <Typography variant="h3">
                  {pendingRemoval?.kind === "member"
                    ? t("projectSettings.removeMemberQuestion")
                    : t("projectSettings.removeStageQuestion")}
                </Typography>
                <Typography
                  variant="body"
                  className="mt-2 text-muted-foreground"
                >
                  {pendingRemoval?.kind === "member"
                    ? t("projectSettings.removeMemberCopy", {
                        name: pendingRemoval.label,
                      })
                    : t("projectSettings.removeStageCopy", {
                        stage:
                          pendingRemoval?.label ??
                          t("projectSettings.stageName"),
                      })}
                </Typography>
              </View>
              <View className="flex-row gap-3">
                <Button
                  accessibilityLabel={t("projectSettings.cancelRemoval")}
                  className="flex-1"
                  label={t("common.cancel")}
                  onPress={() => setPendingRemoval(null)}
                  variant="secondary"
                />
                <Button
                  accessibilityLabel={t("projectSettings.confirmRemoval")}
                  className="flex-1"
                  label={t("common.remove")}
                  onPress={() => {
                    void confirmRemoval();
                  }}
                  variant="destructive"
                />
              </View>
            </Card>
          </View>
        </ModalRoot>
      </Modal>
    </SafeAreaView>
  );
}

function ProjectSettingsTabButton({
  active,
  label,
  onPress,
  theme,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Pressable
      accessibilityLabel={`Open ${label} tab`}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className="flex-1 items-center rounded-full border px-4 py-3"
      style={{
        backgroundColor: active
          ? alphaColor(theme.primary, 0.12)
          : "transparent",
        borderColor: active ? alphaColor(theme.primary, 0.18) : "transparent",
      }}
      onPress={onPress}
    >
      <Typography
        variant="caption"
        className={
          active ? "font-bold text-primary" : "font-bold text-muted-foreground"
        }
      >
        {label}
      </Typography>
    </Pressable>
  );
}

function buildStageDrafts(stages: ApiStage[]) {
  return [...stages]
    .sort((left, right) => left.order - right.order)
    .map((stage) => ({
      id: stage.id,
      name: stage.name,
      order: stage.order,
      category: stage.category,
      wip_limit: stage.wip_limit ?? null,
    }));
}

function formatStageWorkInProgressCount(
  count: number,
  wipLimit: number | null | undefined,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (wipLimit) {
    return t("projectSettings.wipCount", { count, limit: wipLimit });
  }
  return `${count} ${count === 1 ? t("common.task") : t("common.tasks")}`;
}

function stageAccentColor(
  category: string,
  theme: ReturnType<typeof useTheme>,
) {
  switch (category) {
    case "todo":
      return theme.warning;
    case "in_progress":
      return theme.primary;
    case "done":
      return theme.success;
    default:
      return theme.mutedForeground;
  }
}

function InlineRoleOption({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return <SelectableChip active={active} label={label} onPress={onPress} />;
}

function ProjectRoleChip({
  busy,
  disabled,
  onPress,
  role,
  targetLabel,
  testID,
  theme,
}: {
  busy: boolean;
  disabled: boolean;
  onPress?: () => void;
  role: Exclude<ProjectRole, "owner">;
  targetLabel: string;
  testID?: string;
  theme: ReturnType<typeof useTheme>;
}) {
  const { t } = useI18n();
  const isManager = role === "manager";
  const activeColor = isManager ? theme.primary : theme.mutedForeground;
  const label = busy ? t("common.updating") : capitalizeProjectRole(role, t);
  return (
    <Pressable
      accessibilityLabel={
        disabled
          ? t("projectSettings.projectRoleFor", {
              role,
              name: targetLabel,
            })
          : t("projectSettings.switchProjectRole", { name: targetLabel })
      }
      accessibilityHint={
        disabled ? undefined : t("projectSettings.switchRoleHint")
      }
      accessibilityRole={disabled ? "text" : "button"}
      accessibilityState={{ disabled }}
      className="rounded-full border px-3 py-1.5"
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={{
        backgroundColor: isManager
          ? alphaColor(theme.primary, disabled ? 0.08 : 0.1)
          : alphaColor(theme.mutedForeground, disabled ? 0.05 : 0.08),
        borderColor: isManager
          ? alphaColor(theme.primary, disabled ? 0.14 : 0.22)
          : alphaColor(theme.mutedForeground, disabled ? 0.12 : 0.18),
      }}
    >
      <View className="flex-row items-center gap-1.5">
        {!disabled ? (
          <View testID={testID ? `${testID}-icon` : undefined}>
            <ArrowLeftRight color={activeColor} size={12} strokeWidth={2.4} />
          </View>
        ) : null}
        <Typography
          variant="caption"
          className="font-bold"
          style={{
            color: disabled ? alphaColor(activeColor, 0.78) : activeColor,
          }}
        >
          {label}
        </Typography>
      </View>
    </Pressable>
  );
}

function ProjectOwnerBadge({
  testID,
  theme,
}: {
  testID?: string;
  theme: ReturnType<typeof useTheme>;
}) {
  const { t } = useI18n();
  return (
    <View
      className="rounded-full border px-3 py-1.5"
      testID={testID}
      style={{
        backgroundColor: alphaColor(theme.primary, 0.08),
        borderColor: alphaColor(theme.primary, 0.18),
      }}
    >
      <Typography
        variant="caption"
        className="font-bold"
        style={{ color: theme.primary }}
      >
        {t("roles.owner")}
      </Typography>
    </View>
  );
}

function KeyboardAwareModalFrame({
  active,
  children,
}: React.PropsWithChildren<{ active: boolean }>) {
  const [androidKeyboardInset, setAndroidKeyboardInset] = useState(0);

  useEffect(() => {
    if (Platform.OS !== "android" || !active) {
      setAndroidKeyboardInset(0);
      return;
    }

    const applyKeyboardInset = (height: number | undefined) => {
      setAndroidKeyboardInset(
        height && height > 0 ? height : androidModalKeyboardFallbackInset,
      );
    };
    const keyboardMetrics = Keyboard.metrics();
    if (keyboardMetrics?.height) {
      applyKeyboardInset(keyboardMetrics.height);
    }

    const keyboardShowSubscription = Keyboard.addListener(
      "keyboardDidShow",
      (event) => {
        applyKeyboardInset(event.endCoordinates?.height);
      },
    );
    const keyboardHideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        setAndroidKeyboardInset(0);
      },
    );

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, [active]);

  const keyboardLiftStyle =
    Platform.OS === "android" && androidKeyboardInset > 0
      ? { paddingBottom: androidKeyboardInset }
      : undefined;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1"
      style={keyboardLiftStyle}
      testID="project-settings-keyboard-frame"
    >
      {children}
    </KeyboardAvoidingView>
  );
}

function capitalizeProjectRole(
  role: Exclude<ProjectRole, "owner">,
  t: ReturnType<typeof useI18n>["t"],
) {
  return role === "manager" ? t("roles.manager") : t("roles.member");
}

function stageCardStyle(category: string, theme: ReturnType<typeof useTheme>) {
  const accent = stageAccentColor(category, theme);
  return {
    backgroundColor: alphaColor(accent, 0.06),
    borderColor: alphaColor(accent, 0.18),
  };
}

function stageCategoryChipStyle(
  category: string,
  theme: ReturnType<typeof useTheme>,
) {
  const accent = stageAccentColor(category, theme);
  return {
    backgroundColor: alphaColor(accent, 0.12),
    borderColor: alphaColor(accent, 0.24),
  };
}

function formatStageCategory(
  category: string,
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (category) {
    case "in_progress":
      return t("projectSettings.categoryInProgress");
    case "todo":
      return t("projectSettings.categoryTodo");
    case "done":
      return t("projectSettings.categoryDone");
    default:
      return t("projectSettings.categoryBacklog");
  }
}

function alphaColor(hexColor: string, alpha: number) {
  const normalized = hexColor.replace("#", "");
  const expanded =
    normalized.length === 3
      ? normalized
          .split("")
          .map((character) => `${character}${character}`)
          .join("")
      : normalized;

  const red = Number.parseInt(expanded.slice(0, 2), 16);
  const green = Number.parseInt(expanded.slice(2, 4), 16);
  const blue = Number.parseInt(expanded.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function moveStage(stages: StageDraft[], fromIndex: number, toIndex: number) {
  const nextStages = [...stages];
  const [movedStage] = nextStages.splice(fromIndex, 1);
  nextStages.splice(toIndex, 0, movedStage);
  return nextStages.map((stage, index) => ({ ...stage, order: index }));
}
