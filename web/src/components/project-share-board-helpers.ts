import type { CSSProperties } from "react";

import type { TranslationKey } from "../lib/i18n";
import type { SharedProjectStage, SharedTaskSummary } from "../lib/share-types";

export type ViewMode = "board" | "list" | "timeline";
export type SortMode = "workflow" | "title" | "progress" | "schedule";

export const colors = {
  card: "#ffffff",
  border: "#e2e8f0",
  foreground: "#0f172a",
  mutedForeground: "#64748b",
  label: "#94a3b8",
  mutedSurface: "rgba(241, 245, 249, 0.72)",
  railStripe: "rgba(148, 163, 184, 0.04)",
  primary: "#2563eb",
  secondary: "#475569",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
} as const;

export const TIMELINE_META_COLUMN_WIDTH = 184;
export const TIMELINE_ROW_GAP = 14;
export const TIMELINE_DAY_WIDTH = 44;
export const TIMELINE_MIN_WIDTH = 280;

export function buildControlsSummary({
  stageName,
  searchActive,
  totalCount,
  t,
  viewMode,
  visibleCount,
}: {
  stageName?: string;
  searchActive: boolean;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  totalCount: number;
  viewMode: ViewMode;
  visibleCount: number;
}) {
  const segments = [
    viewMode === "timeline"
      ? t("share.timeline")
      : viewMode === "list"
        ? t("share.listView")
        : t("share.boardView"),
    stageName ?? t("share.allStages"),
  ];
  if (searchActive) {
    segments.push(t("share.searchOn"));
  }
  segments.push(t("share.visibleCount", { total: totalCount, visible: visibleCount }));
  return segments.join(" · ");
}

export function sortShareItems(
  items: SharedTaskSummary[],
  stages: SharedProjectStage[],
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
        return left.item_key.localeCompare(right.item_key);
      case "schedule": {
        const leftStart =
          parseItemDate(left.start_time)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const rightStart =
          parseItemDate(right.start_time)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        if (leftStart !== rightStart) {
          return leftStart - rightStart;
        }
        return left.item_key.localeCompare(right.item_key);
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
        return left.item_key.localeCompare(right.item_key);
      }
    }
  });

  return sortedItems;
}

export function buildTimelineWindow(items: SharedTaskSummary[]) {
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
    .filter((entry): entry is { end: Date; start: Date } => Boolean(entry));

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
    days: Array.from({ length: spanDays }, (_, index) => {
      const date = addDays(start, index);
      return {
        date,
        key: `${date.toISOString()}-${index}`,
      };
    }),
    end,
    spanDays,
    start,
  };
}

export function sortItemsForTimeline(items: SharedTaskSummary[]) {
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
    return left.item_key.localeCompare(right.item_key);
  });
}

export function hasTimelineSchedule(item: SharedTaskSummary) {
  return Boolean(
    parseItemDate(item.start_time ?? item.end_time) &&
      parseItemDate(item.end_time ?? item.start_time),
  );
}

export function itemTimelinePlacement(
  item: SharedTaskSummary,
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
  const widthDays = Math.max(daysBetween(normalizedStart, normalizedEnd) + 1, 1);

  return {
    offsetDays,
    widthDays,
  };
}

export function getTimelineRailMetrics(spanDays: number) {
  const railWidth = Math.max(spanDays * TIMELINE_DAY_WIDTH, TIMELINE_MIN_WIDTH);
  const railInnerWidth = Math.max(railWidth - 16, 1);
  const dayWidth = Math.max(railInnerWidth / spanDays, 1);

  return {
    dayWidth,
    railInnerWidth,
    railWidth,
  };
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
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function daysBetween(start: Date, end: Date) {
  return Math.round(
    (startOfDay(end).getTime() - startOfDay(start).getTime()) /
      (24 * 60 * 60 * 1000),
  );
}

export function formatDayLabel(value: Date) {
  return value.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

export function formatTimelineColumnLabel(value: Date, index: number, total: number) {
  if (total <= 7 || index === 0 || index === total - 1) {
    return formatDayLabel(value);
  }

  return value.toLocaleDateString(undefined, {
    day: "numeric",
  });
}

export function priorityRailColor(priority: string) {
  switch (priority) {
    case "urgent":
      return colors.danger;
    case "high":
      return colors.warning;
    case "medium":
      return colors.primary;
    case "low":
      return colors.secondary;
    default:
      return colors.secondary;
  }
}

export function lightenColor(hexColor: string, amount: number) {
  const normalized = hexColor.replace("#", "");
  if (normalized.length !== 6) {
    return hexColor;
  }

  const mix = (channel: string) => {
    const value = Number.parseInt(channel, 16);
    return clampNumber(Math.round(value + (255 - value) * amount), 0, 255);
  };

  const red = mix(normalized.slice(0, 2));
  const green = mix(normalized.slice(2, 4));
  const blue = mix(normalized.slice(4, 6));

  return `rgb(${red}, ${green}, ${blue})`;
}

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function timelineStagePillStyle(stage?: SharedProjectStage): CSSProperties {
  const background = stage
    ? stage.category === "done"
      ? colors.success
      : stage.category === "in_progress"
        ? colors.secondary
        : "rgba(100, 116, 139, 0.72)"
    : colors.secondary;

  return {
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 12,
    height: 28,
    padding: "0 12px",
    borderRadius: 999,
    background,
    color: "#ffffff",
    fontSize: 12,
    lineHeight: 1,
    fontWeight: 800,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
  };
}
