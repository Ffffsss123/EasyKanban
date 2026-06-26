import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { TrendingUp } from "lucide-react-native";

import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Typography } from "@/components/ui/typography";
import { WorkspaceHydrationState } from "@/components/workspace-hydration-state";
import { useActiveCompanyRefresh } from "@/hooks/use-active-company-refresh";
import { useKompleteFlow } from "@/state/kompleteflow-provider";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";

export default function ReportsScreen() {
  const {
    activeCompanyRole,
    reports,
    projects,
    isWorkspaceHydrating,
    workspaceError,
  } = useKompleteFlow();
  const { refreshing, onRefresh } = useActiveCompanyRefresh();
  const theme = useTheme();
  const { t } = useI18n();
  const isAdmin = activeCompanyRole === "admin";

  if (isWorkspaceHydrating || workspaceError) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <WorkspaceHydrationState />
      </SafeAreaView>
    );
  }

  const totalOverdue = reports.reduce(
    (total, report) => total + report.overdue_count,
    0,
  );
  const averageCompletion =
    reports.length === 0
      ? 0
      : Math.round(
          reports.reduce((total, report) => total + report.completion_pct, 0) /
            reports.length,
        );
  const totalItems = reports.reduce(
    (total, report) => total + report.item_count,
    0,
  );
  const portfolioSummary = buildPortfolioSummary({
    averageCompletion,
    projectCount: projects.length,
    t,
    totalItems,
    totalOverdue,
  });
  const projectReports = projects
    .map((project) => {
      const report = reports.find(
        (candidate) => candidate.project_id === project.id,
      );
      if (!report) {
        return null;
      }
      return { project, report };
    })
    .filter((candidate): candidate is NonNullable<typeof candidate> =>
      Boolean(candidate),
    )
    .sort((left, right) => {
      if (right.report.overdue_count !== left.report.overdue_count) {
        return right.report.overdue_count - left.report.overdue_count;
      }
      if (left.report.completion_pct !== right.report.completion_pct) {
        return left.report.completion_pct - right.report.completion_pct;
      }
      return left.project.name.localeCompare(right.project.name);
    });

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScrollView
        testID="reports-scroll-view"
        className="flex-1"
        contentContainerClassName="px-4 pb-10 pt-6"
        contentContainerStyle={withWebContentFrame()}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View className="gap-8">
          <View className="gap-2">
            <Typography variant="h1">{t("reports.title")}</Typography>
            {!isAdmin ? (
              <Typography
                variant="subtitle"
                className="max-w-[320px] leading-7"
              >
                {t("reports.memberSubtitle")}
              </Typography>
            ) : null}
          </View>

          <View className="gap-4">
            <View
              className="rounded-[30px] border px-5 py-5"
              style={{
                backgroundColor: alphaColor(theme.primary, 0.1),
                borderColor: alphaColor(theme.primary, 0.14),
              }}
            >
              <View className="flex-row items-start justify-between gap-4">
                <View className="flex-1">
                  <Typography
                    variant="label"
                    style={{ color: alphaColor(theme.primary, 0.72) }}
                  >
                    {isAdmin ? t("reports.portfolioOverview") : t("reports.projectOverview")}
                  </Typography>
                  <Typography variant="h2" className="mt-2 text-foreground">
                    {portfolioSummary.title}
                  </Typography>
                  <Typography
                    variant="body"
                    className="mt-2 leading-6"
                    style={{ color: theme.secondary }}
                  >
                    {portfolioSummary.description}
                  </Typography>
                </View>
                <View
                  className="h-12 w-12 items-center justify-center rounded-[18px]"
                  style={{ backgroundColor: alphaColor(theme.primary, 0.1) }}
                >
                  <TrendingUp color={theme.primary} size={22} />
                </View>
              </View>

              <View className="mt-5 flex-row gap-3">
                <HeroMetric
                  label={t("reports.averageCompletion")}
                  theme={theme}
                  tone={totalItems === 0 ? "muted" : "default"}
                  value={`${averageCompletion}%`}
                />
                <HeroMetric
                  label={t("reports.overdueTasks")}
                  theme={theme}
                  tone={totalOverdue > 0 ? "alert" : "default"}
                  value={String(totalOverdue)}
                />
              </View>
            </View>

            <View className="flex-row items-end justify-between gap-3">
              <View className="flex-1">
                <Typography variant="h3">{t("reports.projectsInFocus")}</Typography>
                <Typography variant="caption" className="mt-1">
                  {isAdmin
                    ? t("reports.projectsOrderedAdmin")
                    : t("reports.projectsOrderedMember")}
                </Typography>
              </View>
              <View className="rounded-full border border-border/40 bg-card px-3 py-2">
                <Typography variant="caption" className="text-foreground">
                  {projectReports.length}{" "}
                  {t(projectReports.length === 1 ? "common.project" : "common.projects")}
                </Typography>
              </View>
            </View>

            <View className="gap-4">
              {projectReports.length === 0 ? (
                <Card className="rounded-[24px] p-5">
                  <Typography variant="body" className="font-semibold">
                    {t("reports.emptyTitle")}
                  </Typography>
                  <Typography variant="caption" className="mt-2 leading-6">
                    {t("reports.emptyCopy")}
                  </Typography>
                </Card>
              ) : (
                projectReports.map(({ project, report }) => (
                  <Card key={project.id} className="rounded-[24px] p-5">
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1">
                        <Typography
                          variant="body"
                          className="text-xl font-semibold"
                        >
                          {project.name}
                        </Typography>
                        <Typography variant="caption" className="mt-2">
                          {describeProjectStatus(
                            report.item_count,
                            report.overdue_count,
                            report.completion_pct,
                            t,
                          )}
                        </Typography>
                      </View>
                      <View
                        className={`rounded-full px-3 py-2 ${report.overdue_count > 0 ? "bg-destructive/10" : "bg-success/10"}`}
                      >
                        <Typography
                          variant="caption"
                          className={
                            report.overdue_count > 0
                              ? "text-destructive"
                              : "text-success"
                          }
                        >
                          {report.completion_pct}% {t("reports.complete")}
                        </Typography>
                      </View>
                    </View>

                    <View className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-muted/30">
                      <View
                        className={
                          report.overdue_count > 0
                            ? "h-full bg-destructive"
                            : "h-full bg-success"
                        }
                        style={{
                          width: `${Math.max(report.completion_pct, report.completion_pct === 0 ? 4 : 0)}%`,
                        }}
                      />
                    </View>

                    <View className="mt-4 flex-row gap-3">
                      <ProjectStat
                        label={t("reports.items")}
                        value={String(report.item_count)}
                      />
                      <ProjectStat
                        label={t("reports.overdue")}
                        tone={report.overdue_count > 0 ? "alert" : "default"}
                        value={String(report.overdue_count)}
                      />
                    </View>
                  </Card>
                ))
              )}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function HeroMetric({
  label,
  theme,
  tone = "default",
  value,
}: {
  label: string;
  theme: ReturnType<typeof useTheme>;
  tone?: "default" | "muted" | "alert";
  value: string;
}) {
  const isAlert = tone === "alert";
  return (
    <View
      className="flex-1 rounded-[24px] border px-4 py-4"
      style={{
        borderColor: isAlert
          ? alphaColor(theme.destructive, 0.18)
          : alphaColor(theme.primary, 0.12),
        backgroundColor: isAlert
          ? alphaColor(theme.destructive, 0.06)
          : alphaColor(theme.card, 0.62),
      }}
    >
      <Typography
        variant="body"
        className="text-sm font-medium"
        style={{ color: isAlert ? theme.destructive : theme.secondary }}
      >
        {label}
      </Typography>
      <Typography
        variant="h2"
        className="mt-3"
        style={{
          color:
            tone === "muted"
              ? theme.secondary
              : isAlert
                ? theme.destructive
                : theme.foreground,
        }}
      >
        {value}
      </Typography>
    </View>
  );
}

