import React, { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Globe,
  Mail,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react-native";
import { isClerkAPIResponseError, useOrganization } from "@clerk/clerk-expo";

import { KompleteFlowApiError } from "@/api/client";
import type { CompanyMemberView, CompanyRole } from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { Typography } from "@/components/ui/typography";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useCompanyDirectory } from "@/hooks/use-company-directory";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { getUserDisplayName, getUserSecondaryName } from "@/lib/user-identity";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type CompanyAdminScreenProps = {
  onAddMember?: () => void;
};

export function CompanyAdminScreen({
  onAddMember,
}: CompanyAdminScreenProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const {
    activeCompanyId,
    activeCompanyRole,
    companies,
    currentUser,
    updateCompanyMemberRole,
  } = useKompleteFlow();
  const {
    members,
    query,
    setQuery,
    totalCount,
    hasMore,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error: directoryError,
    loadMore,
    refresh,
    setMemberRole,
  } = useCompanyDirectory({
    companyId: activeCompanyId,
    enabled: activeCompanyRole === "admin",
  });
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeCompany = companies.find(
    (candidate) => candidate.company.id === activeCompanyId,
  )?.company;
  const sortedMembers = useMemo(
    () =>
      [...members].sort((left, right) => {
        const leftIsCurrentUser = left.user_id === currentUser?.id ? 1 : 0;
        const rightIsCurrentUser = right.user_id === currentUser?.id ? 1 : 0;
        if (leftIsCurrentUser !== rightIsCurrentUser) {
          return rightIsCurrentUser - leftIsCurrentUser;
        }

        const leftIsAdmin = left.role === "admin" ? 1 : 0;
        const rightIsAdmin = right.role === "admin" ? 1 : 0;
        if (leftIsAdmin !== rightIsAdmin) {
          return rightIsAdmin - leftIsAdmin;
        }

        const leftLabel = left.email ?? left.username ?? left.user_id;
        const rightLabel = right.email ?? right.username ?? right.user_id;
        return leftLabel.localeCompare(rightLabel);
      }),
    [currentUser?.id, members],
  );
  const adminCount = sortedMembers.filter(
    (member) => member.role === "admin",
  ).length;

  async function handleRoleChange(
    member: CompanyMemberView,
    nextRole: CompanyRole,
  ) {
    if (member.role === nextRole) {
      return;
    }

    try {
      setBusyUserId(member.user_id);
      setError(null);
      await updateCompanyMemberRole(member.user_id, nextRole);
      setMemberRole(member.user_id, nextRole);
    } catch (nextError) {
      if (nextError instanceof KompleteFlowApiError && nextError.status === 409) {
        setError(t("company.adminRequired"));
        return;
      }
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("company.updateAccessFailed"),
      );
    } finally {
      setBusyUserId((current) => (current === member.user_id ? null : current));
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <FlatList
        automaticallyAdjustKeyboardInsets
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-12 pt-4"
        contentContainerStyle={withWebContentFrame()}
        data={sortedMembers}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(member) => member.user_id}
        ListHeaderComponent={
          <View className="gap-5">
            <Card className="p-5">
              <Typography variant="label">{t("company.workspaceAccess")}</Typography>
              <Typography variant="h1" className="mt-2">
                {t("settings.teamAccess")}
              </Typography>
              <Typography variant="body" className="mt-2 text-muted-foreground">
                {t("company.manageWorkspaceAccessDescription", {
                  workspace: activeCompany?.name ?? t("common.workspaceFallback"),
                })}
              </Typography>

              <View className="mt-4 flex-row overflow-hidden rounded-2xl border border-border bg-background">
                <AccessMetric
                  icon={<Users color={theme.primary} size={18} />}
                  label={t("company.total")}
                  value={String(totalCount)}
                />
                <AccessMetric
                  icon={<Mail color={theme.primary} size={18} />}
                  label={t("company.loaded")}
                  value={String(sortedMembers.length)}
                  withDivider
                />
                <AccessMetric
                  icon={<Search color={theme.primary} size={18} />}
                  label={t("common.search")}
                  value={
                    query.trim()
                      ? t("company.searchMetricOn")
                      : t("company.searchMetricAll")
                  }
                  withDivider
                />
              </View>

              <Button
                className="mt-5 self-start px-5"
                icon={<UserPlus color={theme.card} size={18} />}
                label={t("company.invite")}
                onPress={onAddMember}
                size="sm"
              />
            </Card>

            <VerifiedDomainsCard />

            <Card className="p-5">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Typography variant="h3">
                    {t("company.workspaceTeammates")}
                  </Typography>
                  <Typography
                    variant="body"
                    className="mt-1 text-muted-foreground"
                  >
                    {t("company.searchDirectory")}
                  </Typography>
                </View>
                {isLoading || isRefreshing ? (
                  <Typography variant="caption">{t("common.loading")}</Typography>
                ) : null}
              </View>

              <Input
                accessibilityLabel={t("task.searchTeammates")}
                autoCapitalize="none"
                containerClassName="mt-4"
                onChangeText={setQuery}
                placeholder={t("company.searchTeammates")}
                value={query}
              />

              {(error ?? directoryError) ? (
                <Typography variant="caption" className="mt-3 text-destructive">
                  {error ?? directoryError}
                </Typography>
              ) : null}
            </Card>
          </View>
        }
        ListEmptyComponent={
          !isLoading ? (
            <Card className="p-5">
              <Typography variant="body" className="font-semibold">
                {query.trim()
                  ? t("company.noTeammatesSearch")
                  : t("company.noTeammates")}
              </Typography>
              <Typography
                variant="caption"
                className="mt-2 text-muted-foreground"
              >
                {query.trim()
                  ? t("company.tryDifferentSearch")
                  : t("company.addMember")}
              </Typography>
            </Card>
          ) : null
        }
        ListFooterComponent={
          hasMore ? (
            <View className="pb-2 pt-1">
              <Button
                disabled={isLoadingMore}
                label={
                  isLoadingMore
                    ? t("common.loadingMore")
                    : t("company.loadMoreTeammates")
                }
                onPress={() => void loadMore()}
                variant="secondary"
              />
            </View>
          ) : null
        }
        onEndReached={() => {
          void loadMore();
        }}
        onEndReachedThreshold={0.4}
        onRefresh={() => {
          void refresh();
        }}
        refreshing={isRefreshing}
        renderItem={({ item: member }) => {
          const displayLabel = getUserDisplayName(member, member.user_id);
          const usernameLabel = getUserSecondaryName(member);
          const emailLabel = member.email ?? t("company.noEmailOnFile");
          const isCurrentUser = member.user_id === currentUser?.id;
          const roleAction = getRoleAction(member, adminCount, t);

          return (
            <Card className="p-4">
              <View className="flex-row items-start gap-3">
                <UserAvatar user={member} size={48} />

                <View className="flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Typography variant="body" className="font-semibold">
                      {displayLabel}
                    </Typography>
                    {isCurrentUser ? (
                      <View className="rounded-full bg-primary/10 px-2 py-1">
                        <Typography variant="caption" className="text-primary">
                          {t("company.you")}
                        </Typography>
                      </View>
                    ) : null}
                    <View
                      className={`rounded-full px-2 py-1 ${
                        member.role === "admin"
                          ? "bg-primary/10"
                          : "bg-muted/30"
                      }`}
                    >
                      <Typography
                        variant="caption"
                        className={
                          member.role === "admin"
                            ? "text-primary"
                            : "text-foreground"
                        }
                      >
                        {member.role === "admin"
                          ? t("roles.admin")
                          : t("roles.user")}
                      </Typography>
                    </View>
                  </View>

                  <Typography
                    variant="body"
                    className="mt-1 text-muted-foreground"
                  >
                    {emailLabel}
                  </Typography>
                  {usernameLabel ? (
                    <Typography variant="caption" className="mt-1">
                      {usernameLabel}
                    </Typography>
                  ) : null}
                </View>
              </View>

              {roleAction.nextRole ? (
                <Button
                  accessibilityLabel={roleAction.accessibilityLabel(
                    displayLabel,
                  )}
                  className="mt-4 self-start"
                  disabled={busyUserId !== null}
                  label={
                    busyUserId === member.user_id
                      ? t("common.updating")
                      : roleAction.label
                  }
                  onPress={() => {
                    void handleRoleChange(member, roleAction.nextRole);
                  }}
                  size="sm"
                  variant={roleAction.variant}
                />
              ) : null}

              {roleAction.hint ? (
                <Typography variant="caption" className="mt-4">
                  {roleAction.hint}
                </Typography>
              ) : null}
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

function VerifiedDomainsCard() {
  const theme = useTheme();
  const { t } = useI18n();
  const { organization, domains, isLoaded } = useOrganization({
    domains: {
      pageSize: 20,
      keepPreviousData: true,
    },
  });
  const [newDomain, setNewDomain] = useState("");
  const [verificationEmailsById, setVerificationEmailsById] = useState<
    Record<string, string>
  >({});
  const [verificationCodesById, setVerificationCodesById] = useState<
    Record<string, string>
  >({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const domainEntries = domains?.data ?? [];

  async function createDomain() {
    const normalizedDomain = newDomain.trim().toLowerCase();
    if (!organization || !normalizedDomain) {
      return;
    }

    try {
      setBusyKey("create");
      setError(null);
      const domain = await organization.createDomain(normalizedDomain);
      if (domain.verification?.status === "verified") {
        await domain.updateEnrollmentMode({
          enrollmentMode: "automatic_invitation",
        });
      }
      setNewDomain("");
      await domains?.revalidate?.();
    } catch (nextError) {
      setError(readClerkError(nextError, t("company.clerkUpdateFailed")));
    } finally {
      setBusyKey(null);
    }
  }

  async function sendVerificationCode(domainId: string) {
    const domain = domainEntries.find((candidate) => candidate.id === domainId);
    const email = verificationEmailsById[domainId]?.trim().toLowerCase() ?? "";
    if (!domain || !email) {
      setError(t("company.verificationEmailRequired"));
      return;
    }

    try {
      setBusyKey(`prepare:${domainId}`);
      setError(null);
      await domain.prepareAffiliationVerification({
        affiliationEmailAddress: email,
      });
      await domains?.revalidate?.();
    } catch (nextError) {
      setError(readClerkError(nextError, t("company.clerkUpdateFailed")));
    } finally {
      setBusyKey(null);
    }
  }

  async function verifyDomain(domainId: string) {
    const domain = domainEntries.find((candidate) => candidate.id === domainId);
    const code = verificationCodesById[domainId]?.trim() ?? "";
    if (!domain || !code) {
      setError(t("company.verificationCodeRequired"));
      return;
    }

    try {
      setBusyKey(`verify:${domainId}`);
      setError(null);
      const verifiedDomain = await domain.attemptAffiliationVerification({
        code,
      });
      if (verifiedDomain.verification?.status === "verified") {
        await verifiedDomain.updateEnrollmentMode({
          enrollmentMode: "automatic_invitation",
        });
      }
      await domains?.revalidate?.();
    } catch (nextError) {
      setError(readClerkError(nextError, t("company.clerkUpdateFailed")));
    } finally {
      setBusyKey(null);
    }
  }

  async function updateEnrollmentMode(
    domainId: string,
    nextMode:
      | "manual_invitation"
      | "automatic_invitation"
      | "automatic_suggestion",
  ) {
    const domain = domainEntries.find((candidate) => candidate.id === domainId);
    if (!domain) {
      return;
    }

    try {
      setBusyKey(`mode:${domainId}`);
      setError(null);
      await domain.updateEnrollmentMode({
        enrollmentMode: nextMode,
      });
      await domains?.revalidate?.();
    } catch (nextError) {
      setError(readClerkError(nextError, t("company.clerkUpdateFailed")));
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteDomain(domainId: string) {
    const domain = domainEntries.find((candidate) => candidate.id === domainId);
    if (!domain) {
      return;
    }

    try {
      setBusyKey(`delete:${domainId}`);
      setError(null);
      await domain.delete();
      await domains?.revalidate?.();
    } catch (nextError) {
      setError(readClerkError(nextError, t("company.clerkUpdateFailed")));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <Card className="p-5">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Typography variant="h3">{t("company.verifiedDomains")}</Typography>
          <Typography variant="body" className="mt-1 text-muted-foreground">
            {t("company.verifiedDomainsCopy")}
          </Typography>
        </View>
        <Globe color={theme.primary} size={20} />
      </View>

      <View className="mt-4 gap-3">
        <Input
          accessibilityLabel={t("company.addVerifiedDomain")}
          autoCapitalize="none"
          autoCorrect={false}
          label={t("company.domain")}
          onChangeText={setNewDomain}
          placeholder="example.com"
          value={newDomain}
        />
        <Button
          disabled={!isLoaded || busyKey === "create"}
          label={
            busyKey === "create" ? t("company.addingDomain") : t("company.addDomain")
          }
          onPress={() => void createDomain()}
          size="sm"
          variant="secondary"
        />
      </View>

      {error ? (
        <Typography variant="caption" className="mt-3 text-destructive">
          {error}
        </Typography>
      ) : null}

      <View className="mt-4 gap-3">
        {domains?.isLoading ? (
          <Typography variant="caption">{t("company.loadingDomains")}</Typography>
        ) : null}
        {domainEntries.length === 0 && !domains?.isLoading ? (
          <Typography variant="caption" className="text-muted-foreground">
            {t("company.noDomains")}
          </Typography>
        ) : null}
        {domainEntries.map((domain) => {
          const isVerified = domain.verification?.status === "verified";
          return (
            <View
              key={domain.id}
              className="rounded-[22px] border border-border bg-background p-4"
            >
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Typography variant="body" className="font-semibold">
                      {domain.name}
                    </Typography>
                    <View
                      className={`rounded-full px-2 py-1 ${
                        isVerified ? "bg-primary/10" : "bg-muted/30"
                      }`}
                    >
                      <Typography
                        variant="caption"
                        className={
                          isVerified ? "text-primary" : "text-foreground"
                        }
                      >
                        {isVerified ? t("company.verified") : t("company.pending")}
                      </Typography>
                    </View>
                  </View>
                  <Typography
                    variant="caption"
                    className="mt-2 text-muted-foreground"
                  >
                    {t("company.pendingInvitations", {
                      invitations: domain.totalPendingInvitations,
                      suggestions: domain.totalPendingSuggestions,
                    })}
                  </Typography>
                </View>
                <Button
                  accessibilityLabel={t("company.deleteDomain", {
                    name: domain.name,
                  })}
                  className="h-10 w-10 rounded-full"
                  disabled={busyKey === `delete:${domain.id}`}
                  icon={<Trash2 color="#FFFFFF" size={18} />}
                  onPress={() => void deleteDomain(domain.id)}
                  size="icon"
                  variant="destructive"
                />
              </View>

              <View className="mt-4 gap-2">
                <Typography
                  variant="caption"
                  className="font-bold text-muted-foreground"
                >
                  {t("company.enrollmentMode")}
                </Typography>
                <View className="flex-row flex-wrap gap-2">
                  {(
                    [
                      "automatic_invitation",
                      "automatic_suggestion",
                      "manual_invitation",
                    ] as const
                  ).map((mode) => (
                    <Button
                      key={mode}
                      className="rounded-full"
                      disabled={!isVerified || busyKey === `mode:${domain.id}`}
                      label={formatEnrollmentMode(mode, t)}
                      onPress={() => void updateEnrollmentMode(domain.id, mode)}
                      size="sm"
                      variant={
                        domain.enrollmentMode === mode ? "primary" : "secondary"
                      }
                    />
                  ))}
                </View>
              </View>

              {!isVerified ? (
                <View className="mt-4 gap-3">
                  <Input
                    accessibilityLabel={`Verification email for ${domain.name}`}
                    autoCapitalize="none"
                    autoCorrect={false}
                    label={t("company.verificationEmail")}
                    onChangeText={(value) => {
                      setVerificationEmailsById((previous) => ({
                        ...previous,
                        [domain.id]: value,
                      }));
                    }}
                    placeholder={`you@${domain.name}`}
                    value={verificationEmailsById[domain.id] ?? ""}
                  />
                  <Button
                    disabled={busyKey === `prepare:${domain.id}`}
                    label={
                      busyKey === `prepare:${domain.id}`
                        ? t("company.sendingCode")
                        : t("company.sendVerificationCode")
                    }
                    onPress={() => void sendVerificationCode(domain.id)}
                    size="sm"
                    variant="secondary"
                  />
                  <Input
                    accessibilityLabel={`Verification code for ${domain.name}`}
                    keyboardType="number-pad"
                    label={t("company.verificationCode")}
                    onChangeText={(value) => {
                      setVerificationCodesById((previous) => ({
                        ...previous,
                        [domain.id]: value,
                      }));
                    }}
                    placeholder="123456"
                    value={verificationCodesById[domain.id] ?? ""}
                  />
                  <Button
                    disabled={busyKey === `verify:${domain.id}`}
                    label={
                      busyKey === `verify:${domain.id}`
                        ? t("company.verifying")
                        : t("company.verifyDomain")
                    }
                    onPress={() => void verifyDomain(domain.id)}
                    size="sm"
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function readClerkError(error: unknown, fallback: string) {
  if (isClerkAPIResponseError(error) && error.errors[0]?.longMessage) {
    return error.errors[0].longMessage;
  }
  return error instanceof Error ? error.message : fallback;
}

function formatEnrollmentMode(
  value: "manual_invitation" | "automatic_invitation" | "automatic_suggestion",
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (value) {
    case "automatic_invitation":
      return t("company.autoInvite");
    case "automatic_suggestion":
      return t("company.suggest");
    case "manual_invitation":
    default:
      return t("company.manual");
  }
}

function getRoleAction(
  member: CompanyMemberView,
  adminCount: number,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (member.role === "user") {
    return {
      label: t("company.accessGrantAdmin"),
      nextRole: "admin" as const,
      hint: t("company.accessHintAdmin"),
      variant: "secondary" as const,
      accessibilityLabel: (name: string) =>
        t("company.accessGrantAdminTo", { name }),
    };
  }

  if (adminCount <= 1) {
    return {
      hint: t("company.accessHintNeedAdmin"),
    };
  }

  return {
    label: t("company.accessSetUser"),
    nextRole: "user" as const,
    hint: t("company.accessHintDemote"),
    variant: "secondary" as const,
    accessibilityLabel: (name: string) =>
      t("company.accessSetUserName", { name }),
  };
}

function AccessMetric({
  icon,
  label,
  value,
  withDivider,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  withDivider?: boolean;
}) {
  return (
    <View
      className={`min-w-0 flex-1 px-3 py-3 ${withDivider ? "border-l border-border" : ""}`}
    >
      <View className="flex-row items-center justify-center gap-2">
        {icon}
        <Typography variant="label">{label}</Typography>
      </View>
      <Typography variant="h3" className="mt-2 text-center">
        {value}
      </Typography>
    </View>
  );
}
