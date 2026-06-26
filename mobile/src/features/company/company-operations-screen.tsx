import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { ApiOperationRun } from "@/api/contracts";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { SelectableChip } from "@/components/ui/selectable-chip";
import { Typography } from "@/components/ui/typography";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type CompanyOperationsScreenProps = Record<string, never>;

const operationFilters = ["all", "digest"] as const;

export function CompanyOperationsScreen(_props: CompanyOperationsScreenProps) {
  const { t } = useI18n();
  const {
    activeCompanyId,
    companies,
    isOperationsLoading,
    loadOperations,
    operations,
  } = useKompleteFlow();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] =
    useState<(typeof operationFilters)[number]>("all");

  useEffect(() => {
    if (activeCompanyId && !operations && !isOperationsLoading) {
      void loadOperations(activeCompanyId);
    }
  }, [activeCompanyId, isOperationsLoading, loadOperations, operations]);

  const activeCompany =
    companies.find((company) => company.company.id === activeCompanyId)
      ?.company ?? null;
  const filteredRuns = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return (operations?.runs ?? []).filter((run) => {
      if (filter !== "all" && run.kind !== filter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const searchable = [
        run.kind,
        run.project_name,
        run.recipient_email,
        run.file_name,
        run.subject,
        run.actor_display_name,
        run.actor_username,
        run.actor_email,
        describeOperation(run, t),
        describeOperationDetail(run, t),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchable.includes(normalizedQuery);
    });
  }, [filter, operations?.runs, searchQuery, t]);

  const digestCount = (operations?.runs ?? []).filter(
    (run) => run.kind === "digest",
  ).length;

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
          <Typography variant="label">{t("company.deliveryRuns")}</Typography>
          <Typography variant="h1" className="mt-2">
            {activeCompany?.name ?? t("common.workspace")}
          </Typography>
          <Typography variant="body" className="mt-2 text-muted-foreground">
            {t("company.trackRuns")}
          </Typography>
          <View className="mt-4 flex-row flex-wrap gap-3">
            <OperationMetric
              label={t("company.runs")}
              value={String(operations?.runs.length ?? 0)}
            />
            <OperationMetric label={t("company.digests")} value={String(digestCount)} />
          </View>
          <Typography variant="caption" className="mt-3">
            {operations?.generated_at
              ? t("company.updated", {
                  date: formatDateTime(operations.generated_at),
                })
              : t("company.waitingRuns")}
          </Typography>
        </Card>

        <Card className="p-5">
          <Input
            accessibilityLabel="Operations search"
            autoCapitalize="none"
            onChangeText={setSearchQuery}
            placeholder={t("company.operationSearch")}
            value={searchQuery}
          />

          <View className="mt-4 flex-row flex-wrap gap-2">
            {operationFilters.map((candidate) => (
              <OperationChip
                key={candidate}
                active={filter === candidate}
                label={candidate}
                onPress={() => setFilter(candidate)}
              />
            ))}
          </View>
        </Card>

        {isOperationsLoading ? (
          <Typography variant="caption" className="text-center">
            {t("company.operationLoading")}
          </Typography>
        ) : null}
        {!isOperationsLoading && filteredRuns.length === 0 ? (
          <Card className="p-5">
            <Typography variant="body" className="text-muted-foreground">
              {t("company.operationEmpty")}
            </Typography>
          </Card>
        ) : null}

        <View className="gap-3">
          {filteredRuns.map((run) => (
            <Card key={run.id} className="p-5">
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <Typography variant="body" className="font-semibold">
                    {describeOperation(run, t)}
                  </Typography>
                  <Typography
                    variant="body"
                    className="mt-2 text-muted-foreground"
                  >
                    {describeOperationDetail(run, t)}
                  </Typography>
                </View>
                <View
                  className={`rounded-full px-3 py-1 ${
                    run.kind === "digest" ? "bg-primary" : "bg-secondary"
                  }`}
                >
                  <Typography
                    variant="caption"
                    className={`font-semibold capitalize ${
                      run.kind === "digest"
                        ? "text-primary-foreground"
                        : "text-foreground"
                    }`}
                  >
                    {run.kind}
                  </Typography>
                </View>
              </View>

              <View className="mt-4 flex-row flex-wrap gap-3">
                <OperationMetric
                  label={t("common.actor")}
                  value={
                    run.actor_display_name ??
                    run.actor_username ??
                    run.actor_email ??
                    run.actor_id
                  }
                />
                <OperationMetric label={t("common.status")} value={run.status} />
                <OperationMetric
                  label={t("common.when")}
                  value={formatDateTime(run.created_at)}
                />
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function OperationChip({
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
      accessibilityLabel={`Operations filter ${label}`}
      label={label}
      labelClassName="capitalize"
      onPress={onPress}
    />
  );
}

function OperationMetric({ label, value }: { label: string; value: string }) {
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

function describeOperation(
  run: ApiOperationRun,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (run.kind === "digest") {
    return t("company.companyDigestDelivery");
  }
  return t("company.projectWorkbookExport", {
    project: run.project_name ?? t("company.projectWorkbook"),
  });
}

function describeOperationDetail(
  run: ApiOperationRun,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (run.kind === "digest") {
    const summary = [
      t("company.operationDeliveredTo", {
        recipient:
          run.recipient_email ?? t("company.operationConfiguredInbox"),
      }),
      typeof run.project_count === "number"
        ? t("company.operationProjects", {
            count: run.project_count,
            unit:
              run.project_count === 1
                ? t("common.project")
                : t("common.projects"),
          })
        : null,
      typeof run.item_count === "number"
        ? t("company.operationItems", {
            count: run.item_count,
            unit: run.item_count === 1 ? t("common.item") : t("common.items"),
          })
        : null,
      typeof run.completion_pct === "number"
        ? t("company.operationCompletion", {
            completion: run.completion_pct,
          })
        : null,
    ]
      .filter(Boolean)
      .join(" | ");
    return run.error_message ? `${summary} | ${run.error_message}` : summary;
  }
  const summary = [
    run.project_name ?? t("company.projectWorkbook"),
    run.format ? run.format.toUpperCase() : null,
    run.file_name ?? t("company.workbookReady"),
  ]
    .filter(Boolean)
    .join(" | ");
  return run.error_message ? `${summary} | ${run.error_message}` : summary;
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
