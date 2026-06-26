import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type {
  NotificationPreferences,
  NotificationPreferencesInput,
} from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type NotificationSettingsScreenProps = Record<string, never>;
type EditableNotificationPreferences = Omit<
  NotificationPreferences,
  "user_id" | "updated_at"
>;
type EditableNotificationPreferenceKey = keyof EditableNotificationPreferences;
type NotificationSettingsTab = "mobile" | "email" | "digest";

export function NotificationSettingsScreen(_props: NotificationSettingsScreenProps) {
  const {
    activeCompanyId,
    activeCompanyRole,
    canManageProject,
    companies,
    currentUser,
    isNotificationPreferencesLoading,
    loadNotificationPreferences,
    notificationPreferences,
    projects,
    registerCurrentDeviceForPush,
    reports,
    sendDigest,
    unregisterCurrentDeviceForPush,
    updateNotificationPreferences,
  } = useKompleteFlow();
  const { t } = useI18n();

  const [draft, setDraft] = useState<EditableNotificationPreferences | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [activeTab, setActiveTab] =
    useState<NotificationSettingsTab>("mobile");
  const [digestMessage, setDigestMessage] = useState<string | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasCheckedCurrentDevicePushRef = useRef(false);

  useEffect(() => {
    if (!notificationPreferences && !isNotificationPreferencesLoading) {
      void loadNotificationPreferences();
    }
    // loadNotificationPreferences comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNotificationPreferencesLoading, notificationPreferences]);

  useEffect(() => {
    if (!notificationPreferences) {
      return;
    }
    setDraft(editableNotificationPreferences(notificationPreferences));
  }, [notificationPreferences]);

  const emailAvailable = Boolean(currentUser?.email);
  const canEdit =
    Boolean(draft) && !isNotificationPreferencesLoading && !busy && !pushBusy;
  const effectiveDraft = draft ?? {
    email_enabled: false,
    invite_emails: false,
    assignment_emails: false,
    comment_emails: false,
    attachment_emails: false,
    project_digest_emails: false,
    stage_change_emails: false,
    managed_project_assignment_emails: false,
    managed_project_comment_emails: false,
    managed_project_attachment_emails: false,
    managed_project_stage_change_emails: false,
    managed_project_task_update_emails: false,
    managed_project_access_emails: false,
    managed_project_settings_emails: false,
    push_enabled: false,
    invite_push: false,
    assignment_push: false,
    comment_push: false,
    attachment_push: false,
    stage_change_push: false,
    managed_project_assignment_push: false,
    managed_project_comment_push: false,
    managed_project_attachment_push: false,
    managed_project_stage_change_push: false,
    managed_project_task_update_push: false,
    managed_project_access_push: false,
    managed_project_settings_push: false,
  };
  const canViewManagedProjectNotifications =
    activeCompanyRole === "admin" &&
    projects.some(
      (project) =>
        project.viewer_role === "owner" ||
        project.viewer_role === "manager" ||
        canManageProject(project.id),
    );
  const activeCompany =
    companies.find((company) => company.company.id === activeCompanyId)
      ?.company ?? null;

  const tabs = useMemo(
    () => [
      {
        key: "mobile" as const,
        label: t("notifications.mobileTab"),
      },
      {
        key: "email" as const,
        label: t("notifications.emailTab"),
      },
      {
        key: "digest" as const,
        label: t("notifications.digestTab"),
      },
    ],
    [t],
  );
  const emailGroups = useMemo(
    () => [
      {
        key: "invite_emails" as const,
        title: t("notifications.inviteEmails"),
        description: t("notifications.inviteEmailsCopy"),
      },
      {
        key: "assignment_emails" as const,
        title: t("notifications.assignmentEmails"),
        description: t("notifications.assignmentEmailsCopy"),
      },
      {
        key: "comment_emails" as const,
        title: t("notifications.commentEmails"),
        description: t("notifications.commentEmailsCopy"),
      },
      {
        key: "attachment_emails" as const,
        title: t("notifications.attachmentEmails"),
        description: t("notifications.attachmentEmailsCopy"),
      },
      {
        key: "stage_change_emails" as const,
        title: t("notifications.stageChangeEmails"),
        description: t("notifications.stageChangeEmailsCopy"),
      },
    ],
    [t],
  );
  const managedEmailGroups = useMemo(
    () => [
      {
        key: "managed_project_assignment_emails" as const,
        title: t("notifications.managedProjectAssignmentEmails"),
        description: t("notifications.managedProjectAssignmentEmailsCopy"),
      },
      {
        key: "managed_project_comment_emails" as const,
        title: t("notifications.managedProjectCommentEmails"),
        description: t("notifications.managedProjectCommentEmailsCopy"),
      },
      {
        key: "managed_project_attachment_emails" as const,
        title: t("notifications.managedProjectAttachmentEmails"),
        description: t("notifications.managedProjectAttachmentEmailsCopy"),
      },
      {
        key: "managed_project_stage_change_emails" as const,
        title: t("notifications.managedProjectStageChangeEmails"),
        description: t("notifications.managedProjectStageChangeEmailsCopy"),
      },
      {
        key: "managed_project_task_update_emails" as const,
        title: t("notifications.managedProjectTaskUpdateEmails"),
        description: t("notifications.managedProjectTaskUpdateEmailsCopy"),
      },
      {
        key: "managed_project_access_emails" as const,
        title: t("notifications.managedProjectAccessEmails"),
        description: t("notifications.managedProjectAccessEmailsCopy"),
      },
      {
        key: "managed_project_settings_emails" as const,
        title: t("notifications.managedProjectSettingsEmails"),
        description: t("notifications.managedProjectSettingsEmailsCopy"),
      },
    ],
    [t],
  );
  const pushGroups = useMemo(
    () => [
      {
        key: "invite_push" as const,
        title: t("notifications.invitePush"),
        description: t("notifications.invitePushCopy"),
      },
      {
        key: "assignment_push" as const,
        title: t("notifications.assignmentPush"),
        description: t("notifications.assignmentPushCopy"),
      },
      {
        key: "comment_push" as const,
        title: t("notifications.commentPush"),
        description: t("notifications.commentPushCopy"),
      },
      {
        key: "attachment_push" as const,
        title: t("notifications.attachmentPush"),
        description: t("notifications.attachmentPushCopy"),
      },
      {
        key: "stage_change_push" as const,
        title: t("notifications.stageChangePush"),
        description: t("notifications.stageChangePushCopy"),
      },
    ],
    [t],
  );
  const managedPushGroups = useMemo(
    () => [
      {
        key: "managed_project_assignment_push" as const,
        title: t("notifications.managedProjectAssignmentPush"),
        description: t("notifications.managedProjectAssignmentPushCopy"),
      },
      {
        key: "managed_project_comment_push" as const,
        title: t("notifications.managedProjectCommentPush"),
        description: t("notifications.managedProjectCommentPushCopy"),
      },
      {
        key: "managed_project_attachment_push" as const,
        title: t("notifications.managedProjectAttachmentPush"),
        description: t("notifications.managedProjectAttachmentPushCopy"),
      },
      {
        key: "managed_project_stage_change_push" as const,
        title: t("notifications.managedProjectStageChangePush"),
        description: t("notifications.managedProjectStageChangePushCopy"),
      },
      {
        key: "managed_project_task_update_push" as const,
        title: t("notifications.managedProjectTaskUpdatePush"),
        description: t("notifications.managedProjectTaskUpdatePushCopy"),
      },
      {
        key: "managed_project_access_push" as const,
        title: t("notifications.managedProjectAccessPush"),
        description: t("notifications.managedProjectAccessPushCopy"),
      },
      {
        key: "managed_project_settings_push" as const,
        title: t("notifications.managedProjectSettingsPush"),
        description: t("notifications.managedProjectSettingsPushCopy"),
      },
    ],
    [t],
  );
  const digestPreview = useMemo(() => {
    const trackedProjects =
      reports.length > 0
        ? reports
        : projects.map((project) => ({
            project_id: project.id,
            project_name: project.name,
            item_count: 0,
            completion_pct: 0,
            overdue_count: 0,
            stage_counts: [],
          }));
    const trackedItemCount = trackedProjects.reduce(
      (total, report) => total + report.item_count,
      0,
    );
    const overdueItemCount = trackedProjects.reduce(
      (total, report) => total + report.overdue_count,
      0,
    );
    const weightedCompletion =
      trackedItemCount === 0
        ? 0
        : Math.round(
            trackedProjects.reduce(
              (total, report) =>
                total + report.item_count * report.completion_pct,
              0,
            ) / trackedItemCount,
          );

    return {
      trackedProjects: trackedProjects
        .slice()
        .sort((left, right) => {
          if (right.overdue_count !== left.overdue_count) {
            return right.overdue_count - left.overdue_count;
          }
          if (left.completion_pct !== right.completion_pct) {
            return left.completion_pct - right.completion_pct;
          }
          return left.project_name.localeCompare(right.project_name);
        })
        .slice(0, 3),
      projectCount: trackedProjects.length,
      trackedItemCount,
      overdueItemCount,
      weightedCompletion,
    };
  }, [projects, reports]);
  const digestStatus = getDigestStatusMessage({
    emailAvailable,
    emailEnabled: effectiveDraft.email_enabled,
    digestEnabled: effectiveDraft.project_digest_emails,
    isAdmin: activeCompanyRole === "admin",
    recipientEmail: currentUser?.email,
    t,
  });
  const canSendDigest =
    activeCompanyRole === "admin" &&
    emailAvailable &&
    effectiveDraft.email_enabled &&
    effectiveDraft.project_digest_emails &&
    !busy &&
    !digestBusy;

  useEffect(() => {
    if (!notificationPreferences?.push_enabled) {
      hasCheckedCurrentDevicePushRef.current = false;
    }
  }, [notificationPreferences?.push_enabled]);

  useEffect(() => {
    if (
      activeTab !== "mobile" ||
      !effectiveDraft.push_enabled ||
      !notificationPreferences?.push_enabled ||
      hasCheckedCurrentDevicePushRef.current
    ) {
      return;
    }

    hasCheckedCurrentDevicePushRef.current = true;
    let mounted = true;
    setError(null);
    setPushMessage(null);
    setPushBusy(true);
    void registerCurrentDeviceForPush()
      .then((result) => {
        if (!mounted) {
          return;
        }
        if (result.status === "registered") {
          setPushMessage(t("notifications.pushRegistered"));
          return;
        }
        const messageByStatus = {
          denied: t("notifications.pushDenied"),
          "missing-project-id": t("notifications.pushMissingProject"),
          unsupported: t("notifications.pushUnsupported"),
        } as const;
        setError(messageByStatus[result.status]);
      })
      .catch((nextError) => {
        if (!mounted) {
          return;
        }
        setError(
          nextError instanceof Error
            ? nextError.message
            : t("notifications.pushRegisterFailed"),
        );
      })
      .finally(() => {
        if (mounted) {
          setPushBusy(false);
        }
      });

    return () => {
      mounted = false;
      hasCheckedCurrentDevicePushRef.current = false;
      setPushBusy(false);
    };
  }, [
    activeTab,
    effectiveDraft.push_enabled,
    notificationPreferences?.push_enabled,
    registerCurrentDeviceForPush,
    t,
  ]);

  async function persistPreferencePatch(
    patch: NotificationPreferencesInput,
  ): Promise<NotificationPreferences | null> {
    const previousDraft = draft;
    setError(null);
    setDraft((previous) =>
      previous
        ? {
            ...previous,
            ...patch,
          }
        : previous,
    );
    try {
      setBusy(true);
      const saved = await updateNotificationPreferences(patch);
      setDraft(editableNotificationPreferences(saved));
      return saved;
    } catch (nextError) {
      setDraft(previousDraft);
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("notifications.updateFailed"),
      );
      return null;
    } finally {
      setBusy(false);
    }
  }

  function persistBooleanPreference(
    key: EditableNotificationPreferenceKey,
    value: boolean,
  ) {
    void persistPreferencePatch({
      [key]: value,
    } as NotificationPreferencesInput);
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-12 pt-4"
        contentContainerStyle={withWebContentFrame()}
      >
        <View className="px-1">
          <Typography variant="h1">
            {t("settings.notifications")}
          </Typography>
          <Typography variant="body" className="mt-2 text-muted-foreground">
            {t("notifications.settingsCopy")}
          </Typography>
          <Typography variant="caption" className="mt-3">
            {t("notifications.accountEmail", {
              email:
                currentUser?.email ?? t("notifications.noEmailConfigured"),
            })}
          </Typography>
        </View>

        <View
          accessibilityLabel={t("notifications.tabs")}
          className="flex-row rounded-full border border-border bg-muted/10 p-1"
        >
          {tabs.map((tab) => (
            <NotificationSettingsTabButton
              active={activeTab === tab.key}
              key={tab.key}
              label={tab.label}
              onPress={() => setActiveTab(tab.key)}
            />
          ))}
        </View>

        {activeTab === "mobile" ? (
          <View className="gap-4">
            <Typography variant="h3">{t("notifications.mobileDelivery")}</Typography>
            <PreferenceRow
              description={t("notifications.pushNotificationsCopy")}
              disabled={!canEdit}
              label={t("notifications.pushNotifications")}
              testID="push-enabled-toggle"
              value={effectiveDraft.push_enabled}
              onValueChange={async (nextValue) => {
                setError(null);
                setPushMessage(null);
                if (!nextValue) {
                  hasCheckedCurrentDevicePushRef.current = false;
                  setPushBusy(true);
                  const saved = await persistPreferencePatch({
                    push_enabled: false,
                  });
                  try {
                    if (saved) {
                      await unregisterCurrentDeviceForPush();
                    }
                  } catch (nextError) {
                    setError(
                      nextError instanceof Error
                        ? nextError.message
                        : t("notifications.pushRegisterFailed"),
                    );
                  } finally {
                    setPushBusy(false);
                  }
                  return;
                }

                try {
                  setPushBusy(true);
                  const result = await registerCurrentDeviceForPush();
                  if (result.status === "registered") {
                    hasCheckedCurrentDevicePushRef.current = true;
                    const saved = await persistPreferencePatch({
                      push_enabled: true,
                    });
                    if (saved) {
                      setPushMessage(t("notifications.pushRegistered"));
                    } else {
                      await unregisterCurrentDeviceForPush().catch(
                        () => undefined,
                      );
                    }
                    return;
                  }
                  const messageByStatus = {
                    denied: t("notifications.pushDenied"),
                    "missing-project-id": t("notifications.pushMissingProject"),
                    unsupported: t("notifications.pushUnsupported"),
                  } as const;
                  setError(messageByStatus[result.status]);
                } catch (nextError) {
                  setError(
                    nextError instanceof Error
                      ? nextError.message
                      : t("notifications.pushRegisterFailed"),
                  );
                } finally {
                  setPushBusy(false);
                }
              }}
            />

            <View className="mt-4 gap-3">
              <Typography variant="label">
                {t("notifications.personalNotifications")}
              </Typography>
              {pushGroups.map((group) => (
                <PreferenceRow
                  key={group.key}
                  description={group.description}
                  disabled={!effectiveDraft.push_enabled || !canEdit}
                  label={group.title}
                  testID={`${group.key}-toggle`}
                  value={effectiveDraft[group.key]}
                  onValueChange={(nextValue) => {
                    persistBooleanPreference(group.key, nextValue);
                  }}
                />
              ))}
            </View>

            {canViewManagedProjectNotifications ? (
              <View className="mt-5 gap-3">
                <Typography variant="label">
                  {t("notifications.managedProjectNotifications")}
                </Typography>
                {managedPushGroups.map((group) => (
                  <PreferenceRow
                    key={group.key}
                    description={group.description}
                    disabled={!effectiveDraft.push_enabled || !canEdit}
                    label={group.title}
                    testID={`${group.key}-toggle`}
                    value={effectiveDraft[group.key]}
                    onValueChange={(nextValue) => {
                      persistBooleanPreference(group.key, nextValue);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {activeTab === "email" ? (
          <View className="gap-4">
            <Typography variant="h3">{t("notifications.emailDelivery")}</Typography>
            <PreferenceRow
              description={t("notifications.emailNotificationsCopy")}
              disabled={!emailAvailable || !canEdit}
              label={t("notifications.emailNotifications")}
              testID="email-enabled-toggle"
              value={effectiveDraft.email_enabled}
              onValueChange={(nextValue) => {
                persistBooleanPreference("email_enabled", nextValue);
              }}
            />

            {!emailAvailable ? (
              <Typography variant="body" className="text-destructive">
                {t("notifications.emailUnavailable")}
              </Typography>
            ) : null}

            <Typography variant="label">
              {t("notifications.personalNotifications")}
            </Typography>
            {emailGroups.map((group) => (
              <PreferenceRow
                key={group.key}
                description={group.description}
                disabled={
                  !emailAvailable || !effectiveDraft.email_enabled || !canEdit
                }
                label={group.title}
                testID={`${group.key}-toggle`}
                value={effectiveDraft[group.key]}
                onValueChange={(nextValue) => {
                  persistBooleanPreference(group.key, nextValue);
                }}
              />
            ))}

            {canViewManagedProjectNotifications ? (
              <View className="mt-2 gap-3">
                <Typography variant="label">
                  {t("notifications.managedProjectNotifications")}
                </Typography>
                {managedEmailGroups.map((group) => (
                  <PreferenceRow
                    key={group.key}
                    description={group.description}
                    disabled={
                      !emailAvailable || !effectiveDraft.email_enabled || !canEdit
                    }
                    label={group.title}
                    testID={`${group.key}-toggle`}
                    value={effectiveDraft[group.key]}
                    onValueChange={(nextValue) => {
                      persistBooleanPreference(group.key, nextValue);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {activeTab === "digest" ? (
          <View className="gap-4">
            <Typography variant="h3">{t("notifications.digestPreview")}</Typography>
            <Typography variant="body" className="mt-2 text-muted-foreground">
              {digestStatus}
            </Typography>

            <PreferenceRow
              description={t("notifications.projectDigestsCopy")}
              disabled={!emailAvailable || !effectiveDraft.email_enabled || !canEdit}
              label={t("notifications.projectDigests")}
              testID="project_digest_emails-toggle"
              value={effectiveDraft.project_digest_emails}
              onValueChange={(nextValue) => {
                persistBooleanPreference("project_digest_emails", nextValue);
              }}
            />

            <View className="mt-4 flex-row flex-wrap gap-3">
              <DigestMetric
                label={t("common.company")}
                value={activeCompany?.name ?? t("notifications.noActiveCompany")}
              />
              <DigestMetric
                label={t("tabs.projects")}
                value={t("notifications.projectsCount", {
                  count: digestPreview.projectCount,
                  unit:
                    digestPreview.projectCount === 1
                      ? t("common.project")
                      : t("common.projects"),
                })}
              />
              <DigestMetric
                label={t("notifications.trackedItems")}
                value={t("notifications.projectsCount", {
                  count: digestPreview.trackedItemCount,
                  unit:
                    digestPreview.trackedItemCount === 1
                      ? t("common.item")
                      : t("common.items"),
                })}
              />
              <DigestMetric
                label={t("notifications.projectCompletion")}
                value={`${digestPreview.weightedCompletion}%`}
              />
              <DigestMetric
                label={t("reports.overdue")}
                value={t("notifications.projectsCount", {
                  count: digestPreview.overdueItemCount,
                  unit:
                    digestPreview.overdueItemCount === 1
                      ? t("common.item")
                      : t("common.items"),
                })}
              />
            </View>

            <View className="mt-4 gap-3">
              {digestPreview.trackedProjects.length === 0 ? (
                <Typography
                  variant="body"
                  className="text-muted-foreground italic text-center"
                >
                  {t("notifications.noProjects")}
                </Typography>
              ) : (
                digestPreview.trackedProjects.map((project) => (
                  <Card key={project.project_id} className="px-4 py-3">
                    <Typography variant="body" className="font-semibold">
                      {project.project_name}
                    </Typography>
                    <Typography variant="caption" className="mt-1">
                      {t("notifications.trackedProjectSummary", {
                        items: project.item_count,
                        itemUnit: project.item_count === 1 ? "item" : "items",
                        completion: project.completion_pct,
                        overdue: project.overdue_count,
                      })}
                    </Typography>
                  </Card>
                ))
              )}
            </View>

            <Button
              accessibilityLabel="Send digest now"
              className="mt-4"
              variant="secondary"
              disabled={!canSendDigest}
              onPress={async () => {
                if (!activeCompanyId) {
                  return;
                }
                try {
                  setDigestBusy(true);
                  setError(null);
                  setDigestMessage(null);
                  const delivery = await sendDigest(activeCompanyId);
                  setDigestMessage(
                    t("notifications.digestSent", {
                      email: delivery.recipient_email,
                      projects: delivery.project_count,
                      items: delivery.item_count,
                    }),
                  );
                } catch (nextError) {
                  setError(
                    nextError instanceof Error
                      ? nextError.message
                      : t("notifications.sendDigestFailed"),
                  );
                } finally {
                  setDigestBusy(false);
                }
              }}
              label={
                digestBusy
                  ? t("notifications.sendingDigest")
                  : t("notifications.sendDigest")
              }
            />
          </View>
        ) : null}

        {error ? (
          <Typography
            variant="caption"
            className="mt-4 text-destructive text-center"
          >
            {error}
          </Typography>
        ) : null}
        {activeTab === "digest" && digestMessage ? (
          <Typography
            variant="caption"
            className="mt-4 text-primary text-center"
          >
            {digestMessage}
          </Typography>
        ) : null}
        {activeTab === "mobile" && pushMessage ? (
          <Typography
            variant="caption"
            className="mt-4 text-primary text-center"
          >
            {pushMessage}
          </Typography>
        ) : null}
        {notificationPreferences?.updated_at ? (
          <Typography
            variant="caption"
            className="mt-4 text-muted-foreground text-center"
          >
            {t("notifications.lastUpdated", {
              date: formatUpdatedAt(notificationPreferences.updated_at),
            })}
          </Typography>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function editableNotificationPreferences(
  preferences: NotificationPreferences,
): EditableNotificationPreferences {
  return {
    email_enabled: preferences.email_enabled,
    invite_emails: preferences.invite_emails,
    assignment_emails: preferences.assignment_emails,
    comment_emails: preferences.comment_emails,
    attachment_emails: preferences.attachment_emails,
    project_digest_emails: preferences.project_digest_emails,
    stage_change_emails: preferences.stage_change_emails,
    managed_project_assignment_emails:
      preferences.managed_project_assignment_emails,
    managed_project_comment_emails: preferences.managed_project_comment_emails,
    managed_project_attachment_emails:
      preferences.managed_project_attachment_emails,
    managed_project_stage_change_emails:
      preferences.managed_project_stage_change_emails,
    managed_project_task_update_emails:
      preferences.managed_project_task_update_emails,
    managed_project_access_emails: preferences.managed_project_access_emails,
    managed_project_settings_emails:
      preferences.managed_project_settings_emails,
    push_enabled: preferences.push_enabled,
    invite_push: preferences.invite_push,
    assignment_push: preferences.assignment_push,
    comment_push: preferences.comment_push,
    attachment_push: preferences.attachment_push,
    stage_change_push: preferences.stage_change_push,
    managed_project_assignment_push: preferences.managed_project_assignment_push,
    managed_project_comment_push: preferences.managed_project_comment_push,
    managed_project_attachment_push: preferences.managed_project_attachment_push,
    managed_project_stage_change_push:
      preferences.managed_project_stage_change_push,
    managed_project_task_update_push:
      preferences.managed_project_task_update_push,
    managed_project_access_push: preferences.managed_project_access_push,
    managed_project_settings_push: preferences.managed_project_settings_push,
  };
}

function DigestMetric({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-[132px] flex-1 rounded-2xl border border-border bg-muted/5 px-4 py-3">
      <Typography variant="label" className="text-[10px]">
        {label}
      </Typography>
      <Typography variant="body" className="mt-1 font-semibold">
        {value}
      </Typography>
    </View>
  );
}

function NotificationSettingsTabButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={`Open ${label} tab`}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className={[
        "flex-1 items-center rounded-full border px-3 py-3",
        active ? "border-primary/20 bg-primary/10" : "border-transparent",
      ].join(" ")}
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

function PreferenceRow({
  label,
  description,
  value,
  disabled,
  onValueChange,
  testID,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <View className="rounded-[22px] border border-border bg-muted/5 p-4">
      <View className="flex-row items-start justify-between gap-4">
        <View className="flex-1">
          <Typography variant="body" className="font-semibold">
            {label}
          </Typography>
          <Typography
            variant="body"
            className="mt-1 text-muted-foreground leading-6"
          >
            {description}
          </Typography>
        </View>
        <Switch
          accessibilityLabel={testID}
          disabled={disabled}
          ios_backgroundColor={theme.border}
          onValueChange={onValueChange}
          thumbColor={value ? theme.card : "#FFFFFF"}
          trackColor={{ false: theme.border, true: theme.primary }}
          value={value}
        />
      </View>
    </View>
  );
}

function formatUpdatedAt(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString();
}

function getDigestStatusMessage({
  emailAvailable,
  emailEnabled,
  digestEnabled,
  isAdmin,
  recipientEmail,
  t,
}: {
  emailAvailable: boolean;
  emailEnabled: boolean;
  digestEnabled: boolean;
  isAdmin: boolean;
  recipientEmail?: string;
  t: ReturnType<typeof useI18n>["t"];
}) {
  if (!isAdmin) {
    return t("notifications.onlyAdmins");
  }
  if (!emailAvailable) {
    return t("notifications.addEmail");
  }
  if (!emailEnabled) {
    return t("notifications.emailDisabled");
  }
  if (!digestEnabled) {
    return t("notifications.digestDisabled");
  }
  return t("notifications.digestReady", {
    email: recipientEmail ?? t("notifications.noEmailConfigured"),
  });
}
