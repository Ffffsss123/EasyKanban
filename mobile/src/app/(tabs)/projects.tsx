import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronRight,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
} from "lucide-react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { webContentFrameStyle } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { ModalRoot } from "@/components/ui/modal-root";
import { Typography } from "@/components/ui/typography";
import { WorkspaceHydrationState } from "@/components/workspace-hydration-state";
import { useActiveCompanyRefresh } from "@/hooks/use-active-company-refresh";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type SortMode = "risk" | "completion" | "name";
type ArchiveFilter = "active" | "archived";

const sortOptions: {
  mode: SortMode;
  titleKey: "projects.highestRisk" | "projects.completion" | "projects.name";
  descriptionKey:
    | "projects.riskDescription"
    | "projects.completionDescription"
    | "projects.nameDescription";
}[] = [
  {
    mode: "risk",
    titleKey: "projects.highestRisk",
    descriptionKey: "projects.riskDescription",
  },
  {
    mode: "completion",
    titleKey: "projects.completion",
    descriptionKey: "projects.completionDescription",
  },
  {
    mode: "name",
    titleKey: "projects.name",
    descriptionKey: "projects.nameDescription",
  },
];

export default function ProjectsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const { t } = useI18n();
  const {
    projects,
    archivedProjects,
    reports,
    activeCompanyRole,
    activeCompanyId,
    isWorkspaceHydrating,
    workspaceError,
    isArchivedProjectsLoading,
    loadArchivedProjects,
  } = useKompleteFlow();
  const { refreshing, onRefresh } = useActiveCompanyRefresh();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("risk");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("active");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const canManageWorkspace = activeCompanyRole === "admin";
  const activeSortOption =
    sortOptions.find((option) => option.mode === sortMode) ?? sortOptions[0];
  const reportByProjectId = useMemo(
    () => new Map(reports.map((report) => [report.project_id, report])),
    [reports],
  );
  const scopedProjects =
    archiveFilter === "archived" ? archivedProjects : projects;

  useEffect(() => {
    if (view === "archived") {
      setArchiveFilter("archived");
    }
  }, [view]);

  useEffect(() => {
    if (archiveFilter !== "archived" || !activeCompanyId) {
      return;
    }
    void loadArchivedProjects(activeCompanyId);
    // loadArchivedProjects comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompanyId, archiveFilter]);

  const filteredProjects = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return [...scopedProjects]
      .filter((project) => {
        if (!normalizedQuery) {
          return true;
        }
        const report = reportByProjectId.get(project.id);
        const searchable = [
          project.name,
          project.description,
          project.key_prefix,
          ...(report?.stage_counts.map((stage) => stage.stage_name) ?? []),
        ]
          .join(" ")
          .toLowerCase();
        return searchable.includes(normalizedQuery);
      })
      .sort((left, right) => {
        const leftReport = reportByProjectId.get(left.id);
        const rightReport = reportByProjectId.get(right.id);

        switch (sortMode) {
          case "completion":
            return (
              (rightReport?.completion_pct ?? 0) -
                (leftReport?.completion_pct ?? 0) ||
              left.name.localeCompare(right.name)
            );
          case "name":
            return left.name.localeCompare(right.name);
          case "risk":
          default:
            return (
              (rightReport?.overdue_count ?? 0) -
                (leftReport?.overdue_count ?? 0) ||
              left.name.localeCompare(right.name)
            );
        }
      });
  }, [scopedProjects, reportByProjectId, searchQuery, sortMode]);

  if (isWorkspaceHydrating || workspaceError) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <WorkspaceHydrationState />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="flex-1 px-4 py-6" style={webContentFrameStyle}>
        <View className="mb-6 flex-row items-center justify-between gap-3">
          <Typography variant="h1">{t("projects.title")}</Typography>
          {canManageWorkspace ? (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={18} color={theme.card} />}
              label={t("projects.new")}
              onPress={() => router.push("/(modals)/create-project")}
            />
          ) : null}
        </View>

        <View className="mb-6 gap-3">
          <Input
            containerClassName="w-full"
            clearable
            clearAccessibilityLabel={t("projects.clearSearch")}
            placeholder={t("projects.searchPlaceholder")}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />

          <Button
            accessibilityLabel={t("projects.sort")}
            className="h-14 flex-row items-center justify-between rounded-xl border border-border bg-card px-4"
            onPress={() => setSortSheetOpen(true)}
            variant="secondary"
          >
            <View className="flex-row items-center gap-2">
              <SlidersHorizontal size={18} color={theme.foreground} />
              <Typography variant="body" className="font-semibold">
                {t("projects.sort")}
              </Typography>
            </View>
            <Typography variant="caption" className="font-bold text-primary">
              {t(activeSortOption.titleKey)}
            </Typography>
          </Button>

          <View className="flex-row gap-2">
            <Button
              className="flex-1 rounded-full"
              label={t("projects.activeProjects")}
              onPress={() => setArchiveFilter("active")}
              variant={archiveFilter === "active" ? "primary" : "secondary"}
            />
            <Button
              className="flex-1 rounded-full"
              label={t("projects.archivedProjects")}
              onPress={() => setArchiveFilter("archived")}
              variant={archiveFilter === "archived" ? "primary" : "secondary"}
            />
          </View>
        </View>

        <ScrollView
          automaticallyAdjustKeyboardInsets
          testID="projects-scroll-view"
          className="flex-1"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={
                archiveFilter === "archived"
                  ? isArchivedProjectsLoading
                  : refreshing
              }
              onRefresh={() => {
                if (archiveFilter === "archived" && activeCompanyId) {
                  void loadArchivedProjects(activeCompanyId);
                  return;
                }
                void onRefresh();
              }}
            />
          }
        >
          <View className="gap-4 pb-10">
            {archiveFilter === "archived" && isArchivedProjectsLoading ? (
              <View className="items-center py-20">
                <Typography variant="body" className="text-foreground/40">
                  {t("projects.loadingArchived")}
                </Typography>
              </View>
            ) : filteredProjects.length === 0 ? (
              <View className="items-center py-20">
                <Typography variant="body" className="text-foreground/40">
                  {archiveFilter === "archived"
                    ? t("projects.noArchivedProjectsFound")
                    : t("projects.noProjectsFound")}
                </Typography>
              </View>
            ) : (
              filteredProjects.map((project) => {
                const report = reportByProjectId.get(project.id);
                return (
                  <TouchableOpacity
                    key={project.id}
                    onPress={() =>
                      router.push({
                        pathname:
                          archiveFilter === "archived"
                            ? "/project/[projectId]/settings"
                            : "/project/[projectId]",
                        params: { projectId: project.id },
                      })
                    }
                  >
                    <Card className="flex-row items-center gap-4">
                      <View className="h-12 w-12 items-center justify-center rounded-xl bg-muted/30">
                        <LayoutDashboard size={24} color={theme.primary} />
                      </View>
                      <View className="flex-1">
                        <View className="flex-row items-center justify-between">
                          <Typography variant="body" className="font-bold">
                            {project.name}
                          </Typography>
                          <View className="rounded-lg bg-muted/50 px-2 py-0.5">
                            <Typography variant="label" className="text-[10px]">
                              {project.key_prefix}
                            </Typography>
                          </View>
                        </View>
                        <Typography variant="caption" numberOfLines={1}>
                          {archiveFilter === "archived"
                            ? t("projects.archivedProject")
                            : `${report?.item_count ?? 0} ${t(
                                (report?.item_count ?? 0) === 1
                                  ? "common.item"
                                  : "common.items",
                              )} • ${report?.completion_pct ?? 0}% ${t(
                                "projects.done",
                              )}${report?.overdue_count ? ` • ${report.overdue_count} ${t("projects.overdue")}` : ""}`}
                        </Typography>
                      </View>
                      <ChevronRight size={20} color={`${theme.foreground}40`} />
                    </Card>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </ScrollView>
      </View>

      <Modal
        animationType="fade"
        onRequestClose={() => setSortSheetOpen(false)}
        transparent
        visible={sortSheetOpen}
      >
        <ModalRoot>
          <View className="flex-1 justify-end bg-foreground/35">
            <Pressable
              className="absolute inset-0"
              onPress={() => setSortSheetOpen(false)}
            />
            <SafeAreaView
              edges={["bottom"]}
              testID="projects-sort-modal"
              className="rounded-t-[24px] bg-card px-5 pb-6 pt-5"
            >
              <View className="gap-4">
                <View className="flex-row items-center justify-between gap-3">
                  <Typography variant="h3" className="flex-1">
                    {t("projects.sort")}
                  </Typography>
                  <Button
                    label={t("common.done")}
                    onPress={() => setSortSheetOpen(false)}
                    size="sm"
                    variant="secondary"
                  />
                </View>

                <View className="gap-3">
                  {sortOptions.map((option) => (
                    <Pressable
                      key={option.mode}
                      accessibilityLabel={t("projects.sortBy", {
                        sort: t(option.titleKey),
                      })}
                      className={`rounded-2xl border px-4 py-4 ${
                        sortMode === option.mode
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card"
                      }`}
                      onPress={() => {
                        setSortMode(option.mode);
                        setSortSheetOpen(false);
                      }}
                    >
                      <Typography variant="body" className="font-semibold">
                        {t(option.titleKey)}
                      </Typography>
                      <Typography variant="caption" className="mt-1">
                        {t(option.descriptionKey)}
                      </Typography>
                    </Pressable>
                  ))}
                </View>
              </View>
            </SafeAreaView>
          </View>
        </ModalRoot>
      </Modal>
    </SafeAreaView>
  );
}
