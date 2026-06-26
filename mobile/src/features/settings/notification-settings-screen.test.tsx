import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';

import { createDemoWorkspaceSeed } from '@/demo/workspace-seed';
import { NotificationSettingsScreen } from '@/features/settings/notification-settings-screen';
import { I18nProvider } from '@/i18n/i18n-provider';
import { KompleteFlowProvider } from '@/state/kompleteflow-provider';
import { createDemoSeed } from '@/test-utils/demo-data';
import { createMockKompleteFlowApiClient } from '@/test-utils/mock-client';
import { renderWithProviders } from '@/test-utils/render';

describe('NotificationSettingsScreen', () => {
  it('loads and auto-saves notification preferences', async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const registerPushToken = jest.fn(baseClient.registerPushToken);
    const updateNotificationPreferences = jest.fn(baseClient.updateNotificationPreferences);
    renderWithProviders(<NotificationSettingsScreen />, {
      client: {
        ...baseClient,
        registerPushToken,
        updateNotificationPreferences,
      },
      seed,
    });

    await waitFor(() => {
      expect(screen.getByLabelText('push-enabled-toggle').props.value).toBe(false);
    });

    expect(screen.getByText('Mobile notifications')).toBeOnTheScreen();
    expect(screen.getByText('Personal notifications')).toBeOnTheScreen();
    expect(screen.getByText('Projects you manage')).toBeOnTheScreen();
    expect(screen.queryByText('Next digest preview')).toBeNull();
    expect(screen.queryByLabelText('email-enabled-toggle')).toBeNull();

    fireEvent(screen.getByLabelText('push-enabled-toggle'), 'valueChange', true);

    await waitFor(() => {
      expect(registerPushToken).toHaveBeenCalledWith("acc_test", {
        token: "ExponentPushToken[test]",
        platform: expect.any(String),
      });
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        push_enabled: true,
      });
      expect(screen.getByText('Mobile push notifications are ready on this device.')).toBeOnTheScreen();
      expect(screen.getByLabelText('push-enabled-toggle').props.value).toBe(true);
    });
    await expect(
      baseClient.getNotificationPreferences("acc_test"),
    ).resolves.toMatchObject({
      push_enabled: true,
      email_enabled: true,
      invite_emails: true,
      comment_emails: true,
      attachment_emails: true,
      project_digest_emails: false,
      stage_change_emails: true,
    });

    fireEvent(screen.getByLabelText('stage_change_push-toggle'), 'valueChange', false);
    await waitFor(() => {
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        stage_change_push: false,
      });
      expect(screen.getByLabelText('stage_change_push-toggle').props.value).toBe(false);
    });

    fireEvent(screen.getByLabelText('managed_project_task_update_push-toggle'), 'valueChange', true);
    await waitFor(() => {
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        managed_project_task_update_push: true,
      });
      expect(screen.getByLabelText('managed_project_task_update_push-toggle').props.value).toBe(true);
    });

    fireEvent.press(screen.getByLabelText('Open Email tab'));

    await waitFor(() => {
      expect(screen.getByLabelText('email-enabled-toggle').props.value).toBe(true);
    });
    expect(screen.getAllByText('Task assignments').length).toBeGreaterThan(0);
    expect(screen.getByText('Projects you manage')).toBeOnTheScreen();

    fireEvent(screen.getByLabelText('comment_emails-toggle'), 'valueChange', false);
    await waitFor(() => {
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        comment_emails: false,
      });
      expect(screen.getByLabelText('comment_emails-toggle').props.value).toBe(false);
    });
    await expect(
      baseClient.getNotificationPreferences("acc_test"),
    ).resolves.toMatchObject({
      email_enabled: true,
      invite_emails: true,
      assignment_emails: true,
      comment_emails: false,
      attachment_emails: true,
      project_digest_emails: false,
      stage_change_emails: true,
      push_enabled: true,
      stage_change_push: false,
      managed_project_task_update_push: true,
    });

    fireEvent(screen.getByLabelText('managed_project_access_emails-toggle'), 'valueChange', true);
    await waitFor(() => {
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        managed_project_access_emails: true,
      });
      expect(screen.getByLabelText('managed_project_access_emails-toggle').props.value).toBe(true);
    });

    fireEvent.press(screen.getByLabelText('Open Digest tab'));

    await waitFor(() => {
      expect(screen.getByText('Next digest preview')).toBeOnTheScreen();
    });
    expect(screen.getByText('Komplete Labs')).toBeOnTheScreen();
    expect(screen.getByText('2 projects')).toBeOnTheScreen();
    expect(screen.getByText('4 items')).toBeOnTheScreen();
    expect(screen.getByText('25%')).toBeOnTheScreen();
    expect(screen.getByText('Turn on project digests to receive this project summary by email.')).toBeOnTheScreen();

    fireEvent(screen.getByLabelText('project_digest_emails-toggle'), 'valueChange', true);

    await waitFor(() => {
      expect(updateNotificationPreferences).toHaveBeenCalledWith("acc_test", {
        project_digest_emails: true,
      });
      expect(screen.getByLabelText('project_digest_emails-toggle').props.value).toBe(true);
      expect(screen.getByText('Project digests are ready to send to manager@example.com.')).toBeOnTheScreen();
    });
    await expect(
      baseClient.getNotificationPreferences("acc_test"),
    ).resolves.toMatchObject({
      email_enabled: true,
      invite_emails: true,
      assignment_emails: true,
      comment_emails: false,
      attachment_emails: true,
      project_digest_emails: true,
      stage_change_emails: true,
      push_enabled: true,
      stage_change_push: false,
      managed_project_task_update_push: true,
      managed_project_access_emails: true,
    });
    expect(screen.queryByLabelText('Save notification preferences')).toBeNull();

    fireEvent.press(screen.getByLabelText('Send digest now'));

    await waitFor(() => {
      expect(screen.getByText('Digest sent to manager@example.com with 2 projects and 4 tracked items.')).toBeOnTheScreen();
    });
  });

  it('shows a user-scoped digest preview', async () => {
    renderWithProviders(<NotificationSettingsScreen />, {
      seed: createMemberSeed(),
    });

    expect(screen.queryByText('Projects you manage')).toBeNull();

    fireEvent.press(screen.getByLabelText('Open Digest tab'));

    await waitFor(() => {
      expect(screen.getByText('Next digest preview')).toBeOnTheScreen();
    });

    expect(screen.getByText('1 project')).toBeOnTheScreen();
    expect(screen.getByText('3 items')).toBeOnTheScreen();
    expect(screen.getByText('33%')).toBeOnTheScreen();
    expect(screen.getByText('Only company admins can send company-wide project digests.')).toBeOnTheScreen();
    expect(screen.getByText('Mobile Launch')).toBeOnTheScreen();
    expect(screen.queryByText('Ops Readiness')).toBeNull();
  });

  it('hides managed project notifications from company members', async () => {
    renderWithProviders(<NotificationSettingsScreen />, {
      seed: createProjectManagerCompanyMemberSeed(),
    });

    await waitFor(() => {
      expect(screen.getByLabelText('push-enabled-toggle').props.value).toBe(false);
    });

    expect(screen.queryByText('Projects you manage')).toBeNull();
    expect(screen.queryByLabelText('managed_project_task_update_push-toggle')).toBeNull();

    fireEvent.press(screen.getByLabelText('Open Email tab'));

    await waitFor(() => {
      expect(screen.getByLabelText('email-enabled-toggle').props.value).toBe(true);
    });
    expect(screen.queryByText('Projects you manage')).toBeNull();
    expect(screen.queryByLabelText('managed_project_access_emails-toggle')).toBeNull();
  });

  it('keeps mobile push disabled when notification permission is denied', async () => {
    jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({
      status: "denied",
    } as Awaited<ReturnType<typeof Notifications.requestPermissionsAsync>>);
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const registerPushToken = jest.fn(baseClient.registerPushToken);
    renderWithProviders(<NotificationSettingsScreen />, {
      client: {
        ...baseClient,
        registerPushToken,
      },
      seed,
    });

    await waitFor(() => {
      expect(screen.getByLabelText('push-enabled-toggle').props.value).toBe(false);
    });

    fireEvent(screen.getByLabelText('push-enabled-toggle'), 'valueChange', true);

    await waitFor(() => {
      expect(screen.getByText('Notification permission was denied.')).toBeOnTheScreen();
      expect(screen.getByLabelText('push-enabled-toggle').props.value).toBe(false);
    });
    expect(registerPushToken).not.toHaveBeenCalled();
  });

  it('registers this device when account-level push is already enabled', async () => {
    const seed = createDemoSeed();
    const workspaceSeed = createDemoWorkspaceSeed(seed);
    workspaceSeed.notificationPreferences = {
      ...workspaceSeed.notificationPreferences,
      push_enabled: true,
    };
    const baseClient = createMockKompleteFlowApiClient(seed);
    await baseClient.updateNotificationPreferences("acc_test", {
      push_enabled: true,
    });
    const registerPushToken = jest.fn(baseClient.registerPushToken);

    render(
      <I18nProvider initialSystemLocale="en">
        <KompleteFlowProvider
          auth={{
            isLoaded: true,
            isSignedIn: true,
            activeCompanyId: workspaceSeed.activeCompanyId,
            getToken: async () => "acc_test",
            signOut: async () => undefined,
            setActiveCompany: async () => undefined,
          }}
          client={{
            ...baseClient,
            registerPushToken,
          }}
          seed={workspaceSeed}
        >
          <NotificationSettingsScreen />
        </KompleteFlowProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(registerPushToken).toHaveBeenCalledWith("acc_test", {
        token: "ExponentPushToken[test]",
        platform: expect.any(String),
      });
      expect(screen.getByText('Mobile push notifications are ready on this device.')).toBeOnTheScreen();
    });
  });

  it('clears auto-registration busy state when leaving the mobile tab', async () => {
    const seed = createDemoSeed();
    const workspaceSeed = createDemoWorkspaceSeed(seed);
    workspaceSeed.notificationPreferences = {
      ...workspaceSeed.notificationPreferences,
      push_enabled: true,
    };
    const baseClient = createMockKompleteFlowApiClient(seed);
    await baseClient.updateNotificationPreferences("acc_test", {
      push_enabled: true,
    });
    let resolveToken!: (
      value: Awaited<ReturnType<typeof Notifications.getExpoPushTokenAsync>>,
    ) => void;
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveToken = resolve;
          }),
      );

    render(
      <I18nProvider initialSystemLocale="en">
        <KompleteFlowProvider
          auth={{
            isLoaded: true,
            isSignedIn: true,
            activeCompanyId: workspaceSeed.activeCompanyId,
            getToken: async () => "acc_test",
            signOut: async () => undefined,
            setActiveCompany: async () => undefined,
          }}
          client={baseClient}
          seed={workspaceSeed}
        >
          <NotificationSettingsScreen />
        </KompleteFlowProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalled();
      expect(screen.getByLabelText('push-enabled-toggle').props.disabled).toBe(true);
    });

    fireEvent.press(screen.getByLabelText('Open Email tab'));

    await waitFor(() => {
      expect(screen.getByLabelText('email-enabled-toggle').props.disabled).toBe(false);
    });

    resolveToken({
      data: "ExponentPushToken[test]",
    } as Awaited<ReturnType<typeof Notifications.getExpoPushTokenAsync>>);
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

function createProjectManagerCompanyMemberSeed() {
  const seed = createMemberSeed();
  const projectId = "prj_000001";
  const snapshot = seed.projectSnapshots[projectId];

  if (!snapshot) {
    throw new Error("Expected demo seed project.");
  }

  seed.projectSnapshots[projectId] = {
    ...snapshot,
    members: snapshot.members.map((member) =>
      member.user_id === seed.currentUser.id
        ? {
            ...member,
            role: "manager" as const,
          }
        : member,
    ),
  };

  return seed;
}
