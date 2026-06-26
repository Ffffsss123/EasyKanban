import type { ApiStage, ApiWorkItem, ProjectMemberView } from "@/api/contracts";
import type { useTheme } from "@/hooks/use-theme";
import { getUserDisplayName } from "@/lib/user-identity";

export type ViewMode = "board" | "list" | "timeline";
export type SortMode = "workflow" | "title" | "progress" | "schedule";
export type ArchiveFilter = "active" | "archived";

export const BOARD_EDGE_AUTO_SCROLL_ZONE = 88;
export const BOARD_EDGE_AUTO_SCROLL_INTERVAL_MS = 48;
export const BOARD_EDGE_AUTO_SCROLL_MAX_STEP = 14;
export const BOARD_EDGE_AUTO_SCROLL_MIN_STEP = 4;
export const TIMELINE_DAY_WIDTH = 42;
export const TIMELINE_MIN_WIDTH = 280;
export const TIMELINE_META_COLUMN_WIDTH = 152;
export const TIMELINE_ROW_GAP = 12;

export function pickStageIdForHorizontalDrop(
  stageFrames: { stageId: string; x: number; width: number }[],
  absoluteX: number,
) {
  const target = stageFrames.find(
    (frame) => absoluteX >= frame.x && absoluteX <= frame.x + frame.width,
  );
  return target?.stageId ?? null;
}

export function pickBeforeItemIdForVerticalDrop(
  itemFrames: {
    stageId: string;
    itemId: string;
    y: number;
    height: number;
  }[],
  stageId: string,
  draggingItemId: string,
  absoluteY: number,
) {
  const stageItems = itemFrames
    .filter(
      (frame) => frame.stageId === stageId && frame.itemId !== draggingItemId,
    )
    .sort((left, right) => left.y - right.y);
  const target = stageItems.find(
    (frame) => absoluteY < frame.y + frame.height / 2,
  );
  return target?.itemId ?? null;
}

export function getBoardAutoScrollDelta({
  absoluteX,
  viewportX,
  viewportWidth,
  scrollOffset,
  contentWidth,
}: {
  absoluteX: number;
  viewportX: number;
  viewportWidth: number;
  scrollOffset: number;
  contentWidth: number;
}) {
  if (viewportWidth <= 0 || contentWidth <= viewportWidth) {
    return 0;
  }

  const maxOffset = Math.max(contentWidth - viewportWidth, 0);
  const viewportRight = viewportX + viewportWidth;
  const leftEdgeDistance = absoluteX - viewportX;
  if (leftEdgeDistance <= BOARD_EDGE_AUTO_SCROLL_ZONE && scrollOffset > 0) {
    return -edgeAutoScrollStep(leftEdgeDistance);
  }

  const rightEdgeDistance = viewportRight - absoluteX;
  if (
    rightEdgeDistance <= BOARD_EDGE_AUTO_SCROLL_ZONE &&
    scrollOffset < maxOffset
  ) {
    return edgeAutoScrollStep(rightEdgeDistance);
  }

  return 0;
}

function edgeAutoScrollStep(distanceToEdge: number) {
  const normalizedDistance = clampNumber(
    distanceToEdge,
    0,
    BOARD_EDGE_AUTO_SCROLL_ZONE,
  );
  const ratio = 1 - normalizedDistance / BOARD_EDGE_AUTO_SCROLL_ZONE;
  return Math.round(
    BOARD_EDGE_AUTO_SCROLL_MIN_STEP +
      ratio *
        (BOARD_EDGE_AUTO_SCROLL_MAX_STEP - BOARD_EDGE_AUTO_SCROLL_MIN_STEP),
  );
}

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function boardStageCardStyle(
  stage: ApiStage,
  theme: ReturnType<typeof useTheme>,
  hovered: boolean,
) {
  const accent = boardStageAccent(stage, theme);
  return {
    borderColor: alphaColor(accent, hovered ? 0.28 : 0.18),
    backgroundColor: alphaColor(accent, hovered ? 0.12 : 0.08),
  };
}

