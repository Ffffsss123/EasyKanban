import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings2,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { Stack } from "expo-router";

import type { ApiStage, ApiWorkItem, ProjectMemberView } from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  webContentFrameStyle,
  withWebContentFrame,
} from "@/components/ui/content-frame";
import { HeaderIconButton } from "@/components/ui/header-controls";
import { ModalRoot } from "@/components/ui/modal-root";
import { SelectableChip } from "@/components/ui/selectable-chip";
import { Typography } from "@/components/ui/typography";
import { UserAvatar } from "@/components/ui/user-avatar";
import { ShareLinkModal } from "@/features/project/share-link-modal";
import {
  BOARD_EDGE_AUTO_SCROLL_INTERVAL_MS,
  TIMELINE_META_COLUMN_WIDTH,
  TIMELINE_ROW_GAP,
  alphaColor,
  badgeClass,
  boardStageCardStyle,
  buildControlsSummary,
  buildTimelineWindow,
  clampNumber,
  formatDayLabel,
  formatDeadlineCountdown,
  formatPriorityChip,
  formatTimelineColumnLabel,
  getBoardAutoScrollDelta,
  getTimelineRailMetrics,
  hasTimelineSchedule,
  itemTimelinePlacement,
  lightenColor,
  matchesItemFilter,
  pickBeforeItemIdForVerticalDrop,
  pickStageIdForHorizontalDrop,
  sortItemsForTimeline,
  sortWorkItems,
  type ArchiveFilter,
  type SortMode,
  type ViewMode,
} from "@/features/project/project-screen-helpers";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { formatHashtagLabel } from "@/lib/labels";
import { getUserDisplayName } from "@/lib/user-identity";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type ProjectScreenProps = {
  projectId: string;
  onBack?: () => void;
  onOpenItem?: (itemId: string) => void;
  onOpenSettings?: () => void;
};