function ProjectStat({
  label,
  tone = "default",
  value,
}: {
  label: string;
  tone?: "default" | "alert";
  value: string;
}) {
  return (
    <View
      className={`flex-1 rounded-2xl px-4 py-3 ${tone === "alert" ? "bg-destructive/10" : "bg-background"}`}
    >
      <Typography
        variant="label"
        className={tone === "alert" ? "text-destructive/60" : undefined}
      >
        {label}
      </Typography>
      <Typography
        variant="h3"
        className={tone === "alert" ? "text-destructive" : undefined}
      >
        {value}
      </Typography>
    </View>
  );
}

function buildPortfolioSummary({
  averageCompletion,
  projectCount,
  t,
  totalItems,
  totalOverdue,
}: {
  averageCompletion: number;
  projectCount: number;
  t: ReturnType<typeof useI18n>["t"];
  totalItems: number;
  totalOverdue: number;
}) {
  if (projectCount === 0) {
    return {
      title: t("reports.noProjectsTitle"),
      description: t("reports.noProjectsSummary"),
    };
  }

  if (totalItems === 0) {
    return {
      title: t("reports.summaryEmptyTitle"),
      description: t("reports.summaryEmpty", { projects: projectCount }),
    };
  }

  if (totalOverdue > 0) {
    return {
      title: t("reports.summaryAttentionTitle"),
      description: t("reports.summaryAttention", {
        overdue: totalOverdue,
        projects: projectCount,
      }),
    };
  }

  if (averageCompletion >= 75) {
    return {
      title: t("reports.summaryStrongTitle"),
      description: t("reports.summaryStrong", {
        completion: averageCompletion,
        projects: projectCount,
      }),
    };
  }

  if (averageCompletion >= 35) {
    return {
      title: t("reports.summaryMovingTitle"),
      description: t("reports.summaryMoving", {
        items: totalItems,
        projects: projectCount,
      }),
    };
  }

  return {
    title: t("reports.summaryEarlyTitle"),
    description: t("reports.summaryEarly", { items: totalItems }),
  };
}

function describeProjectStatus(
  itemCount: number,
  overdueCount: number,
  completionPct: number,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (itemCount === 0) {
    return t("reports.statusEmpty");
  }
  if (overdueCount > 0) {
    return t("reports.statusAttention", { overdue: overdueCount });
  }
  if (completionPct >= 75) {
    return t("reports.statusClose");
  }
  if (completionPct >= 35) {
    return t("reports.statusSteady");
  }
  return t("reports.statusEarly");
}

function alphaColor(hexColor: string, alpha: number) {
  const normalized = hexColor.replace("#", "");
  if (normalized.length !== 6) {
    return hexColor;
  }
  const red = parseInt(normalized.slice(0, 2), 16);
  const green = parseInt(normalized.slice(2, 4), 16);
  const blue = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
