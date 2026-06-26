import { useMemo, useState } from "react";
import type { CSSProperties } from "react";

import type {
  ProjectShareView,
  SharedProjectStage,
  SharedTaskSummary,
} from "../lib/share-types";
import {
  languagePreferences,
  useWebI18n,
  type LanguagePreference,
} from "../lib/i18n";
import {
  BoardControlsCard,
  BoardStageCard,
  formatHashtagLabel,
  SurfaceCard,
  shareScreenPaddingX,
} from "./share-view";
import {
  TIMELINE_META_COLUMN_WIDTH,
  TIMELINE_MIN_WIDTH,
  TIMELINE_ROW_GAP,
  buildControlsSummary,
  buildTimelineWindow,
  clampNumber,
  colors,
  formatDayLabel,
  formatTimelineColumnLabel,
  getTimelineRailMetrics,
  hasTimelineSchedule,
  itemTimelinePlacement,
  lightenColor,
  priorityRailColor,
  sortItemsForTimeline,
  sortShareItems,
  timelineStagePillStyle,
  type SortMode,
  type ViewMode,
} from "./project-share-board-helpers";

type ShareTranslator = ReturnType<typeof useWebI18n>["t"];

export function ProjectShareBoard({
  share,
  token,
}: {
  share: ProjectShareView;
  token: string;
}) {
  const { t } = useWebI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [sortMode, setSortMode] = useState<SortMode>("workflow");
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [isControlsOpen, setIsControlsOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return share.items.filter((item) => {
      const matchesStage =
        stageFilter === "all" ? true : item.stage_id === stageFilter;
      const matchesSearch =
        normalizedQuery.length === 0
          ? true
          : buildShareItemSearchValues(item, t).some((value) =>
              value.toLowerCase().includes(normalizedQuery),
            );
      return matchesStage && matchesSearch;
    });
  }, [searchQuery, share.items, stageFilter, t]);

  const selectedStage = useMemo(
    () =>
      stageFilter === "all"
        ? null
        : share.stages.find((stage) => stage.id === stageFilter) ?? null,
    [share.stages, stageFilter],
  );

  const sortedItems = useMemo(
    () => sortShareItems(filteredItems, share.stages, sortMode),
    [filteredItems, share.stages, sortMode],
  );
  const itemCountsByStage = useMemo(
    () => countShareItemsByStage(share.items),
    [share.items],
  );

  const visibleStages = useMemo(
    () =>
      share.stages.filter((stage) =>
        stageFilter === "all" ? true : stage.id === stageFilter,
      ),
    [share.stages, stageFilter],
  );

  const timelineItems = useMemo(
    () => sortedItems.filter(hasTimelineSchedule),
    [sortedItems],
  );
  const timelineUnscheduledItems = useMemo(
    () => sortedItems.filter((item) => !hasTimelineSchedule(item)),
    [sortedItems],
  );
  const timeline = useMemo(
    () => buildTimelineWindow(timelineItems),
    [timelineItems],
  );
  const timelineMetrics = useMemo(
    () => (timeline ? getTimelineRailMetrics(timeline.spanDays) : null),
    [timeline],
  );

  const controlsSummary = buildControlsSummary({
    stageName: selectedStage?.name,
    searchActive: searchQuery.trim() !== "",
    t,
    totalCount: share.item_count,
    viewMode,
    visibleCount: filteredItems.length,
  });
  const stageColumnMinWidth = 260;
  const stageColumnGap = 16;
  const boardTrackMinWidth =
    visibleStages.length > 0
      ? visibleStages.length * stageColumnMinWidth +
        Math.max(visibleStages.length - 1, 0) * stageColumnGap
      : 0;

  return (
    <>
      <BoardControlsCard
        onOpenControls={() => setIsControlsOpen(true)}
        onSearchQueryChange={setSearchQuery}
        searchQuery={searchQuery}
        summary={controlsSummary}
      />

      {viewMode === "timeline" ? (
        <SurfaceCard>
          <p style={sectionEyebrowStyle}>{t("share.timelineWindow")}</p>
          <h2 style={timelineTitleStyle}>
            {timeline
              ? t("share.to", {
                  start: formatDayLabel(timeline.start),
                  end: formatDayLabel(timeline.end),
                })
              : t("share.noScheduledWork")}
          </h2>
        </SurfaceCard>
      ) : null}

      {viewMode === "board" ? (
        <section
          aria-label={t("share.readOnlyBoard")}
          style={{
            marginInline: `calc(-1 * ${shareScreenPaddingX})`,
            overflowX: "auto",
            paddingBottom: 10,
            scrollbarWidth: "none",
          }}
        >
          <div
            style={{
              display: "grid",
              gap: stageColumnGap,
              gridTemplateColumns:
                visibleStages.length > 0
                  ? `repeat(${visibleStages.length}, minmax(${stageColumnMinWidth}px, 1fr))`
                  : undefined,
              minWidth:
                visibleStages.length > 0
                  ? `max(100%, ${boardTrackMinWidth}px)`
                  : "100%",
              padding: `0 ${shareScreenPaddingX}`,
            }}
          >
            {visibleStages.map((stage) => {
              const stageItems = sortedItems.filter(
                (item) => item.stage_id === stage.id,
              );

              return (
                <BoardStageCard
                  itemCount={itemCountsByStage[stage.id] ?? 0}
                  items={stageItems}
                  key={stage.id}
                  projectShareToken={token}
                  stage={stage}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {viewMode === "list" ? (
        <ListSection
          items={sortedItems}
          projectShareToken={token}
          stageItemCounts={itemCountsByStage}
          stages={share.stages}
        />
      ) : null}

      {viewMode === "timeline" ? (
        <TimelineSection
          projectShareToken={token}
          stages={share.stages}
          timeline={timeline}
          timelineItems={timelineItems}
          timelineMetrics={timelineMetrics}
          unscheduledItems={timelineUnscheduledItems}
        />
      ) : null}

      {isControlsOpen ? (
        <ControlsModal
          controlsSummary={controlsSummary}
          onClose={() => setIsControlsOpen(false)}
          setSortMode={setSortMode}
          setStageFilter={setStageFilter}
          setViewMode={setViewMode}
          share={share}
          sortMode={sortMode}
          stageFilter={stageFilter}
          viewMode={viewMode}
        />
      ) : null}
    </>
  );
}

export function buildShareItemSearchValues(
  item: SharedTaskSummary,
  t: ShareTranslator,
) {
  return [
    item.item_key,
    item.title,
    item.assignee_name ?? "",
    item.stage_name,
    item.priority,
    item.estimate_points
      ? t("share.storyPointsValue", { count: item.estimate_points })
      : "",
    item.blocked ? t("share.blocked") : "",
    item.blocked_reason,
    ...item.labels,
  ];
}

export function countShareItemsByStage(items: SharedTaskSummary[]) {
  return items.reduce<Record<string, number>>((counts, item) => {
    counts[item.stage_id] = (counts[item.stage_id] ?? 0) + 1;
    return counts;
  }, {});
}

function ListSection({
  items,
  projectShareToken,
  stageItemCounts,
  stages,
}: {
  items: SharedTaskSummary[];
  projectShareToken: string;
  stageItemCounts: Record<string, number>;
  stages: SharedProjectStage[];
}) {
  const { t } = useWebI18n();

  if (items.length === 0) {
    return (
      <SurfaceCard>
        <p
          style={{
            margin: 0,
            color: colors.mutedForeground,
            fontSize: 16,
            lineHeight: 1.55,
            fontStyle: "italic",
          }}
        >
          {t("share.noTasksVisible")}
        </p>
      </SurfaceCard>
    );
  }

  return (
    <section
      aria-label={t("share.readOnlyList")}
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      {items.map((item) => (
        <ListTaskRow
          item={item}
          key={item.item_id}
          projectShareToken={projectShareToken}
          stage={stages.find((candidate) => candidate.id === item.stage_id)}
          stageItemCount={stageItemCounts[item.stage_id] ?? 0}
        />
      ))}
    </section>
  );
}

function ListTaskRow({
  item,
  projectShareToken,
  stage,
  stageItemCount,
}: {
  item: SharedTaskSummary;
  projectShareToken: string;
  stage?: SharedProjectStage;
  stageItemCount: number;
}) {
  const { t } = useWebI18n();
  const priorityColor = priorityRailColor(item.priority);
  const detailHref = `/shares/project/${encodeURIComponent(projectShareToken)}/items/${encodeURIComponent(item.item_id)}`;
  const isOverWIPLimit = Boolean(
    stage?.wip_limit && stageItemCount > stage.wip_limit,
  );

  return (
    <a
      href={detailHref}
      style={{ color: "inherit", display: "block", textDecoration: "none" }}
    >
      <SurfaceCard padding={14}>
        <article
          style={{
            display: "grid",
            alignItems: "center",
            gap: 14,
            gridTemplateColumns: "minmax(0, 1fr) auto",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <span style={listKeyStyle}>{item.item_key}</span>
              <span style={listStagePillStyle(stage)}>
                {stage?.name ?? item.stage_name ?? t("share.unknown")}
              </span>
            </div>
            <h3 style={listTitleStyle}>{item.title}</h3>
            <ListLabelPills labels={item.labels} />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                marginTop: item.labels.length > 0 ? 10 : 12,
              }}
            >
              <span
                style={{
                  ...listMetaPillStyle,
                  background: lightenColor(priorityColor, 0.86),
                  color: priorityColor,
                }}
              >
                {formatPriorityLabel(item.priority)}
              </span>
              <span
                style={{
                  ...listMetaPillStyle,
                  background: lightenColor(colors.primary, 0.88),
                  color: colors.primary,
                }}
              >
                {item.progress}%
              </span>
              {item.estimate_points ? (
                <span style={listMetaPillStyle}>
                  {formatEstimatePointsShort(item.estimate_points, t)}
                </span>
              ) : null}
              <span style={listMetaPillStyle}>
                {formatListSchedule(item, t)}
              </span>
              {item.assignee_name ? (
                <span style={listMetaPillStyle}>{item.assignee_name}</span>
              ) : null}
              {stage?.wip_limit ? (
                <span
                  style={{
                    ...listMetaPillStyle,
                    background: isOverWIPLimit
                      ? lightenColor(colors.danger, 0.86)
                      : colors.mutedSurface,
                    color: isOverWIPLimit
                      ? colors.danger
                      : colors.mutedForeground,
                  }}
                >
                  {t("share.wipCount", {
                    count: stageItemCount,
                    limit: stage.wip_limit,
                  })}
                </span>
              ) : null}
              {item.blocked ? (
                <span
                  style={{
                    ...listMetaPillStyle,
                    background: lightenColor(colors.danger, 0.86),
                    color: colors.danger,
                  }}
                >
                  {formatBlockedLabel(item, t)}
                </span>
              ) : null}
            </div>
          </div>
          <span
            aria-hidden="true"
            style={{
              color: colors.label,
              fontSize: 24,
              lineHeight: 1,
              fontWeight: 800,
            }}
          >
            &rsaquo;
          </span>
        </article>
      </SurfaceCard>
    </a>
  );
}

function ListLabelPills({ labels }: { labels: string[] }) {
  if (labels.length === 0) {
    return null;
  }

  const visibleLabels = labels.slice(0, 3);
  const overflowCount = labels.length - visibleLabels.length;
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        marginTop: 10,
      }}
    >
      {visibleLabels.map((label) => (
        <span
          key={label}
          style={{
            color: colors.primary,
            fontSize: 13,
            lineHeight: 1.2,
            fontWeight: 800,
          }}
        >
          {formatHashtagLabel(label)}
        </span>
      ))}
      {overflowCount > 0 ? (
        <span style={listMetaPillStyle}>+{overflowCount}</span>
      ) : null}
    </div>
  );
}

function TimelineSection({
  projectShareToken,
  stages,
  timeline,
  timelineItems,
  timelineMetrics,
  unscheduledItems,
}: {
  projectShareToken: string;
  stages: SharedProjectStage[];
  timeline: ReturnType<typeof buildTimelineWindow>;
  timelineItems: SharedTaskSummary[];
  timelineMetrics: ReturnType<typeof getTimelineRailMetrics> | null;
  unscheduledItems: SharedTaskSummary[];
}) {
  if (!timeline || !timelineMetrics) {
    if (unscheduledItems.length > 0) {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {unscheduledItems.map((item) => (
            <TimelineUnscheduledCard
              item={item}
              key={item.item_id}
              projectShareToken={projectShareToken}
              stage={stages.find((candidate) => candidate.id === item.stage_id)}
            />
          ))}
        </div>
      );
    }

    return (
      <SurfaceCard>
        <p
          style={{
            margin: 0,
            color: colors.mutedForeground,
            fontSize: 16,
            lineHeight: 1.55,
            fontStyle: "italic",
          }}
        >
          Add start and end dates or broaden the filters to populate the
          timeline view.
        </p>
      </SurfaceCard>
    );
  }

  const headerWidth =
    TIMELINE_META_COLUMN_WIDTH + TIMELINE_ROW_GAP + timelineMetrics.railWidth;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section
        aria-label="Read-only project timeline"
        style={{
          marginInline: `calc(-1 * ${shareScreenPaddingX})`,
          overflowX: "auto",
          paddingBottom: 10,
          scrollbarWidth: "none",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            minWidth: `max(100%, ${headerWidth}px)`,
            padding: `0 ${shareScreenPaddingX}`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: TIMELINE_ROW_GAP,
              minWidth: headerWidth,
              paddingBottom: 2,
            }}
          >
            <div style={{ width: TIMELINE_META_COLUMN_WIDTH }} />
            <div
              style={{
                width: timelineMetrics.railWidth,
                display: "flex",
                alignItems: "flex-end",
                paddingInline: 8,
              }}
            >
              {timeline.days.map((day, index) => (
                <div
                  key={day.key}
                  style={{
                    width: timelineMetrics.dayWidth,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span style={timelineDateLabelStyle}>
                    {formatTimelineColumnLabel(
                      day.date,
                      index,
                      timeline.days.length,
                    )}
                  </span>
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 999,
                      background:
                        index === 0 || index === timeline.days.length - 1
                          ? colors.primary
                          : "#dbe3ef",
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          {sortItemsForTimeline(timelineItems).map((item) => (
            <TimelineScheduledCard
              item={item}
              key={item.item_id}
              projectShareToken={projectShareToken}
              stage={stages.find((candidate) => candidate.id === item.stage_id)}
              timeline={timeline}
              timelineMetrics={timelineMetrics}
            />
          ))}

          {unscheduledItems.map((item) => (
            <TimelineUnscheduledCard
              item={item}
              key={item.item_id}
              projectShareToken={projectShareToken}
              stage={stages.find((candidate) => candidate.id === item.stage_id)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function TimelineScheduledCard({
  item,
  projectShareToken,
  stage,
  timeline,
  timelineMetrics,
}: {
  item: SharedTaskSummary;
  projectShareToken: string;
  stage?: SharedProjectStage;
  timeline: NonNullable<ReturnType<typeof buildTimelineWindow>>;
  timelineMetrics: NonNullable<ReturnType<typeof getTimelineRailMetrics>>;
}) {
  const { t } = useWebI18n();
  const placement = itemTimelinePlacement(item, timeline);
  const priorityColor = priorityRailColor(item.priority);
  const detailHref = `/shares/project/${encodeURIComponent(projectShareToken)}/items/${encodeURIComponent(item.item_id)}`;

  const rail = (
    <div
      style={{
        width: timelineMetrics.railWidth,
        border: `1px solid ${colors.border}`,
        borderRadius: 18,
        background: colors.card,
        overflow: "hidden",
      }}
    >
      <div style={{ position: "relative", height: 56 }}>
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
          }}
        >
          {timeline.days.map((day, index) => (
            <div
              key={day.key}
              style={{
                width: timelineMetrics.dayWidth,
                borderRight:
                  index === timeline.days.length - 1
                    ? "0"
                    : `1px solid ${colors.border}`,
                background: index % 2 === 0 ? colors.railStripe : "transparent",
              }}
            />
          ))}
        </div>

        {placement ? (
          <TimelineBar
            item={item}
            placement={placement}
            priorityColor={priorityColor}
            timelineMetrics={timelineMetrics}
          />
        ) : null}
      </div>
    </div>
  );

  return (
    <a
      href={detailHref}
      style={{ color: "inherit", display: "block", textDecoration: "none" }}
    >
      <SurfaceCard padding={16}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: TIMELINE_ROW_GAP,
            minWidth:
              TIMELINE_META_COLUMN_WIDTH +
              TIMELINE_ROW_GAP +
              timelineMetrics.railWidth,
          }}
        >
          <div
            style={{
              width: TIMELINE_META_COLUMN_WIDTH,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
            }}
          >
            <p style={timelineMetaKeyStyle}>{item.item_key}</p>
            <h3 style={timelineMetaTitleStyle}>{item.title}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              <span style={timelineStagePillStyle(stage)}>{stage?.name ?? t("share.unknown")}</span>
              {item.estimate_points ? (
                <span style={timelineStagePillStyle(stage)}>
                  {formatEstimatePointsShort(item.estimate_points, t)}
                </span>
              ) : null}
              {item.blocked ? <span style={timelineBlockedPillStyle}>{t("share.blocked")}</span> : null}
            </div>
          </div>
          {rail}
        </div>
      </SurfaceCard>
    </a>
  );
}

function TimelineUnscheduledCard({
  item,
  projectShareToken,
  stage,
}: {
  item: SharedTaskSummary;
  projectShareToken: string;
  stage?: SharedProjectStage;
}) {
  const { t } = useWebI18n();
  return (
    <a
      href={`/shares/project/${encodeURIComponent(projectShareToken)}/items/${encodeURIComponent(item.item_id)}`}
      style={{ color: "inherit", display: "block", textDecoration: "none" }}
    >
      <SurfaceCard padding={16}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: TIMELINE_ROW_GAP,
          }}
        >
          <div
            style={{
              width: TIMELINE_META_COLUMN_WIDTH,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
            }}
          >
            <p style={timelineMetaKeyStyle}>{item.item_key}</p>
            <h3 style={timelineMetaTitleStyle}>{item.title}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              <span style={timelineStagePillStyle(stage)}>{stage?.name ?? t("share.unknown")}</span>
              {item.estimate_points ? (
                <span style={timelineStagePillStyle(stage)}>
                  {formatEstimatePointsShort(item.estimate_points, t)}
                </span>
              ) : null}
              {item.blocked ? <span style={timelineBlockedPillStyle}>{t("share.blocked")}</span> : null}
            </div>
          </div>
          <div
            style={{
              width: TIMELINE_MIN_WIDTH,
              height: 56,
              display: "flex",
              alignItems: "center",
              padding: "0 16px",
              borderRadius: 18,
              border: `1px dashed ${colors.border}`,
              background: colors.card,
            }}
          >
            <span
              style={{
                color: colors.mutedForeground,
                fontSize: 15,
                lineHeight: 1.45,
                fontStyle: "italic",
              }}
            >
              {t("share.noSchedule")}
            </span>
          </div>
        </div>
      </SurfaceCard>
    </a>
  );
}

function TimelineBar({
  item,
  placement,
  priorityColor,
  timelineMetrics,
}: {
  item: SharedTaskSummary;
  placement: ReturnType<typeof itemTimelinePlacement>;
  priorityColor: string;
  timelineMetrics: NonNullable<ReturnType<typeof getTimelineRailMetrics>>;
}) {
  if (!placement) {
    return null;
  }

  const offsetWidth = placement.offsetDays * timelineMetrics.dayWidth;
  const remainingWidth = Math.max(timelineMetrics.railInnerWidth - offsetWidth, 0);
  const minimumBarWidth = Math.min(timelineMetrics.dayWidth * 0.72, remainingWidth);
  const desiredBarWidth = Math.max(
    placement.widthDays * timelineMetrics.dayWidth - 4,
    minimumBarWidth,
  );
  const barWidth = Math.min(desiredBarWidth, remainingWidth);
  const progressWidth = (barWidth * clampNumber(item.progress, 0, 100)) / 100;

  return (
    <div
      style={{
        position: "absolute",
        left: 8 + offsetWidth,
        top: 12,
        width: barWidth,
        height: 32,
        overflow: "hidden",
        borderRadius: 999,
        background: lightenColor(priorityColor, 0.18),
      }}
    >
      <div
        style={{
          width: progressWidth,
          height: "100%",
          borderRadius: 999,
          background: priorityColor,
        }}
      />
      <span
        style={{
          position: "absolute",
          left: 14,
          top: "50%",
          transform: "translateY(-50%)",
          color: "#ffffff",
          fontSize: 13,
          lineHeight: 1,
          fontWeight: 800,
          letterSpacing: "-0.01em",
          whiteSpace: "nowrap",
        }}
      >
        {item.progress}%
      </span>
    </div>
  );
}

function ControlsModal({
  controlsSummary,
  onClose,
  setSortMode,
  setStageFilter,
  setViewMode,
  share,
  sortMode,
  stageFilter,
  viewMode,
}: {
  controlsSummary: string;
  onClose: () => void;
  setSortMode: (value: SortMode) => void;
  setStageFilter: (value: string) => void;
  setViewMode: (value: ViewMode) => void;
  share: ProjectShareView;
  sortMode: SortMode;
  stageFilter: string;
  viewMode: ViewMode;
}) {
  const { language, preference, setPreference, t } = useWebI18n();
  return (
    <div
      aria-label={t("share.viewControlsModal")}
      className="share-controls-modal"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 40,
        display: "flex",
        justifyContent: "center",
        background: "rgba(15, 23, 42, 0.28)",
        padding: 12,
      }}
    >
      <section
        className="share-controls-sheet"
        onClick={(event) => event.stopPropagation()}
        style={{
          overflowY: "auto",
          background: colors.card,
          border: `1px solid ${colors.border}`,
          boxShadow: "0 16px 40px rgba(15, 23, 42, 0.18)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <p style={sectionEyebrowStyle}>{t("share.viewControls")}</p>
            <h2
              style={{
                margin: "6px 0 0",
                color: colors.foreground,
                fontSize: 20,
                lineHeight: 1.15,
                letterSpacing: "-0.04em",
                fontWeight: 800,
              }}
            >
              {controlsSummary}
            </h2>
          </div>
          <button
            onClick={onClose}
            type="button"
            style={modalDoneButtonStyle}
          >
            {t("common.done")}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginTop: 14,
          }}
        >
          <ControlsSection title={t("share.filterByStage")}>
            {[
              { id: "all", name: t("share.allStages") },
              ...share.stages.map((stage) => ({ id: stage.id, name: stage.name })),
            ].map((option) => (
              <ControlChip
                active={stageFilter === option.id}
                key={option.id}
                label={option.name}
                onClick={() => setStageFilter(option.id)}
              />
            ))}
          </ControlsSection>

          {viewMode === "timeline" ? (
            <div style={sectionCardStyle}>
              <p style={sectionEyebrowStyle}>{t("share.timelineOrder")}</p>
              <p style={sectionCopyStyle}>
                {t("share.timelineOrderCopy")}
              </p>
            </div>
          ) : (
            <ControlsSection title={t("share.orderCards")}>
              <ControlChip
                active={sortMode === "workflow"}
                label={t("share.default")}
                onClick={() => setSortMode("workflow")}
              />
              <ControlChip
                active={sortMode === "title"}
                label="A-Z"
                onClick={() => setSortMode("title")}
              />
              <ControlChip
                active={sortMode === "progress"}
                label={t("share.completion")}
                onClick={() => setSortMode("progress")}
              />
              <ControlChip
                active={sortMode === "schedule"}
                label={t("share.startDate")}
                onClick={() => setSortMode("schedule")}
              />
            </ControlsSection>
          )}

          <ControlsSection title={t("share.view")}>
            <ControlChip
              active={viewMode === "board"}
              label={t("share.board")}
              onClick={() => setViewMode("board")}
            />
            <ControlChip
              active={viewMode === "list"}
              label={t("share.list")}
              onClick={() => setViewMode("list")}
            />
            <ControlChip
              active={viewMode === "timeline"}
              label={t("share.timeline")}
              onClick={() => setViewMode("timeline")}
            />
          </ControlsSection>
          <ControlsSection title={t("language.label")}>
            {languagePreferences.map((option) => (
              <ControlChip
                active={preference === option}
                key={option}
                label={languagePreferenceLabel(option, t)}
                onClick={() => setPreference(option)}
              />
            ))}
            <p style={{ ...sectionCopyStyle, flexBasis: "100%", marginTop: 0 }}>
              {t("language.current", {
                language:
                  language === "zh" ? t("language.zh") : t("language.english"),
              })}
            </p>
          </ControlsSection>
        </div>
      </section>
    </div>
  );
}

function languagePreferenceLabel(
  option: LanguagePreference,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  switch (option) {
    case "zh":
      return t("language.zh");
    case "en":
      return t("language.english");
    default:
      return t("language.system");
  }
}

function formatPriorityLabel(priority: string) {
  switch (priority) {
    case "urgent":
      return "Urgent";
    case "high":
      return "High";
    case "medium":
      return "Medium";
    case "low":
      return "Low";
    default:
      return priority
        .split(/[\s_-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
  }
}

function formatListSchedule(
  item: SharedTaskSummary,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  const start = formatListDate(item.start_time);
  const end = formatListDate(item.end_time);

  if (start && end) {
    return t("share.to", { start, end });
  }
  if (start) {
    return t("share.starts", { date: start });
  }
  if (end) {
    return t("share.ends", { date: end });
  }
  return t("share.noSchedule");
}

function formatBlockedLabel(
  item: SharedTaskSummary,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  return item.blocked ? t("share.blocked") : t("share.notBlocked");
}

function formatEstimatePointsShort(
  points: number,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  return t("share.storyPointsShort", { count: points });
}

function formatListDate(value?: string | null) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return formatDayLabel(parsed);
}

function ControlsSection({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <div style={sectionCardStyle}>
      <p style={sectionEyebrowStyle}>{title}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {children}
      </div>
    </div>
  );
}

function ControlChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      style={{
        height: 34,
        padding: "0 13px",
        borderRadius: 999,
        border: active ? "1px solid transparent" : `1px solid ${colors.border}`,
        background: active ? colors.primary : colors.card,
        color: active ? "#ffffff" : colors.foreground,
        fontSize: 14,
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}

const sectionCardStyle: CSSProperties = {
  borderRadius: 18,
  background: colors.mutedSurface,
  padding: 12,
};

const sectionEyebrowStyle: CSSProperties = {
  margin: 0,
  color: colors.mutedForeground,
  fontSize: 13,
  lineHeight: 1.3,
  fontWeight: 800,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
};

const sectionCopyStyle: CSSProperties = {
  margin: "8px 0 0",
  color: colors.mutedForeground,
  fontSize: 14,
  lineHeight: 1.45,
};

const modalDoneButtonStyle: CSSProperties = {
  height: 38,
  minWidth: 76,
  padding: "0 14px",
  borderRadius: 12,
  border: `1px solid ${colors.border}`,
  background: colors.card,
  color: colors.foreground,
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
};

const listKeyStyle: CSSProperties = {
  color: colors.label,
  fontSize: 13,
  lineHeight: 1.2,
  fontWeight: 800,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
};

const listTitleStyle: CSSProperties = {
  margin: "8px 0 0",
  color: colors.foreground,
  fontSize: 20,
  lineHeight: 1.12,
  letterSpacing: 0,
  fontWeight: 800,
};

const listMetaPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 26,
  padding: "0 10px",
  borderRadius: 999,
  background: colors.mutedSurface,
  color: colors.mutedForeground,
  fontSize: 13,
  lineHeight: 1,
  fontWeight: 800,
};

const timelineBlockedPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 24,
  padding: "0 10px",
  borderRadius: 999,
  background: lightenColor(colors.danger, 0.86),
  color: colors.danger,
  fontSize: 11,
  lineHeight: 1,
  fontWeight: 800,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
};

function listStagePillStyle(stage?: SharedProjectStage): CSSProperties {
  return {
    ...timelineStagePillStyle(stage),
    marginTop: 0,
    height: 24,
    padding: "0 10px",
    fontSize: 11,
    letterSpacing: "0.1em",
  };
}

const timelineTitleStyle: CSSProperties = {
  margin: "10px 0 0",
  color: colors.foreground,
  fontSize: 30,
  lineHeight: 1.1,
  letterSpacing: "-0.04em",
  fontWeight: 800,
};

const timelineDateLabelStyle: CSSProperties = {
  color: colors.label,
  fontSize: 12,
  lineHeight: 1.2,
  fontWeight: 800,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  textAlign: "center",
};

const timelineMetaKeyStyle: CSSProperties = {
  margin: 0,
  color: colors.label,
  fontSize: 14,
  lineHeight: 1.2,
  fontWeight: 800,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
};

const timelineMetaTitleStyle: CSSProperties = {
  margin: "8px 0 0",
  color: colors.foreground,
  fontSize: 24,
  lineHeight: 1.05,
  letterSpacing: "-0.04em",
  fontWeight: 800,
};