export function ProjectScreen({
  projectId,
  onBack,
  onOpenItem,
  onOpenSettings,
}: ProjectScreenProps) {
  const {
    canManageProject,
    createProjectShare,
    createQuickItem,
    currentUser,
    getProject,
    isProjectLoading,
    loadProject,
    moveItem,
    refreshProject,
  } = useKompleteFlow();
  const theme = useTheme();
  const { t } = useI18n();
  const { width: windowWidth } = useWindowDimensions();
  const [draftTitle, setDraftTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [assignedFilter, setAssignedFilter] = useState<"all" | "me">("all");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("active");
  const [sortMode, setSortMode] = useState<SortMode>("workflow");
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [refreshing, setRefreshing] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [draggingStageId, setDraggingStageId] = useState<string | null>(null);
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);
  const boardViewportRef = useRef<View | null>(null);
  const boardScrollRef = useRef<ScrollView | null>(null);
  const timelineHeaderScrollRef = useRef<ScrollView | null>(null);
  const timelineBodyScrollRef = useRef<ScrollView | null>(null);
  const timelineScrollSyncSourceRef = useRef<"header" | "body" | null>(null);
  const stageRefs = useRef<Record<string, View | null>>({});
  const stageFramesRef = useRef<
    {
      stageId: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }[]
  >([]);
  const itemRefs = useRef<Record<string, View | null>>({});
  const itemFramesRef = useRef<
    {
      stageId: string;
      itemId: string;
      y: number;
      height: number;
    }[]
  >([]);
  const boardViewportFrameRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const boardContentWidthRef = useRef(0);
  const boardScrollOffsetRef = useRef(0);
  const timelineScrollOffsetRef = useRef(0);
  const hoveredStageIdRef = useRef<string | null>(null);
  const lastDragAbsoluteXRef = useRef(0);
  const autoScrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const dragAutoScrollCompensation = useSharedValue(0);
  const project = getProject(projectId);
  const loading = isProjectLoading(projectId);

  useEffect(() => {
    void loadProject(projectId).catch(() => undefined);
    // loadProject comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    return () => {
      if (autoScrollIntervalRef.current !== null) {
        clearInterval(autoScrollIntervalRef.current);
      }
    };
  }, []);

  if (!project && loading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background">
        <Typography variant="body">{t("project.loading")}</Typography>
      </SafeAreaView>
    );
  }

  if (!project) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background">
        <Typography variant="body">{t("project.notFound")}</Typography>
      </SafeAreaView>
    );
  }

  const sortedStages = [...project.stages].sort(
    (left, right) => left.order - right.order,
  );
  const activeItems = project.items.filter((item) => !item.archived_at);
  const activeItemCountsByStage = activeItems.reduce<Record<string, number>>(
    (counts, item) => {
      counts[item.stage_id] = (counts[item.stage_id] ?? 0) + 1;
      return counts;
    },
    {},
  );
  const archivedItems = project.items.filter((item) => item.archived_at);
  const archiveScopedItems =
    archiveFilter === "archived" ? archivedItems : activeItems;
  const visibleItems = sortWorkItems(
    archiveScopedItems.filter((item) =>
      matchesItemFilter(
        item,
        sortedStages,
        project.members,
        currentUser?.id ?? null,
        searchQuery,
        stageFilter,
        assignedFilter,
        (points) => t("task.storyPointsValue", { count: points }),
      ),
    ),
    sortedStages,
    sortMode,
  );
  const visibleStageIDs = new Set(visibleItems.map((item) => item.stage_id));
  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    stageFilter !== "all" ||
    assignedFilter !== "all" ||
    archiveFilter !== "active";
  const hasSearchOrNarrowFilters =
    searchQuery.trim() !== "" ||
    stageFilter !== "all" ||
    assignedFilter !== "all";
  const displayedStages = hasActiveFilters
    ? sortedStages.filter((stage) =>
        stageFilter === "all"
          ? visibleStageIDs.has(stage.id)
          : stage.id === stageFilter,
      )
    : sortedStages;
  const timelineItems = visibleItems.filter(hasTimelineSchedule);
  const timelineUnscheduledItems = visibleItems.filter(
    (item) => !hasTimelineSchedule(item),
  );
  const timeline = buildTimelineWindow(timelineItems);
  const selectedStage =
    stageFilter === "all"
      ? null
      : sortedStages.find((stage) => stage.id === stageFilter);
  const controlsSummary = buildControlsSummary({
    viewMode,
    stageName: selectedStage?.name,
    assigneeFilter: assignedFilter,
    archiveFilter,
    searchActive: searchQuery.trim() !== "",
    visibleCount: visibleItems.length,
    totalCount: archiveScopedItems.length,
    labels: {
      boardView: t("project.boardView"),
      listView: t("project.listView"),
      timelineView: t("project.timelineView"),
      allStages: t("project.allStages"),
      assignedToMe: t("project.assignedToMe"),
      archivedTasks: t("project.archivedTasks"),
      searchOn: t("project.searchOn"),
      visible: (visibleCount, totalCount) =>
        t("project.controlsSummary", {
          view: "",
          stage: "",
          assignee: "",
          search: "",
          visible: visibleCount,
          total: totalCount,
        })
          .replace(/^ ·  · /, "")
          .replace(/^ · /, ""),
    },
  });
  const compactControlsHeader = windowWidth < 420;
  const timelineMetrics = timeline
    ? getTimelineRailMetrics(timeline.spanDays)
    : null;
  const canManageCurrentProject = canManageProject(projectId);

  function handleCreateQuickItem() {
    const title = draftTitle.trim();
    if (!title) {
      return;
    }

    setDraftTitle("");
    void createQuickItem(projectId, title);
  }

  async function submitProjectShare(input: {
    includeDescription: boolean;
    expiry: "24h" | "7d" | "30d" | "never";
  }) {
    try {
      setShareError(null);
      setIsCreatingShare(true);
      const shareURL = await createProjectShare(projectId, input);
      await Share.share(
        Platform.OS === "ios" ? { url: shareURL } : { message: shareURL },
      );
      setIsShareModalOpen(false);
    } catch (error) {
      setShareError(
        error instanceof Error ? error.message : t("project.createShareFailed"),
      );
    } finally {
      setIsCreatingShare(false);
    }
  }

  const onRefresh = () => {
    const refresh = async () => {
      setRefreshing(true);
      try {
        await refreshProject(projectId);
      } finally {
        setRefreshing(false);
      }
    };

    void refresh().catch(() => undefined);
  };

  const syncHoveredStage = (nextStageId: string | null) => {
    if (hoveredStageIdRef.current === nextStageId) {
      return;
    }

    hoveredStageIdRef.current = nextStageId;
    setHoveredStageId(nextStageId);
  };

  const stopBoardAutoScroll = () => {
    if (autoScrollIntervalRef.current === null) {
      return;
    }

    clearInterval(autoScrollIntervalRef.current);
    autoScrollIntervalRef.current = null;
  };

  const primeBoardFrames = async () => {
    stageFramesRef.current = await measureStageFrames(stageRefs.current);
    itemFramesRef.current = await measureItemFrames(itemRefs.current);
    boardViewportFrameRef.current = await measureViewFrame(
      boardViewportRef.current,
    );
  };

  const syncTimelineScroll = (source: "header" | "body", offsetX: number) => {
    timelineScrollOffsetRef.current = offsetX;

    if (
      timelineScrollSyncSourceRef.current !== null &&
      timelineScrollSyncSourceRef.current !== source
    ) {
      return;
    }

    const target =
      source === "header"
        ? timelineBodyScrollRef.current
        : timelineHeaderScrollRef.current;
    if (!target) {
      return;
    }

    timelineScrollSyncSourceRef.current = source;
    target.scrollTo({ x: offsetX, animated: false });
    requestAnimationFrame(() => {
      if (timelineScrollSyncSourceRef.current === source) {
        timelineScrollSyncSourceRef.current = null;
      }
    });
  };

  const updateHoveredStage = (absoluteX: number) => {
    if (stageFramesRef.current.length === 0) {
      return;
    }

    syncHoveredStage(
      pickStageIdForHorizontalDrop(stageFramesRef.current, absoluteX),
    );
  };

  const maybeAutoScrollBoard = (absoluteX: number) => {
    lastDragAbsoluteXRef.current = absoluteX;

    const boardViewport = boardViewportFrameRef.current;
    if (!boardViewport) {
      stopBoardAutoScroll();
      return;
    }

    const delta = getBoardAutoScrollDelta({
      absoluteX,
      viewportX: boardViewport.x,
      viewportWidth: boardViewport.width,
      scrollOffset: boardScrollOffsetRef.current,
      contentWidth: boardContentWidthRef.current,
    });

    if (delta === 0) {
      stopBoardAutoScroll();
      return;
    }

    if (autoScrollIntervalRef.current !== null) {
      return;
    }

    autoScrollIntervalRef.current = setInterval(() => {
      const viewport = boardViewportFrameRef.current;
      if (!viewport) {
        stopBoardAutoScroll();
        return;
      }

      const nextDelta = getBoardAutoScrollDelta({
        absoluteX: lastDragAbsoluteXRef.current,
        viewportX: viewport.x,
        viewportWidth: viewport.width,
        scrollOffset: boardScrollOffsetRef.current,
        contentWidth: boardContentWidthRef.current,
      });

      if (nextDelta === 0) {
        stopBoardAutoScroll();
        return;
      }

      const maxOffset = Math.max(
        boardContentWidthRef.current - viewport.width,
        0,
      );
      const nextOffset = clampNumber(
        boardScrollOffsetRef.current + nextDelta,
        0,
        maxOffset,
      );
      const appliedDelta = nextOffset - boardScrollOffsetRef.current;
      if (appliedDelta === 0) {
        stopBoardAutoScroll();
        return;
      }

      boardScrollOffsetRef.current = nextOffset;
      boardScrollRef.current?.scrollTo({ x: nextOffset, animated: false });
      dragAutoScrollCompensation.value += appliedDelta;
      stageFramesRef.current = stageFramesRef.current.map((frame) => ({
        ...frame,
        x: frame.x - appliedDelta,
      }));
      syncHoveredStage(
        pickStageIdForHorizontalDrop(
          stageFramesRef.current,
          lastDragAbsoluteXRef.current,
        ),
      );
    }, BOARD_EDGE_AUTO_SCROLL_INTERVAL_MS);
  };

  const handleDragMove = (absoluteX: number) => {
    updateHoveredStage(absoluteX);
    maybeAutoScrollBoard(absoluteX);
  };

  const moveCardToStage = async (
    itemId: string,
    currentStageId: string,
    absoluteX: number,
    absoluteY: number,
  ) => {
    const targetStageId =
      hoveredStageIdRef.current ??
      pickStageIdForHorizontalDrop(stageFramesRef.current, absoluteX);
    const beforeItemId = targetStageId
      ? pickBeforeItemIdForVerticalDrop(
          itemFramesRef.current,
          targetStageId,
          itemId,
          absoluteY,
        )
      : null;
    stopBoardAutoScroll();
    syncHoveredStage(null);
    if (!targetStageId) {
      return;
    }
    if (
      targetStageId === currentStageId &&
      beforeItemId ===
        currentNextItemId(itemFramesRef.current, currentStageId, itemId)
    ) {
      return;
    }

    try {
      setMoveError(null);
      setMovingItemId(itemId);
      await moveItem(projectId, itemId, targetStageId, beforeItemId);
    } catch (error) {
      setMoveError(
        error instanceof Error ? error.message : t("project.moveItemFailed"),
      );
    } finally {
      setMovingItemId((current) => (current === itemId ? null : current));
    }
  };

  const projectScrollStickyHeaderIndices =
    viewMode === "timeline" && timeline ? [3] : undefined;

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: "",
        }}
      />
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <View
          className="h-16 flex-row items-center justify-between px-5"
          style={webContentFrameStyle}
        >
          {onBack ? (
            <HeaderIconButton
              accessibilityLabel={t("common.back")}
              backgroundColor={theme.card}
              borderColor={theme.border}
              onPress={onBack}
            >
              <ChevronLeft
                color={theme.foreground}
                size={30}
                strokeWidth={2.4}
              />
            </HeaderIconButton>
          ) : (
            <View className="h-12 w-12" />
          )}
          <View className="flex-row items-center gap-2">
            <HeaderIconButton
              accessibilityLabel={t("project.share")}
              backgroundColor={theme.card}
              borderColor={theme.border}
              onPress={() => {
                setShareError(null);
                setIsShareModalOpen(true);
              }}
            >
              <Share2 color={theme.foreground} size={24} strokeWidth={2.1} />
            </HeaderIconButton>
            {canManageCurrentProject && onOpenSettings ? (
              <HeaderIconButton
                accessibilityLabel={t("project.settingsSetup")}
                backgroundColor={theme.card}
                borderColor={theme.border}
                onPress={onOpenSettings}
              >
                <Settings2
                  color={theme.foreground}
                  size={24}
                  strokeWidth={2.1}
                />
              </HeaderIconButton>
            ) : null}
          </View>
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          testID="project-scroll-view"
          className="flex-1"
          contentContainerClassName="gap-5 px-5 pb-12 pt-5"
          contentContainerStyle={withWebContentFrame()}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          scrollEnabled={draggingItemId === null}
          stickyHeaderIndices={projectScrollStickyHeaderIndices}
        >
          <Card testID="project-header-card" className="p-5">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1">
                <Typography variant="label">
                  {project.project.key_prefix}
                </Typography>
                <Typography variant="h1" className="mt-2">
                  {project.project.name}
                </Typography>
                <Typography
                  variant="body"
                  className="mt-2 text-muted-foreground"
                >
                  {project.project.description}
                </Typography>
              </View>
              <View className="rounded-xl bg-muted px-3 py-2">
                <Typography
                  variant="label"
                  className="text-[10px] text-foreground"
                >
                  {t("project.taskCount", { count: activeItems.length })}
                </Typography>
                {archivedItems.length > 0 ? (
                  <Typography
                    variant="caption"
                    className="mt-0.5 text-center text-muted-foreground"
                  >
                    {t("project.archivedCount", {
                      count: archivedItems.length,
                    })}
                  </Typography>
                ) : null}
              </View>
            </View>

            <View className="mt-5 h-14 flex-row items-stretch gap-3">
              <TextInput
                accessibilityLabel={t("project.quickItemTitle")}
                className="flex-1 rounded-xl border border-border bg-card px-4 text-base text-foreground"
                onChangeText={setDraftTitle}
                onSubmitEditing={() => {
                  void handleCreateQuickItem();
                }}
                placeholder={t("project.addTask")}
                placeholderTextColor="#64748B"
                returnKeyType="done"
                style={{
                  height: "100%",
                  fontSize: 16,
                }}
                submitBehavior="blurAndSubmit"
                value={draftTitle}
              />
              <Button
                accessibilityLabel={t("project.createTask")}
                size="icon"
                className="h-full w-14 rounded-xl"
                disabled={draftTitle.trim().length === 0}
                icon={<Plus size={22} color={theme.card} />}
                onPress={handleCreateQuickItem}
              />
            </View>
          </Card>

          <View className="gap-3 px-1">
            <View className="flex-row items-center justify-between gap-3">
              <View className="relative flex-1 justify-center">
                <TextInput
                  accessibilityLabel={t("project.searchTasks")}
                  className="rounded-xl border border-border bg-card px-4 text-base text-foreground"
                  multiline={false}
                  numberOfLines={1}
                  onChangeText={setSearchQuery}
                  placeholder={t("project.searchTasksPlaceholder")}
                  placeholderTextColor="#64748B"
                  style={{
                    height: 44,
                    fontSize: 16,
                    lineHeight: 20,
                    paddingVertical: 0,
                    paddingRight: searchQuery.trim().length > 0 ? 42 : 16,
                  }}
                  value={searchQuery}
                />
                {searchQuery.trim().length > 0 ? (
                  <Pressable
                    accessibilityLabel={t("common.clearSearch")}
                    className="absolute right-3 h-6 w-6 items-center justify-center rounded-full active:opacity-80"
                    hitSlop={8}
                    onPress={() => setSearchQuery("")}
                    pointerEvents="box-only"
                  >
                    <X
                      color={theme.mutedForeground}
                      size={16}
                      strokeWidth={2}
                    />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                accessibilityLabel={t("project.openViewControls")}
                accessibilityRole="button"
                className="h-11 w-11 items-center justify-center rounded-xl border border-border bg-background active:opacity-80"
                hitSlop={12}
                onPress={() => setControlsOpen(true)}
                pointerEvents="box-only"
              >
                <View style={{ opacity: 0.58 }}>
                  <SlidersHorizontal
                    color={theme.mutedForeground}
                    size={18}
                    strokeWidth={1.8}
                  />
                </View>
              </Pressable>
            </View>
            <Typography variant="caption">{controlsSummary}</Typography>
          </View>

          {viewMode === "board" ? (
            <View ref={boardViewportRef}>
              <ScrollView
                ref={boardScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                className="-mx-5"
                contentContainerClassName="px-5"
                onContentSizeChange={(width) => {
                  boardContentWidthRef.current = width;
                }}
                onScroll={(event) => {
                  boardScrollOffsetRef.current =
                    event.nativeEvent.contentOffset.x;
                }}
                scrollEventThrottle={16}
                scrollEnabled={draggingItemId === null}
              >
                <View className="flex-row gap-4 pb-2">
                  {displayedStages.map((stage) => {
                    const stageItems = visibleItems.filter(
                      (item) => item.stage_id === stage.id,
                    );
                    const stageActiveItemCount =
                      activeItemCountsByStage[stage.id] ?? 0;
                    const badgeItemCount =
                      archiveFilter === "active" && stage.wip_limit
                        ? stageActiveItemCount
                        : stageItems.length;
                    const isOverWIPLimit = Boolean(
                      archiveFilter === "active" &&
                      stage.wip_limit &&
                      stageActiveItemCount > stage.wip_limit,
                    );

                    return (
                      <View
                        key={stage.id}
                        className="w-72"
                        ref={(node) => {
                          stageRefs.current[stage.id] = node;
                        }}
                        style={{
                          zIndex:
                            draggingStageId === stage.id
                              ? 40
                              : hoveredStageId === stage.id
                                ? 20
                                : 1,
                        }}
                      >
                        <Card
                          className="flex-1 p-4"
                          style={boardStageCardStyle(
                            stage,
                            theme,
                            hoveredStageId === stage.id,
                          )}
                        >
                          <View className="flex-row items-center justify-between gap-3">
                            <View className="min-w-0 flex-1">
                              <Typography variant="h3" numberOfLines={1}>
                                {stage.name}
                              </Typography>
                              {archiveFilter === "active" && stage.wip_limit ? (
                                <Typography
                                  variant="caption"
                                  className="mt-1 font-semibold"
                                  style={{
                                    color: isOverWIPLimit
                                      ? theme.destructive
                                      : theme.mutedForeground,
                                  }}
                                >
                                  {t("project.wipLimit", {
                                    limit: stage.wip_limit,
                                  })}
                                </Typography>
                              ) : null}
                            </View>
                            <View
                              accessibilityLabel={`Stage ${stage.name} count ${badgeItemCount}`}
                              className={`rounded-full px-2 py-0.5 ${badgeClass(stage)}`}
                              style={
                                isOverWIPLimit
                                  ? { backgroundColor: theme.destructive }
                                  : undefined
                              }
                            >
                              <Typography
                                variant="label"
                                className="text-[10px] text-white"
                              >
                                {archiveFilter === "active" && stage.wip_limit
                                  ? `${stageActiveItemCount}/${stage.wip_limit}`
                                  : badgeItemCount}
                              </Typography>
                            </View>
                          </View>

                          {isOverWIPLimit ? (
                            <Typography
                              variant="caption"
                              className="mt-3 font-semibold"
                              style={{ color: theme.destructive }}
                            >
                              {t("project.wipLimitExceeded")}
                            </Typography>
                          ) : null}

                          <View className="mt-4 gap-3">
                            {stageItems.map((item) => {
                              const assignee = item.assignee_user_id
                                ? (project.members.find(
                                    (member) =>
                                      member.user_id === item.assignee_user_id,
                                  ) ?? null)
                                : null;
                              const assigneeDisplayName = item.assignee_user_id
                                ? null
                                : item.assignee_display_name?.trim() || null;
                              return (
                                <View
                                  key={item.id}
                                  collapsable={false}
                                  ref={(node) => {
                                    itemRefs.current[`${stage.id}:${item.id}`] =
                                      node;
                                  }}
                                >
                                  <ItemCard
                                    item={item}
                                    stage={stage}
                                    assignee={assignee}
                                    assigneeDisplayName={assigneeDisplayName}
                                    moving={movingItemId === item.id}
                                    dragEnabled={archiveFilter === "active"}
                                    autoScrollCompensation={
                                      dragAutoScrollCompensation
                                    }
                                    onDrop={(absoluteX, absoluteY) => {
                                      void moveCardToStage(
                                        item.id,
                                        item.stage_id,
                                        absoluteX,
                                        absoluteY,
                                      );
                                    }}
                                    onDragMove={handleDragMove}
                                    onDragStateChange={(dragging) => {
                                      dragAutoScrollCompensation.value = 0;
                                      setDraggingItemId(
                                        dragging ? item.id : null,
                                      );
                                      if (dragging) {
                                        setDraggingStageId(stage.id);
                                        void primeBoardFrames();
                                        return;
                                      }
                                      stopBoardAutoScroll();
                                      setDraggingStageId((current) =>
                                        current === stage.id ? null : current,
                                      );
                                      syncHoveredStage(null);
                                    }}
                                    onPress={() => onOpenItem?.(item.id)}
                                  />
                                </View>
                              );
                            })}
                            {stageItems.length === 0 ? (
                              <Typography
                                variant="caption"
                                className="text-muted-foreground italic"
                              >
                                {t("project.noTasksView")}
                              </Typography>
                            ) : null}
                          </View>
                        </Card>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          ) : null}

          {viewMode === "list" ? (
            <View className="gap-3">
              {visibleItems.map((item) => {
                const stage = sortedStages.find(
                  (candidate) => candidate.id === item.stage_id,
                );
                const assignee = item.assignee_user_id
                  ? (project.members.find(
                      (member) => member.user_id === item.assignee_user_id,
                    ) ?? null)
                  : null;
                const assigneeDisplayName = item.assignee_user_id
                  ? null
                  : item.assignee_display_name?.trim() || null;

                return (
                  <ListItemRow
                    key={item.id}
                    assignee={assignee}
                    assigneeDisplayName={assigneeDisplayName}
                    item={item}
                    onPress={() => onOpenItem?.(item.id)}
                    stage={stage}
                  />
                );
              })}
            </View>
          ) : null}

          {viewMode === "timeline" ? (
            <Card className="p-5">
              <Typography variant="label" className="text-secondary">
                {t("project.timelineWindow")}
              </Typography>
              <Typography variant="h2" className="mt-2">
                {timeline
                  ? t("project.to", {
                      start: formatDayLabel(timeline.start),
                      end: formatDayLabel(timeline.end),
                    })
                  : t("project.noScheduledWork")}
              </Typography>
            </Card>
          ) : null}

          {viewMode === "timeline" && timeline && timelineMetrics ? (
            <View className="-mx-5 bg-background px-5 py-1">
              <ScrollView
                ref={timelineHeaderScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(event) =>
                  syncTimelineScroll(
                    "header",
                    event.nativeEvent.contentOffset.x,
                  )
                }
                contentContainerClassName="pr-2"
              >
                <View
                  className="flex-row items-end"
                  style={{ width: timelineMetrics.headerWidth }}
                >
                  <View style={{ width: TIMELINE_META_COLUMN_WIDTH }} />
                  <View style={{ width: TIMELINE_ROW_GAP }} />
                  <View
                    className="flex-row items-end rounded-2xl bg-background px-2 py-3"
                    style={{ width: timelineMetrics.railWidth }}
                    testID="timeline-date-header"
                  >
                    {timeline.days.map((day, index) => (
                      <View
                        key={day.key}
                        className="items-center gap-1"
                        style={{ width: timelineMetrics.dayWidth }}
                      >
                        <Typography
                          variant="label"
                          className="text-center text-[10px]"
                        >
                          {formatTimelineColumnLabel(
                            day.date,
                            index,
                            timeline.days.length,
                          )}
                        </Typography>
                        <View
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              index === 0 || index === timeline.days.length - 1
                                ? theme.primary
                                : theme.border,
                          }}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              </ScrollView>
            </View>
          ) : null}

          {viewMode === "timeline" ? (
            timeline && timelineMetrics ? (
              <View className="gap-3">
                <ScrollView
                  ref={timelineBodyScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  scrollEventThrottle={16}
                  onScroll={(event) =>
                    syncTimelineScroll(
                      "body",
                      event.nativeEvent.contentOffset.x,
                    )
                  }
                  contentContainerClassName="gap-3 pr-2"
                >
                  <View
                    className="gap-3"
                    style={{ width: timelineMetrics.containerWidth }}
                  >
                    {sortItemsForTimeline(timelineItems).map((item) => {
                      const stage = project.stages.find(
                        (candidate) => candidate.id === item.stage_id,
                      );
                      const placement = itemTimelinePlacement(item, timeline);
                      const priorityChip = formatPriorityChip(
                        item.priority,
                        theme,
                      );

                      return (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => onOpenItem?.(item.id)}
                          testID={`timeline-row-${item.id}`}
                        >
                          <Card
                            className="p-4"
                            style={{ width: timelineMetrics.rowCardWidth }}
                          >
                            <View
                              className="flex-row items-center"
                              style={{ gap: TIMELINE_ROW_GAP }}
                            >
                              <View
                                className="justify-center"
                                style={{ width: TIMELINE_META_COLUMN_WIDTH }}
                              >
                                <Typography
                                  variant="label"
                                  className="text-muted-foreground"
                                  numberOfLines={1}
                                >
                                  {item.key}
                                </Typography>
                                <Typography
                                  variant="h3"
                                  className="mt-1"
                                  numberOfLines={2}
                                >
                                  {item.title}
                                </Typography>
                                <View
                                  className={`mt-3 self-start rounded-full px-3 py-1 ${badgeClass(stage)}`}
                                >
                                  <Typography
                                    variant="label"
                                    className="text-[10px] text-white"
                                  >
                                    {stage?.name ?? t("common.unknown")}
                                  </Typography>
                                </View>
                              </View>

                              <View
                                className="overflow-hidden rounded-2xl border border-border bg-background"
                                style={{ width: timelineMetrics.railWidth }}
                              >
                                <View className="absolute inset-0 flex-row">
                                  {timeline.days.map((day, index) => (
                                    <View
                                      key={day.key}
                                      style={{
                                        width: timelineMetrics.dayWidth,
                                        borderRightWidth:
                                          index === timeline.days.length - 1
                                            ? 0
                                            : 1,
                                        borderRightColor: theme.border,
                                        backgroundColor:
                                          index % 2 === 0
                                            ? alphaColor(theme.secondary, 0.03)
                                            : "transparent",
                                      }}
                                    />
                                  ))}
                                </View>
                                <View className="h-14 justify-center px-2">
                                  {placement
                                    ? (() => {
                                        const offsetWidth =
                                          placement.offsetDays *
                                          timelineMetrics.dayWidth;
                                        const remainingWidth = Math.max(
                                          timelineMetrics.railInnerWidth -
                                            offsetWidth,
                                          0,
                                        );
                                        const minimumBarWidth = Math.min(
                                          timelineMetrics.dayWidth * 0.72,
                                          remainingWidth,
                                        );
                                        const desiredBarWidth = Math.max(
                                          placement.widthDays *
                                            timelineMetrics.dayWidth -
                                            4,
                                          minimumBarWidth,
                                        );
                                        const barWidth = Math.min(
                                          desiredBarWidth,
                                          remainingWidth,
                                        );
                                        const progressWidth =
                                          (barWidth *
                                            clampNumber(
                                              item.progress,
                                              0,
                                              100,
                                            )) /
                                          100;

                                        return (
                                          <View
                                            className="h-8 justify-center overflow-hidden rounded-full px-3"
                                            style={{
                                              marginLeft: offsetWidth,
                                              width: barWidth,
                                              backgroundColor: lightenColor(
                                                priorityChip.color,
                                                0.18,
                                              ),
                                            }}
                                          >
                                            <View
                                              className="absolute left-0 top-0 bottom-0 overflow-hidden rounded-full"
                                              style={{
                                                width: progressWidth,
                                                backgroundColor:
                                                  priorityChip.color,
                                              }}
                                            />
                                            <View className="absolute left-3 top-0 bottom-0 justify-center">
                                              <Typography
                                                variant="caption"
                                                className="font-semibold"
                                                style={{ color: "#FFFFFF" }}
                                                numberOfLines={1}
                                              >
                                                {item.progress}%
                                              </Typography>
                                            </View>
                                          </View>
                                        );
                                      })()
                                    : null}
                                </View>
                              </View>
                            </View>
                          </Card>
                        </TouchableOpacity>
                      );
                    })}

                    {timelineUnscheduledItems.map((item) => {
                      const stage = project.stages.find(
                        (candidate) => candidate.id === item.stage_id,
                      );

                      return (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => onOpenItem?.(item.id)}
                          testID={`timeline-row-${item.id}`}
                        >
                          <Card
                            className="p-4"
                            style={{ width: timelineMetrics.rowCardWidth }}
                          >
                            <View
                              className="flex-row items-center"
                              style={{ gap: TIMELINE_ROW_GAP }}
                            >
                              <View
                                className="justify-center"
                                style={{ width: TIMELINE_META_COLUMN_WIDTH }}
                              >
                                <Typography
                                  variant="label"
                                  className="text-muted-foreground"
                                  numberOfLines={1}
                                >
                                  {item.key}
                                </Typography>
                                <Typography
                                  variant="h3"
                                  className="mt-1"
                                  numberOfLines={2}
                                >
                                  {item.title}
                                </Typography>
                                <View
                                  className={`mt-3 self-start rounded-full px-3 py-1 ${badgeClass(stage)}`}
                                >
                                  <Typography
                                    variant="label"
                                    className="text-[10px] text-white"
                                  >
                                    {stage?.name ?? t("common.unknown")}
                                  </Typography>
                                </View>
                              </View>

                              <View
                                className="justify-center rounded-2xl border border-dashed border-border bg-background px-4"
                                style={{
                                  width: timelineMetrics.railWidth,
                                  height: 56,
                                }}
                              >
                                <Typography
                                  variant="caption"
                                  className="italic text-muted-foreground"
                                >
                                  {t("project.noSchedule")}
                                </Typography>
                              </View>
                            </View>
                          </Card>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            ) : timelineUnscheduledItems.length > 0 ? (
              <View className="gap-3">
                {timelineUnscheduledItems.map((item) => {
                  const stage = project.stages.find(
                    (candidate) => candidate.id === item.stage_id,
                  );

                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => onOpenItem?.(item.id)}
                      testID={`timeline-row-${item.id}`}
                    >
                      <Card className="p-4">
                        <View className="flex-row items-start justify-between gap-3">
                          <View className="flex-1">
                            <Typography
                              variant="label"
                              className="text-muted-foreground"
                              numberOfLines={1}
                            >
                              {item.key}
                            </Typography>
                            <Typography
                              variant="h3"
                              className="mt-1"
                              numberOfLines={2}
                            >
                              {item.title}
                            </Typography>
                            <Typography
                              variant="caption"
                              className="mt-3 italic text-muted-foreground"
                            >
                              {t("project.noSchedule")}
                            </Typography>
                          </View>
                          <View
                            className={`rounded-full px-3 py-1 ${badgeClass(stage)}`}
                          >
                            <Typography
                              variant="label"
                              className="text-[10px] text-white"
                            >
                              {stage?.name ?? t("common.unknown")}
                            </Typography>
                          </View>
                        </View>
                      </Card>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Card className="border-dashed border-border/60 bg-transparent items-center py-8">
                <Typography
                  variant="body"
                  className="text-muted-foreground italic"
                >
                  {t("project.addScheduleHint")}
                </Typography>
              </Card>
            )
          ) : null}

          {viewMode !== "timeline" &&
          visibleItems.length === 0 &&
          (viewMode !== "board" || displayedStages.length === 0) ? (
            <Card className="border-dashed border-border/60 bg-transparent items-center py-8">
              <Typography
                variant="body"
                className="text-muted-foreground italic"
              >
                {hasActiveFilters
                  ? archiveFilter === "archived" && !hasSearchOrNarrowFilters
                    ? t("project.noArchivedTasks")
                    : t("project.noTasksMatch")
                  : t("project.addFirstTask")}
              </Typography>
            </Card>
          ) : null}

          {moveError ? (
            <Typography variant="caption" className="text-destructive">
              {moveError}
            </Typography>
          ) : null}
        </ScrollView>

        <ShareLinkModal
          busy={isCreatingShare}
          description={t("project.shareDescription")}
          error={shareError}
          onClose={() => {
            if (!isCreatingShare) {
              setIsShareModalOpen(false);
            }
          }}
          onSubmit={(input) => {
            void submitProjectShare(input);
          }}
          submitLabel={t("project.share")}
          title={t("project.share")}
          visible={isShareModalOpen}
        />

        <Modal
          animationType="slide"
          onRequestClose={() => setControlsOpen(false)}
          transparent
          visible={controlsOpen}
        >
          <ModalRoot>
            <View className="flex-1 w-full justify-end bg-foreground/35">
              <Pressable
                className="absolute inset-0"
                onPress={() => setControlsOpen(false)}
              />
              <SafeAreaView
                edges={["bottom"]}
                style={{
                  alignSelf: "stretch",
                  maxHeight: "86%",
                  maxWidth: "100%",
                  overflow: "hidden",
                  width: "100%",
                }}
                className="rounded-t-[24px] bg-card"
              >
                <View
                  testID="project-display-controls-modal"
                  className="gap-3 px-5 pb-5 pt-8"
                  style={{ maxHeight: "100%" }}
                >
                  <ProjectControlsSheetHeader
                    compact={compactControlsHeader}
                    onClose={() => setControlsOpen(false)}
                    summary={controlsSummary}
                  />

                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    style={{ flexGrow: 0, flexShrink: 1 }}
                    contentContainerClassName="gap-2 pb-3"
                  >
                    <Card className="bg-muted/30 border-0 p-3">
                      <Typography variant="label" className="text-secondary">
                        {t("project.taskStatus")}
                      </Typography>
                      <View className="mt-2 flex-row flex-wrap gap-2">
                        <FilterChip
                          active={archiveFilter === "active"}
                          accessibilityLabel={t("project.filterActiveTasks")}
                          label={t("project.activeTasks")}
                          onPress={() => setArchiveFilter("active")}
                        />
                        <FilterChip
                          active={archiveFilter === "archived"}
                          accessibilityLabel={t("project.filterArchivedTasks")}
                          label={t("project.archivedTasks")}
                          onPress={() => setArchiveFilter("archived")}
                        />
                      </View>
                    </Card>

                    <Card className="bg-muted/30 border-0 p-3">
                      <Typography variant="label" className="text-secondary">
                        {t("project.filterStageLabel")}
                      </Typography>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        className="mt-2"
                        contentContainerClassName="flex-row gap-2 pr-2"
                      >
                        <FilterChip
                          active={stageFilter === "all"}
                          accessibilityLabel={t("project.filterStageAll")}
                          label={t("project.allStages")}
                          onPress={() => setStageFilter("all")}
                        />
                        {sortedStages.map((stage) => (
                          <FilterChip
                            key={stage.id}
                            active={stageFilter === stage.id}
                            accessibilityLabel={t("project.filterStage", {
                              stage: stage.name,
                            })}
                            label={stage.name}
                            onPress={() => setStageFilter(stage.id)}
                          />
                        ))}
                      </ScrollView>
                    </Card>

                    <Card className="bg-muted/30 border-0 p-3">
                      <Typography variant="label" className="text-secondary">
                        {t("project.filterAssignee")}
                      </Typography>
                      <View className="mt-2 flex-row flex-wrap gap-2">
                        <FilterChip
                          active={assignedFilter === "all"}
                          accessibilityLabel={t("project.filterAssigneeAll")}
                          label={t("project.allTasks")}
                          onPress={() => setAssignedFilter("all")}
                        />
                        <FilterChip
                          active={assignedFilter === "me"}
                          accessibilityLabel={t("project.filterAssigneeMe")}
                          label={t("project.assignedToMe")}
                          onPress={() => setAssignedFilter("me")}
                        />
                      </View>
                    </Card>

                    {viewMode === "timeline" ? (
                      <Card className="bg-muted/30 border-0 p-3">
                        <Typography variant="label" className="text-secondary">
                          {t("project.timelineOrder")}
                        </Typography>
                        <Typography variant="caption" className="mt-1">
                          {t("project.timelineOrderCopy")}
                        </Typography>
                      </Card>
                    ) : (
                      <Card className="bg-muted/30 border-0 p-3">
                        <Typography variant="label" className="text-secondary">
                          {t("project.orderTasks")}
                        </Typography>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          className="mt-2"
                          contentContainerClassName="flex-row gap-2 pr-2"
                        >
                          <FilterChip
                            active={sortMode === "workflow"}
                            label={t("common.default")}
                            onPress={() => setSortMode("workflow")}
                          />
                          <FilterChip
                            active={sortMode === "title"}
                            label="A-Z"
                            onPress={() => setSortMode("title")}
                          />
                          <FilterChip
                            active={sortMode === "progress"}
                            label={t("project.completion")}
                            onPress={() => setSortMode("progress")}
                          />
                          <FilterChip
                            active={sortMode === "schedule"}
                            label={t("project.startDate")}
                            onPress={() => setSortMode("schedule")}
                          />
                        </ScrollView>
                      </Card>
                    )}

                    <Card className="bg-muted/30 border-0 p-3">
                      <Typography variant="label" className="text-secondary">
                        {t("project.view")}
                      </Typography>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        className="mt-2"
                        contentContainerClassName="flex-row gap-2 pr-2"
                      >
                        <ModeButton
                          active={viewMode === "board"}
                          label={t("project.board")}
                          onPress={() => setViewMode("board")}
                        />
                        <ModeButton
                          active={viewMode === "list"}
                          label={t("project.list")}
                          onPress={() => setViewMode("list")}
                        />
                        <ModeButton
                          active={viewMode === "timeline"}
                          label={t("project.timeline")}
                          onPress={() => setViewMode("timeline")}
                        />
                      </ScrollView>
                    </Card>
                  </ScrollView>
                </View>
              </SafeAreaView>
            </View>
          </ModalRoot>
        </Modal>
      </SafeAreaView>
    </>
  );
}

function ModeButton({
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

function ProjectControlsSheetHeader({
  compact,
  onClose,
  summary,
}: {
  compact: boolean;
  onClose: () => void;
  summary: string;
}) {
  const { t } = useI18n();
  const doneButton = (
    <Button
      accessibilityLabel={t("project.closeViewControls")}
      variant="secondary"
      size="sm"
      onPress={onClose}
      label={t("common.done")}
      className="self-start"
    />
  );
  const summaryText = (
    <Typography
      variant="h3"
      className={compact ? "min-w-0" : "mt-1"}
      numberOfLines={compact ? 2 : 3}
    >
      {summary}
    </Typography>
  );

  return (
    <View
      className={
        compact
          ? "w-full max-w-full min-w-0 gap-2"
          : "w-full max-w-full min-w-0 flex-row items-start justify-between gap-3"
      }
    >
      <View
        className={
          compact
            ? "min-w-0 flex-row items-start justify-between gap-3"
            : "min-w-0 flex-1"
        }
      >
        <Typography
          variant="label"
          className={
            compact ? "min-w-0 flex-1 text-secondary" : "text-secondary"
          }
        >
          {t("project.viewControls")}
        </Typography>
        {compact ? doneButton : null}
        {compact ? null : summaryText}
      </View>
      {compact ? summaryText : doneButton}
    </View>
  );
}

function FilterChip({
  active,
  accessibilityLabel,
  label,
  onPress,
}: {
  active: boolean;
  accessibilityLabel?: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <SelectableChip
      active={active}
      accessibilityLabel={accessibilityLabel}
      label={label}
      onPress={onPress}
    />
  );
}

function LabelChipList({
  compact = false,
  labels,
}: {
  compact?: boolean;
  labels: string[];
}) {
  const theme = useTheme();
  if (labels.length === 0) {
    return null;
  }

  const visibleLabels = labels.slice(0, compact ? 2 : 3);
  const overflowCount = labels.length - visibleLabels.length;

  return (
    <View className={`${compact ? "mt-2" : "mt-3"} flex-row flex-wrap gap-1.5`}>
      {visibleLabels.map((label) => (
        <Typography
          key={label}
          variant="caption"
          className="font-semibold"
          style={{ color: theme.primary }}
        >
          {formatHashtagLabel(label)}
        </Typography>
      ))}
      {overflowCount > 0 ? (
        <Typography
          variant="caption"
          className="font-semibold"
          style={{ color: theme.mutedForeground }}
        >
          +{overflowCount}
        </Typography>
      ) : null}
    </View>
  );
}

function ListItemRow({
  item,
  stage,
  assignee,
  assigneeDisplayName,
  onPress,
}: {
  item: ApiWorkItem;
  stage?: ApiStage;
  assignee: ProjectMemberView | null;
  assigneeDisplayName: string | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const countdown = formatDeadlineCountdown(item, stage, theme, {
    dueToday: t("project.dueToday"),
    daysLeft: (days) => t("project.daysLeft", { days }),
    daysOverdue: (days) => t("project.daysOverdue", { days }),
  });
  const priorityChip = formatPriorityChip(item.priority, theme, {
    urgent: t("priority.urgent"),
    high: t("priority.high"),
    medium: t("priority.medium"),
    low: t("priority.low"),
  });
  const assigneeLabel = assignee
    ? getUserDisplayName(assignee, assignee.user_id)
    : assigneeDisplayName;
  const blockedLabel = formatBlockedPillLabel(item, t);

  return (
    <TouchableOpacity onPress={onPress} testID={`list-row-${item.id}`}>
      <Card className="p-4">
        <View className="flex-row items-start gap-3">
          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <Typography
                variant="label"
                className="text-[10px] text-muted-foreground"
                numberOfLines={1}
              >
                {item.key}
              </Typography>
              <View className={`rounded-full px-2.5 py-1 ${badgeClass(stage)}`}>
                <Typography variant="label" className="text-[10px] text-white">
                  {stage?.name ?? t("common.unknown")}
                </Typography>
              </View>
            </View>
            <Typography
              variant="body"
              className="mt-2 font-semibold"
              numberOfLines={2}
            >
              {item.title}
            </Typography>
            <LabelChipList labels={item.labels} />
            <View className="mt-3 flex-row flex-wrap items-center gap-2">
              <View
                className="rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: alphaColor(priorityChip.color, 0.14),
                }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: priorityChip.color }}
                >
                  {priorityChip.label}
                </Typography>
              </View>
              <View
                className="rounded-full px-2.5 py-1"
                style={{ backgroundColor: alphaColor(theme.primary, 0.1) }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: theme.primary }}
                >
                  {item.progress}%
                </Typography>
              </View>
              {item.estimate_points ? (
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor: alphaColor(theme.secondary, 0.12),
                  }}
                >
                  <Typography
                    variant="caption"
                    className="font-semibold"
                    style={{ color: theme.secondary }}
                  >
                    {t("task.storyPointsShort", {
                      count: item.estimate_points,
                    })}
                  </Typography>
                </View>
              ) : null}
              {countdown ? (
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor: alphaColor(countdown.color, 0.14),
                  }}
                >
                  <Typography
                    variant="caption"
                    className="font-semibold"
                    style={{ color: countdown.color }}
                  >
                    {countdown.label}
                  </Typography>
                </View>
              ) : null}
              {item.blocked ? (
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor: alphaColor(theme.destructive, 0.14),
                  }}
                >
                  <Typography
                    variant="caption"
                    className="font-semibold"
                    style={{ color: theme.destructive }}
                  >
                    {blockedLabel}
                  </Typography>
                </View>
              ) : null}
              {item.archived_at ? (
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor: alphaColor(theme.mutedForeground, 0.12),
                  }}
                >
                  <Typography
                    variant="caption"
                    className="font-semibold"
                    style={{ color: theme.mutedForeground }}
                  >
                    {t("task.archived")}
                  </Typography>
                </View>
              ) : null}
            </View>
          </View>
          {assignee ? (
            <View
              accessible
              accessibilityLabel={`Assignee ${assigneeLabel}`}
              className="pt-1"
            >
              <UserAvatar user={assignee} size={30} />
            </View>
          ) : assigneeDisplayName ? (
            <View
              accessible
              accessibilityLabel={`Assignee ${assigneeDisplayName}`}
              className="pt-1"
            >
              <UserAvatar
                user={{ display_name: assigneeDisplayName }}
                size={30}
              />
            </View>
          ) : null}
          <View className="pt-2">
            <ChevronRight
              color={theme.mutedForeground}
              size={18}
              strokeWidth={1.9}
            />
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}

function ItemCard({
  item,
  stage,
  assignee,
  assigneeDisplayName,
  moving,
  dragEnabled,
  autoScrollCompensation,
  onDrop,
  onDragMove,
  onDragStateChange,
  onPress,
}: {
  item: ApiWorkItem;
  stage?: ApiStage;
  assignee: ProjectMemberView | null;
  assigneeDisplayName: string | null;
  moving: boolean;
  dragEnabled: boolean;
  autoScrollCompensation: SharedValue<number>;
  onDrop: (absoluteX: number, absoluteY: number) => void;
  onDragMove: (absoluteX: number) => void;
  onDragStateChange: (dragging: boolean) => void;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const isDragging = useSharedValue(false);
  const countdown = formatDeadlineCountdown(item, stage, theme, {
    dueToday: t("project.dueToday"),
    daysLeft: (days) => t("project.daysLeft", { days }),
    daysOverdue: (days) => t("project.daysOverdue", { days }),
  });
  const priorityChip = formatPriorityChip(item.priority, theme, {
    urgent: t("priority.urgent"),
    high: t("priority.high"),
    medium: t("priority.medium"),
    low: t("priority.low"),
  });
  const assigneeLabel = assignee
    ? getUserDisplayName(assignee, assignee.user_id)
    : assigneeDisplayName;
  const blockedLabel = formatBlockedPillLabel(item, t, true);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          translateX.value +
          (isDragging.value ? autoScrollCompensation.value : 0),
      },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
    zIndex: isDragging.value ? 30 : 1,
    elevation: isDragging.value ? 10 : 0,
    shadowOpacity: isDragging.value ? 0.16 : 0,
    shadowRadius: isDragging.value ? 12 : 0,
    shadowOffset: isDragging.value
      ? { width: 0, height: 8 }
      : { width: 0, height: 0 },
  }));

  const panGesture = Gesture.Pan()
    .enabled(dragEnabled && !moving)
    .activateAfterLongPress(180)
    .onStart(() => {
      isDragging.value = true;
      scale.value = withTiming(1.02, { duration: 120 });
      runOnJS(onDragStateChange)(true);
    })
    .onUpdate((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY;
      runOnJS(onDragMove)(event.absoluteX);
    })
    .onFinalize((event) => {
      const didDrag = isDragging.value;
      isDragging.value = false;
      scale.value = withTiming(1, { duration: 160 });
      translateX.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(0, { duration: 180 });
      if (didDrag) {
        runOnJS(onDrop)(event.absoluteX, event.absoluteY);
      }
      runOnJS(onDragStateChange)(false);
    });
  const tapGesture = Gesture.Tap()
    .enabled(!moving)
    .onEnd((_event, success) => {
      if (success) {
        runOnJS(onPress)();
      }
    });
  const cardGesture = Gesture.Race(tapGesture, panGesture);

  return (
    <GestureDetector gesture={cardGesture}>
      <Animated.View style={animatedStyle}>
        <Card className="bg-background border-border p-3">
          <View className="flex-row items-start gap-3">
            <View className="min-w-0 flex-1">
              <Typography
                variant="label"
                className="text-[10px] text-muted-foreground"
              >
                {item.key}
              </Typography>
              <Typography variant="body" className="mt-1 font-semibold">
                {item.title}
              </Typography>
              <LabelChipList labels={item.labels} compact />
            </View>
            {assignee ? (
              <View
                accessible
                accessibilityLabel={`Assignee ${assigneeLabel}`}
                className="pt-0.5"
              >
                <UserAvatar user={assignee} size={28} />
              </View>
            ) : assigneeDisplayName ? (
              <View
                accessible
                accessibilityLabel={`Assignee ${assigneeDisplayName}`}
                className="pt-0.5"
              >
                <UserAvatar
                  user={{ display_name: assigneeDisplayName }}
                  size={28}
                />
              </View>
            ) : null}
          </View>
          <View className="mt-3 flex-row flex-wrap items-center gap-2">
            <View
              className="rounded-full px-2.5 py-1"
              style={{
                backgroundColor: alphaColor(priorityChip.color, 0.14),
              }}
            >
              <Typography
                variant="caption"
                className="font-semibold"
                style={{ color: priorityChip.color }}
              >
                {priorityChip.label}
              </Typography>
            </View>
            {countdown ? (
              <View
                className="rounded-full px-2.5 py-1"
                style={{ backgroundColor: alphaColor(countdown.color, 0.14) }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: countdown.color }}
                >
                  {countdown.label}
                </Typography>
              </View>
            ) : null}
            {item.estimate_points ? (
              <View
                className="rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: alphaColor(theme.secondary, 0.12),
                }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: theme.secondary }}
                >
                  {t("task.storyPointsShort", {
                    count: item.estimate_points,
                  })}
                </Typography>
              </View>
            ) : null}
            {item.blocked ? (
              <View
                className="rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: alphaColor(theme.destructive, 0.14),
                }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: theme.destructive }}
                >
                  {blockedLabel}
                </Typography>
              </View>
            ) : null}
            {item.archived_at ? (
              <View
                className="rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: alphaColor(theme.mutedForeground, 0.12),
                }}
              >
                <Typography
                  variant="caption"
                  className="font-semibold"
                  style={{ color: theme.mutedForeground }}
                >
                  {t("task.archived")}
                </Typography>
              </View>
            ) : null}
          </View>
        </Card>
      </Animated.View>
    </GestureDetector>
  );
}