function boardStageAccent(stage: ApiStage, theme: ReturnType<typeof useTheme>) {
  switch (stage.category) {
    case "done":
      return theme.success;
    case "in_progress":
      return theme.primary;
    case "todo":
      return theme.warning;
    default:
      return theme.mutedForeground;
  }
}

export function badgeClass(stage?: ApiStage) {
  if (!stage) {
    return "bg-secondary";
  }

  switch (stage.category) {
    case "done":
      return "bg-success";
    case "in_progress":
      return "bg-secondary";
    default:
      return "bg-muted-foreground/60";
  }
}

export function buildTimelineWindow(items: ApiWorkItem[]) {
  const datedItems = items
    .map((item) => {
      const start = parseItemDate(item.start_time ?? item.end_time);
      const end = parseItemDate(item.end_time ?? item.start_time);
      if (!start || !end) {
        return null;
      }
      return {
        start: startOfDay(start),
        end: startOfDay(end < start ? start : end),
      };
    })
    .filter((entry): entry is { start: Date; end: Date } => Boolean(entry));

  if (datedItems.length === 0) {
    return null;
  }

  const start = datedItems.reduce(
    (current, entry) => (entry.start < current ? entry.start : current),
    datedItems[0].start,
  );
  const end = datedItems.reduce(
    (current, entry) => (entry.end > current ? entry.end : current),
    datedItems[0].end,
  );
  const spanDays = Math.max(daysBetween(start, end) + 1, 1);

  return {
    start,
    end,
    spanDays,
    days: Array.from({ length: spanDays }, (_, index) => {
      const date = addDays(start, index);
      return {
        key: `${date.toISOString()}-${index}`,
        date,
        label: formatDayLabel(date),
      };
    }),
  };
}

export function sortItemsForTimeline(items: ApiWorkItem[]) {
  return [...items].sort((left, right) => {
    const leftStart =
      parseItemDate(left.start_time ?? left.end_time)?.getTime() ??
      Number.MAX_SAFE_INTEGER;
    const rightStart =
      parseItemDate(right.start_time ?? right.end_time)?.getTime() ??
      Number.MAX_SAFE_INTEGER;
    if (leftStart !== rightStart) {
      return leftStart - rightStart;
    }
    return left.key.localeCompare(right.key);
  });
}

export function buildControlsSummary({
  viewMode,
  stageName,
  assigneeFilter,
  archiveFilter = "active",
  searchActive,
  visibleCount,
  totalCount,
  labels,
}: {
  viewMode: ViewMode;
  stageName?: string;
  assigneeFilter: "all" | "me";
  archiveFilter?: ArchiveFilter;
  searchActive: boolean;
  visibleCount: number;
  totalCount: number;
  labels?: {
    boardView: string;
    listView: string;
    timelineView: string;
    allStages: string;
    assignedToMe: string;
    archivedTasks: string;
    searchOn: string;
    visible: (visibleCount: number, totalCount: number) => string;
  };
}) {
  const defaultLabels = {
    boardView: "Board view",
    listView: "List view",
    timelineView: "Timeline view",
    allStages: "All stages",
    assignedToMe: "Assigned to me",
    archivedTasks: "Archived tasks",
    searchOn: "Search on",
    visible: (visible: number, total: number) =>
      `${visible} of ${total} visible`,
  };
  const summaryLabels = labels ?? defaultLabels;
  const segments = [
    viewMode === "board"
      ? summaryLabels.boardView
      : viewMode === "list"
        ? summaryLabels.listView
        : summaryLabels.timelineView,
    stageName ? stageName : summaryLabels.allStages,
  ];
  if (assigneeFilter === "me") {
    segments.push(summaryLabels.assignedToMe);
  }
  if (archiveFilter === "archived") {
    segments.push(summaryLabels.archivedTasks);
  }
  if (searchActive) {
    segments.push(summaryLabels.searchOn);
  }
  segments.push(summaryLabels.visible(visibleCount, totalCount));
  return segments.join(" · ");
}

