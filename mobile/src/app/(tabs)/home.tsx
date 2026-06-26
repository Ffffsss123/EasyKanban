import React from "react";
import {
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronRight,
  LayoutDashboard,
  Plus,
  UserPlus,
} from "lucide-react-native";
import { useRouter } from "expo-router";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  WEB_CONTENT_MAX_WIDTH,
  isWebSurface,
  webContentFrameStyle,
} from "@/components/ui/content-frame";
import { Metric } from "@/components/ui/metric";
import { Typography } from "@/components/ui/typography";
import { WorkspaceHydrationState } from "@/components/workspace-hydration-state";
import { useActiveCompanyRefresh } from "@/hooks/use-active-company-refresh";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

const HOME_HORIZONTAL_PADDING = 32;
const QUICK_ACTION_BUTTON_GAP = 16;

export default function HomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const {
    activeCompanyId,
    activeCompanyRole,
    companies,
    isWorkspaceHydrating,
    projects,
    reports,
    setActiveCompany,
    workspaceError,
  } = useKompleteFlow();
  const { refreshing, onRefresh } = useActiveCompanyRefresh();

  const activeCompany =
    companies.find((candidate) => candidate.company.id === activeCompanyId)
      ?.company ?? companies[0]?.company;
  const canManageWorkspace = activeCompanyRole === "admin";
  const hasWorkspaceSwitcher = companies.length > 1;
  const contentWidth = isWebSurface
    ? Math.min(width, WEB_CONTENT_MAX_WIDTH)
    : width;
  const quickActionButtonWidth = Math.max(
    (contentWidth - HOME_HORIZONTAL_PADDING - QUICK_ACTION_BUTTON_GAP) / 2,
    0,
  );

  const totalOverdue = reports.reduce(
    (total, report) => total + report.overdue_count,
    0,
  );
  const averageCompletion =
    reports.length === 0
      ? 0
      : Math.round(
          reports.reduce(
            (total, report) => total + report.completion_pct,
            0,
          ) / reports.length,
        );

  const recentProjects = [...projects].slice(0, 3);
  if (isWorkspaceHydrating || workspaceError) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <WorkspaceHydrationState />
      </SafeAreaView>
    );
  }

  if (!activeCompany) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          <View className="px-4 py-6" style={webContentFrameStyle}>
            <Card className="p-6">
              <Typography variant="label">{t("settings.teamAccess")}</Typography>
              <Typography variant="h1" className="mt-2">
                {t("home.waitingTitle")}
              </Typography>
              <Typography
                variant="body"
                className="mt-3 text-muted-foreground"
              >
                {t("home.waitingCopy")}
              </Typography>
            </Card>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScrollView
        testID="home-scroll-view"
        className="flex-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View className="px-4 py-6" style={webContentFrameStyle}>
          <View className="mb-8">
            <Typography variant="label">{t("common.workspace")}</Typography>
            <Typography variant="h1" numberOfLines={1}>
              {activeCompany.name}
            </Typography>
          </View>

          <View className="mb-8 flex-row gap-4">
            <Metric label={t("home.projects")} value={projects.length} variant="primary" />
            <Metric
              label={t("home.overdue")}
              value={totalOverdue}
              variant={totalOverdue > 0 ? "danger" : "success"}
            />
            <Metric
              label={t("home.averageDone")}
              value={`${averageCompletion}%`}
              variant="default"
            />
          </View>

          {canManageWorkspace ? (
            <View className="mb-8">
              <Typography variant="h3" className="mb-4">
                {t("home.quickActions")}
              </Typography>
              <View className="flex-row items-center gap-4">
                <Button
                  variant="primary"
                  className="min-w-0"
                  style={{ width: quickActionButtonWidth }}
                  label={t("home.newProject")}
                  icon={<Plus size={20} color={theme.card} />}
                  onPress={() => router.push("/(modals)/create-project")}
                />
                <Button
                  variant="secondary"
                  className="min-w-0"
                  style={{ width: quickActionButtonWidth }}
                  label={t("home.invite")}
                  icon={<UserPlus size={20} color={theme.foreground} />}
                  onPress={() => router.push("/add-company-member")}
                />
              </View>
            </View>
          ) : null}

          {hasWorkspaceSwitcher ? (
            <View className="mb-8">
              <Typography variant="h3" className="mb-4">
                {t("home.switchWorkspace")}
              </Typography>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="-mx-4 px-4"
              >
                <View className="flex-row gap-3 pb-2">
                  {companies.map(({ company, role }) => {
                    const active = company.id === activeCompanyId;
                    return (
                      <TouchableOpacity
                        key={company.id}
                        onPress={() => void setActiveCompany(company.id)}
                        className={`w-40 rounded-2xl border p-4 ${
                          active
                            ? "border-primary bg-primary"
                            : "border-border bg-card"
                        }`}
                      >
                        <Typography
                          variant="body"
                          className={`font-bold ${
                            active
                              ? "text-primary-foreground"
                              : "text-foreground"
                          }`}
                          numberOfLines={1}
                        >
                          {company.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          className={
                            active
                              ? "text-primary-foreground/80"
                              : "text-muted-foreground"
                          }
                        >
                          {role}
                        </Typography>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          ) : null}

          <View className="mb-8">
            <View className="mb-4 flex-row items-center justify-between">
              <Typography variant="h3">{t("home.recentProjects")}</Typography>
              <Button
                variant="ghost"
                label={t("home.viewAll")}
                onPress={() => router.push("/(tabs)/projects")}
              />
            </View>
            <View className="gap-4">
              {recentProjects.length === 0 ? (
                <Card className="items-center border-dashed border-border/60 bg-transparent py-8">
                  <Typography
                    variant="body"
                    className="text-muted-foreground/40"
                  >
                    {t("home.noProjects")}
                  </Typography>
                </Card>
              ) : (
                recentProjects.map((project) => (
                  <TouchableOpacity
                    key={project.id}
                    onPress={() =>
                      router.push({
                        pathname: "/project/[projectId]",
                        params: { projectId: project.id },
                      })
                    }
                  >
                    <Card className="flex-row items-center gap-4">
                      <View className="h-12 w-12 items-center justify-center rounded-xl bg-muted/30">
                        <LayoutDashboard size={24} color={theme.primary} />
                      </View>
                      <View className="flex-1">
                        <Typography variant="body" className="font-bold">
                          {project.name}
                        </Typography>
                        <Typography variant="caption" numberOfLines={1}>
                          {project.description || t("home.noDescription")}
                        </Typography>
                      </View>
                      <ChevronRight size={20} color={theme.mutedForeground} />
                    </Card>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
