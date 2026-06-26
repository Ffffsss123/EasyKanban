import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { ApiAuditEventView } from "@/api/contracts";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { SelectableChip } from "@/components/ui/selectable-chip";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type CompanyAuditScreenProps = Record<string, never>;

const auditFilters = [
  "all",
  "company",
  "project",
  "delivery",
  "sharing",
] as const;

export function CompanyAuditScreen(_props: CompanyAuditScreenProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const {
    activeCompanyId,
    audit,
    companies,
    isAuditLoading,
    loadAudit,
  } = useKompleteFlow();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<(typeof auditFilters)[number]>("all");

  useEffect(() => {
    if (activeCompanyId && !audit && !isAuditLoading) {
      void loadAudit(activeCompanyId);
    }
  }, [activeCompanyId, audit, isAuditLoading, loadAudit]);

  const activeCompany =
    companies.find((company) => company.company.id === activeCompanyId)
      ?.company ?? null;
  const actorNameByUserId = useMemo(
    () =>
      new Map(
        (audit?.events ?? []).map((event) => [
          event.actor_id,
          event.actor_display_name ?? event.actor_username ?? event.actor_email,
        ]),
      ),
    [audit?.events],
  );
  const filteredEvents = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return (audit?.events ?? []).filter((event) => {
      const matchesFilter = matchesAuditFilter(event, filter);
      if (!matchesFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const searchable = [
        event.kind,
        event.project_name,
        event.actor_display_name,
        event.actor_username,
        describeAuditEvent(event, actorNameByUserId, t),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchable.includes(normalizedQuery);
    });
  }, [actorNameByUserId, audit?.events, filter, searchQuery, t]);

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
        <Card className="p-5">
          <Typography variant="label">{t("company.activityHistory")}</Typography>
          <Typography variant="h1" className="mt-2">
            {activeCompany?.name ?? t("common.workspace")}
          </Typography>
          <Typography variant="body" className="mt-2 text-muted-foreground">
            {t("company.reviewAudit")}
          </Typography>
          <Typography variant="caption" className="mt-3">
            {audit?.generated_at
              ? t("company.auditUpdated", {
                  count: audit?.events.length ?? 0,
                  date: formatDateTime(audit.generated_at),
                })
              : t("company.auditLoaded", {
                  count: audit?.events.length ?? 0,
                })}
          </Typography>
        </Card>

        <Card className="p-5">
          <Input
            accessibilityLabel="Audit search"
            autoCapitalize="none"
            onChangeText={setSearchQuery}
            placeholder={t("company.auditSearch")}
            value={searchQuery}
          />

          <View className="mt-4 flex-row flex-wrap gap-2">
            {auditFilters.map((candidate) => (
              <AuditChip
                key={candidate}
                active={filter === candidate}
                label={candidate}
                onPress={() => setFilter(candidate)}
              />
            ))}
          </View>
        </Card>

        {isAuditLoading ? (
          <Typography variant="caption" className="text-center">
            {t("company.eventsLoading")}
          </Typography>
        ) : null}
        {!isAuditLoading && filteredEvents.length === 0 ? (
          <Card className="p-5">
            <Typography variant="body" className="text-muted-foreground">
              {t("company.auditEmpty")}
            </Typography>
          </Card>
        ) : null}

        <View className="gap-3">
          {filteredEvents.map((event) => {
            const isCompanyScope = event.scope === "company";
            const scopeBadgeStyle = isCompanyScope
              ? {
                  backgroundColor: theme.primary,
                }
              : {
                  backgroundColor: theme.muted,
                  borderColor: theme.border,
                  borderWidth: 1,
                };
            const scopeLabelColor = isCompanyScope
              ? "#FFFFFF"
              : theme.mutedForeground;

            return (
              <Card key={event.id} className="p-5">
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1">
                    <Typography variant="body" className="font-semibold">
                              {describeAuditEvent(event, actorNameByUserId, t)}
                    </Typography>
                    <Typography
                      variant="body"
                      className="mt-2 text-muted-foreground"
                    >
                      {event.scope === "project"
                        ? (event.project_name ?? t("company.projectActivity"))
                        : t("company.companyActivity")}
                    </Typography>
                  </View>
                  <View
                    className="rounded-full px-3 py-1"
                    style={scopeBadgeStyle}
                  >
                    <Typography
                      variant="caption"
                      className="font-semibold capitalize"
                      style={{ color: scopeLabelColor }}
                    >
                      {event.scope}
                    </Typography>
                  </View>
                </View>

                <View className="mt-4 flex-row flex-wrap gap-3">
                  <AuditMetric
                    label={t("common.actor")}
                    value={
                      event.actor_display_name ??
                      event.actor_username ??
                      event.actor_email ??
                      event.actor_id
                    }
                  />
                  <AuditMetric label={t("company.kind")} value={event.kind} />
                  <AuditMetric
                    label={t("common.when")}
                    value={formatDateTime(event.created_at)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function AuditChip({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <SelectableChip
      active={active}
      accessibilityLabel={`Audit filter ${label}`}
      label={label}
      labelClassName="capitalize"
      onPress={onPress}
    />
  );
}

function AuditMetric({ label, value }: { label: string; value: string }) {
  return (
    <View className="rounded-2xl bg-muted/30 px-3 py-2">
      <Typography variant="label" className="text-[10px]">
        {label}
      </Typography>
      <Typography variant="body" className="mt-1 font-semibold">
        {value}
      </Typography>
    </View>
  );
}

function matchesAuditFilter(
  event: ApiAuditEventView,
  filter: (typeof auditFilters)[number],
) {
  if (filter === "all") {
    return true;
  }
  if (filter === "company") {
    return event.scope === "company";
  }
  if (filter === "project") {
    return event.scope === "project";
  }
  if (filter === "sharing") {
    return event.kind === "share.created";
  }
  return [
    "project.created",
    "project.stages.updated",
    "item.created",
    "item.updated",
    "item.moved",
    "export.generated",
    "digest.sent",
  ].includes(event.kind);
}

function describeAuditEvent(
  event: ApiAuditEventView,
  actorNameByUserId: Map<string, string | undefined>,
  t: ReturnType<typeof useI18n>["t"],
) {
  const actorName =
    event.actor_display_name ??
    event.actor_username ??
    event.actor_email ??
    t("common.unknownTeammate");
  const resolveUser = (userId: string) =>
    actorNameByUserId.get(userId) ?? (userId || t("common.unknownTeammate"));
  const payload = event.payload ?? {};
  const payloadUserId =
    typeof payload.user_id === "string" ? payload.user_id : "";
  const payloadRole = typeof payload.role === "string" ? payload.role : "";
  const payloadEmail = typeof payload.email === "string" ? payload.email : "";
  const payloadRecipientEmail =
    typeof payload.recipient_email === "string" ? payload.recipient_email : "";
  const payloadStage =
    typeof payload.stage_id === "string"
      ? payload.stage_id
      : t("company.auditFallbackStage");
  const fallbackRole = t("roles.member").toLowerCase();
  const projectName = event.project_name ?? t("company.auditFallbackProject");

  switch (event.kind) {
    case "company.member.upserted":
      return t("company.auditCompanyMemberUpserted", {
        actor: actorName,
        user: resolveUser(payloadUserId || ""),
        role: payloadRole || fallbackRole,
      });
    case "company.member.role.updated":
      return t("company.auditCompanyMemberRoleUpdated", {
        actor: actorName,
        user: resolveUser(payloadUserId || ""),
        role: payloadRole || fallbackRole,
      });
    case "company.invitation.bulk_created":
      return t("company.bulkInvite", { actor: actorName });
    case "project.created":
      return t("company.createdProject", {
        actor: actorName,
        project: event.project_name ?? t("company.auditFallbackCreatedProject"),
      });
    case "project.member.added":
      return t("company.auditProjectMemberAdded", {
        actor: actorName,
        user: resolveUser(payloadUserId || ""),
        project: projectName,
      });
    case "project.member.removed":
      return t("company.auditProjectMemberRemoved", {
        actor: actorName,
        user: resolveUser(payloadUserId || ""),
        project: projectName,
      });
    case "project.invitation.bulk_created":
      return t("company.auditProjectInvitationBulkCreated", {
        actor: actorName,
        project: projectName,
      });
    case "project.stages.updated":
      return t("company.auditProjectStagesUpdated", {
        actor: actorName,
        project: projectName,
      });
    case "item.created":
      return t("company.auditItemCreated", {
        actor: actorName,
        project: projectName,
      });
    case "item.updated":
      return t("company.auditItemUpdated", {
        actor: actorName,
        project: projectName,
      });
    case "item.moved":
      return t("company.auditItemMoved", {
        actor: actorName,
        stage: payloadStage,
      });
    case "share.created":
      return t("company.auditShareCreated", {
        actor: actorName,
        email: payloadEmail || t("company.auditFallbackShareEmail"),
      });
    case "export.generated":
      return t("company.auditExportGenerated", { actor: actorName });
    case "digest.sent":
      return t("company.auditDigestSent", {
        actor: actorName,
        recipient:
          payloadRecipientEmail || t("company.operationConfiguredInbox"),
      });
    default:
      return event.kind.replaceAll(".", " ");
  }
}

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