function capitalizeWord(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function sortWorkItems(
  items: ApiWorkItem[],
  stages: ApiStage[],
  sortMode: SortMode,
) {
  const stageOrder = new Map(stages.map((stage) => [stage.id, stage.order]));
  const sortedItems = [...items];
  sortedItems.sort((left, right) => {
    switch (sortMode) {
      case "title":
        return left.title.localeCompare(right.title);
      case "progress":
        if (right.progress !== left.progress) {
          return right.progress - left.progress;
        }
        return left.key.localeCompare(right.key);
      case "schedule": {
        const leftStart =
          parseItemDate(left.start_time)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const rightStart =
          parseItemDate(right.start_time)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        if (leftStart !== rightStart) {
          return leftStart - rightStart;
        }
        return left.key.localeCompare(right.key);
      }
      default: {
        const leftStageOrder =
          stageOrder.get(left.stage_id) ?? Number.MAX_SAFE_INTEGER;
        const rightStageOrder =
          stageOrder.get(right.stage_id) ?? Number.MAX_SAFE_INTEGER;
        if (leftStageOrder !== rightStageOrder) {
          return leftStageOrder - rightStageOrder;
        }
        const leftSortOrder = left.sort_order ?? 0;
        const rightSortOrder = right.sort_order ?? 0;
        if (leftSortOrder !== rightSortOrder) {
          return leftSortOrder - rightSortOrder;
        }
        return left.key.localeCompare(right.key);
      }
    }
  });
  return sortedItems;
}

export function matchesItemFilter(
  item: ApiWorkItem,
  stages: ApiStage[],
  members: ProjectMemberView[],
  currentUserId: string | null,
  searchQuery: string,
  stageFilter: string,
  assigneeFilter: "all" | "me",
  formatStoryPoints: (points: number) => string = (points) =>
    `${points} story points`,
) {
  if (stageFilter !== "all" && item.stage_id !== stageFilter) {
    return false;
  }
  if (assigneeFilter === "me" && item.assignee_user_id !== currentUserId) {
    return false;
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }

  const stageName =
    stages.find((stage) => stage.id === item.stage_id)?.name ?? "";
  const assigneeName = item.assignee_user_id
    ? getUserDisplayName(
        members.find((member) => member.user_id === item.assignee_user_id),
        "",
      )
    : (item.assignee_display_name ?? "");
  const haystack = [
    item.key,
    item.title,
    item.description_text,
    stageName,
    assigneeName,
    item.priority,
    item.estimate_points ? formatStoryPoints(item.estimate_points) : "",
    item.archived_at ? "archived" : "",
    item.blocked ? "blocked" : "",
    item.blocked_reason,
    ...item.labels,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

export function hasTimelineSchedule(item: ApiWorkItem) {
  return Boolean(
    parseItemDate(item.start_time ?? item.end_time) &&
    parseItemDate(item.end_time ?? item.start_time),
  );
}

export function itemTimelinePlacement(
  item: ApiWorkItem,
  timeline: NonNullable<ReturnType<typeof buildTimelineWindow>>,
) {
  const start = parseItemDate(item.start_time ?? item.end_time);
  const end = parseItemDate(item.end_time ?? item.start_time);
  if (!start || !end) {
    return null;
  }

  const normalizedStart = startOfDay(start);
  const normalizedEnd = startOfDay(end < start ? start : end);
  const offsetDays = Math.max(daysBetween(timeline.start, normalizedStart), 0);
  const widthDays = Math.max(
    daysBetween(normalizedStart, normalizedEnd) + 1,
    1,
  );

  return {
    offsetDays,
    widthDays,
  };
}

export function formatDeadlineCountdown(
  item: ApiWorkItem,
  stage: ApiStage | undefined,
  theme: ReturnType<typeof useTheme>,
  labels?: {
    dueToday: string;
    daysLeft: (days: number) => string;
    daysOverdue: (days: number) => string;
  },
) {
  if (stage?.category === "done") {
    return null;
  }

  const deadline = parseItemDate(item.end_time ?? item.start_time);
  if (!deadline) {
    return null;
  }

  const today = startOfDay(new Date());
  const deadlineDay = startOfDay(deadline);
  const daysRemaining = daysBetween(today, deadlineDay);

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      label:
        labels?.daysOverdue(overdueDays) ??
        (overdueDays === 1 ? "1d overdue" : `${overdueDays}d overdue`),
      color: theme.destructive,
    };
  }
  if (daysRemaining === 0) {
    return {
      label: labels?.dueToday ?? "Due today",
      color: theme.destructive,
    };
  }
  if (daysRemaining <= 3) {
    return {
      label:
        labels?.daysLeft(daysRemaining) ??
        (daysRemaining === 1 ? "1d left" : `${daysRemaining}d left`),
      color: theme.primary,
    };
  }
  return {
    label: labels?.daysLeft(daysRemaining) ?? `${daysRemaining}d left`,
    color: theme.success,
  };
}

export function formatPriorityChip(
  priority: string,
  theme: ReturnType<typeof useTheme>,
  labels?: {
    urgent: string;
    high: string;
    medium: string;
    low: string;
  },
) {
  switch (priority) {
    case "urgent":
      return { label: labels?.urgent ?? "Urgent", color: theme.destructive };
    case "high":
      return { label: labels?.high ?? "High", color: theme.warning };
    case "medium":
      return { label: labels?.medium ?? "Medium", color: theme.primary };
    case "low":
      return { label: labels?.low ?? "Low", color: theme.secondary };
    default:
      return { label: capitalizeWord(priority), color: theme.mutedForeground };
  }
}

function parseItemDate(value?: string | null) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function startOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
}