function formatBlockedPillLabel(
  item: ApiWorkItem,
  t: ReturnType<typeof useI18n>["t"],
  compact = false,
) {
  if (compact) {
    return t("task.blocked");
  }
  const reason = item.blocked_reason.trim();
  return reason ? `${t("task.blocked")}: ${reason}` : t("task.blocked");
}

async function measureStageFrames(stageRefs: Record<string, View | null>) {
  return (
    await Promise.all(
      Object.entries(stageRefs).map(async ([stageId, node]) => {
        const frame = await measureViewFrame(node);
        return frame ? { stageId, ...frame } : null;
      }),
    )
  ).filter(
    (
      frame,
    ): frame is {
      stageId: string;
      x: number;
      y: number;
      width: number;
      height: number;
    } => Boolean(frame),
  );
}

async function measureItemFrames(itemRefs: Record<string, View | null>) {
  const frames = await Promise.all(
    Object.entries(itemRefs).map(async ([key, node]) => {
      const [stageId, itemId] = key.split(":", 2);
      if (!stageId || !itemId) {
        return null;
      }
      const frame = await measureViewFrame(node);
      return frame
        ? { stageId, itemId, y: frame.y, height: frame.height }
        : null;
    }),
  );
  return frames.filter(
    (
      frame,
    ): frame is {
      stageId: string;
      itemId: string;
      y: number;
      height: number;
    } => Boolean(frame),
  );
}

function currentNextItemId(
  itemFrames: { stageId: string; itemId: string; y: number; height: number }[],
  stageId: string,
  itemId: string,
) {
  const orderedStageItems = itemFrames
    .filter((frame) => frame.stageId === stageId)
    .sort((left, right) => left.y - right.y);
  const currentIndex = orderedStageItems.findIndex(
    (frame) => frame.itemId === itemId,
  );
  return currentIndex >= 0
    ? (orderedStageItems[currentIndex + 1]?.itemId ?? null)
    : null;
}

function measureViewFrame(
  node: {
    measureInWindow?: (
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => void;
  } | null,
) {
  return new Promise<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>((resolve) => {
    if (!node || typeof node.measureInWindow !== "function") {
      resolve(null);
      return;
    }

    node.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) {
        resolve(null);
        return;
      }
      resolve({ x, y, width, height });
    });
  });
}

export {
  boardStageCardStyle,
  buildTimelineWindow,
  getBoardAutoScrollDelta,
  itemTimelinePlacement,
  pickBeforeItemIdForVerticalDrop,
  pickStageIdForHorizontalDrop,
} from "@/features/project/project-screen-helpers";