function daysBetween(start: Date, end: Date) {
  return Math.round(
    (startOfDay(end).getTime() - startOfDay(start).getTime()) /
      (24 * 60 * 60 * 1000),
  );
}

export function formatDayLabel(value: Date) {
  return value.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function formatTimelineColumnLabel(
  value: Date,
  index: number,
  total: number,
) {
  if (total <= 7 || index === 0 || index === total - 1) {
    return formatDayLabel(value);
  }

  return value.toLocaleDateString(undefined, {
    day: "numeric",
  });
}

export function getTimelineRailMetrics(spanDays: number) {
  const railWidth = Math.max(spanDays * TIMELINE_DAY_WIDTH, TIMELINE_MIN_WIDTH);
  const railInnerWidth = Math.max(railWidth - 16, 1);
  const dayWidth = Math.max(railInnerWidth / spanDays, 1);
  const contentWidth =
    TIMELINE_META_COLUMN_WIDTH + TIMELINE_ROW_GAP + railWidth;
  const headerWidth = contentWidth + 16;
  const rowCardWidth = contentWidth + 32;
  const containerWidth = Math.max(headerWidth, rowCardWidth);

  return {
    railWidth,
    railInnerWidth,
    dayWidth,
    contentWidth,
    headerWidth,
    rowCardWidth,
    containerWidth,
  };
}

export function alphaColor(hexColor: string, alpha: number) {
  const normalized = hexColor.replace("#", "");
  if (normalized.length !== 6) {
    return hexColor;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function lightenColor(hexColor: string, amount: number) {
  const normalized = hexColor.replace("#", "");
  if (normalized.length !== 6) {
    return hexColor;
  }

  const mix = (channel: string) => {
    const value = Number.parseInt(channel, 16);
    const next = Math.round(value + (255 - value) * amount);
    return clampNumber(next, 0, 255);
  };

  const red = mix(normalized.slice(0, 2));
  const green = mix(normalized.slice(2, 4));
  const blue = mix(normalized.slice(4, 6));

  return `rgb(${red}, ${green}, ${blue})`;
}
