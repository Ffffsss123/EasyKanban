import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Platform, Share } from "react-native";

import { type KompleteFlowApiClient } from "@/api/client";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import {
  boardStageCardStyle,
  buildTimelineWindow,
  getBoardAutoScrollDelta,
  itemTimelinePlacement,
  pickBeforeItemIdForVerticalDrop,
  pickStageIdForHorizontalDrop,
  ProjectScreen,
} from "@/features/project/project-screen";
import { Colors } from "@/constants/theme";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");

  return {
    Stack: {
      Screen: ({
        options,
      }: {
        options?: {
          headerLeft?: () => React.ReactNode;
          headerRight?: () => React.ReactNode;
        };
      }) => (
        <>
          {options?.headerLeft?.()}
          {options?.headerRight?.()}
        </>
      ),
    },
  };
});

describe("ProjectScreen", () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction" } as never);
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOS,
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("opens view controls in a modal", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    expect(screen.getByLabelText("Share project")).toBeOnTheScreen();
    expect(screen.getByLabelText("Open view controls")).toBeOnTheScreen();
    expect(screen.getByLabelText("Search tasks")).toBeOnTheScreen();
    expect(screen.queryByText("View controls")).toBeNull();

    fireEvent.press(screen.getByLabelText("Open view controls"));

    expect(
      screen.getByTestId("project-display-controls-modal"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Search tasks")).toBeNull();
    expect(screen.getByText("Task status")).toBeOnTheScreen();
    expect(screen.getByText("Active tasks")).toBeOnTheScreen();
    expect(screen.getByText("Archived tasks")).toBeOnTheScreen();
    expect(screen.getByText("Filter by stage")).toBeOnTheScreen();
    expect(screen.getByText("Filter by assignee")).toBeOnTheScreen();
    expect(screen.getByText("All tasks")).toBeOnTheScreen();
    expect(screen.getByText("Assigned to me")).toBeOnTheScreen();
    expect(screen.getByText("Order tasks in each stage")).toBeOnTheScreen();
    expect(screen.getByText("Default")).toBeOnTheScreen();
    expect(screen.getByText("A-Z")).toBeOnTheScreen();
    expect(screen.getByText("Completion")).toBeOnTheScreen();
    expect(screen.getByText("Start date")).toBeOnTheScreen();
  });

  it("keeps project buttons tappable while allowing keyboard dismissal", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    const scrollView = screen.getByTestId("project-scroll-view");
    const shareButton = screen.getByLabelText("Share project");
    const viewControlsButton = screen.getByLabelText("Open view controls");

    expect(scrollView.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scrollView.props.keyboardDismissMode).toBe("on-drag");
    expect(scrollView.props.keyboardShouldPersistTaps).toBe("handled");
    expect(
      scrollView.findAllByProps({ accessibilityLabel: "Share project" }),
    ).toHaveLength(0);
    expect(shareButton.props.hitSlop).toBe(8);
    expect(viewControlsButton.props.hitSlop).toBe(12);
    expect(viewControlsButton.props.pointerEvents).toBe("box-only");

    fireEvent.press(shareButton);

    expect(screen.getByText("Show task descriptions")).toBeOnTheScreen();
  });

  it("creates a quick task while the title input is active", async () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    const titleInput = screen.getByLabelText("Quick item title");
    fireEvent(titleInput, "focus");
    fireEvent.changeText(titleInput, "First tap quick add");

    const createButton = screen.getByLabelText("Create task");
    expect(createButton.props.pointerEvents).toBeUndefined();

    fireEvent.press(createButton);

    await waitFor(() => {
      expect(screen.getByText("First tap quick add")).toBeOnTheScreen();
    });
  });

  it("shows the mobile timeline view", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByText("Timeline"));
    fireEvent.press(screen.getByLabelText("Close view controls"));

    expect(screen.getByText("Timeline window")).toBeOnTheScreen();
    expect(
      screen.getByText("Timeline view · All stages · 3 of 3 visible"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("timeline-date-header")).toBeOnTheScreen();
    expect(screen.getByText("Apr 8")).toBeOnTheScreen();
    expect(screen.getByText("Apr 12")).toBeOnTheScreen();
    expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.queryByText("50% complete")).toBeNull();
    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.getByText("Shared overview hardening")).toBeOnTheScreen();
    expect(screen.getAllByText("No schedule").length).toBeGreaterThan(0);
  });

  it("shows the compact mobile list view", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByText("List"));
    fireEvent.press(screen.getByLabelText("Close view controls"));

    expect(
      screen.getByText("List view · All stages · 3 of 3 visible"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("list-row-itm_000001")).toBeOnTheScreen();
    expect(screen.getByTestId("list-row-itm_000002")).toBeOnTheScreen();
    expect(screen.getByTestId("list-row-itm_000003")).toBeOnTheScreen();
    expect(screen.getAllByText("In Progress").length).toBeGreaterThan(0);
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
  });

  it("warns when a board stage exceeds its WIP limit", () => {
    const seed = createDemoSeed();
    const launchProject = seed.projectSnapshots.prj_000001;
    if (!launchProject) {
      throw new Error("missing launch project");
    }
    launchProject.stages = launchProject.stages.map((stage) =>
      stage.id === "stg_progress" ? { ...stage, wip_limit: 1 } : stage,
    );
    launchProject.items = launchProject.items.map((item) =>
      item.id === "itm_000002" ? { ...item, stage_id: "stg_progress" } : item,
    );

    renderWithProviders(<ProjectScreen projectId="prj_000001" />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });

    expect(screen.getByText("WIP limit 1")).toBeOnTheScreen();
    expect(screen.getByText("WIP limit exceeded")).toBeOnTheScreen();
    expect(screen.getByText("2/1")).toBeOnTheScreen();

    fireEvent.changeText(
      screen.getByLabelText("Search tasks"),
      "authentication",
    );

    expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
    expect(screen.queryByText("Board detail interactions")).toBeNull();
    expect(screen.getByText("2/1")).toBeOnTheScreen();
  });

  it("opens item detail when a list row is pressed", () => {
    const onOpenItem = jest.fn();

    renderWithProviders(
      <ProjectScreen projectId="prj_000001" onOpenItem={onOpenItem} />,
    );

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByText("List"));
    fireEvent.press(screen.getByLabelText("Close view controls"));
    fireEvent.press(screen.getByTestId("list-row-itm_000002"));

    expect(onOpenItem).toHaveBeenCalledWith("itm_000002");
  });

  it("opens item detail when a timeline row is pressed", () => {
    const onOpenItem = jest.fn();

    renderWithProviders(
      <ProjectScreen projectId="prj_000001" onOpenItem={onOpenItem} />,
    );

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByText("Timeline"));
    fireEvent.press(screen.getByLabelText("Close view controls"));
    fireEvent.press(screen.getByTestId("timeline-row-itm_000001"));

    expect(onOpenItem).toHaveBeenCalledWith("itm_000001");
  });

  it("does not render direct move buttons on board tasks", async () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    await waitFor(() => {
      expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
    });

    expect(screen.queryByText("Advance")).toBeNull();
    expect(screen.queryByText("Back")).toBeNull();
  });

  it("shows assignee avatar, priority, and deadline countdown on board tasks", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-04-12T08:00:00Z"));

    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    await waitFor(() => {
      expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
    });

    expect(screen.getByLabelText("Assignee Alex Worker")).toBeOnTheScreen();
    expect(screen.getByText("1d left")).toBeOnTheScreen();
    expect(screen.getAllByText("High").length).toBeGreaterThan(0);
    expect(screen.getByText("8 story points")).toBeOnTheScreen();
    expect(screen.getByText("#phase1")).toBeOnTheScreen();

    jest.useRealTimers();
  });

  it("hides deadline countdown badges for completed board tasks", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-04-12T08:00:00Z"));

    const seed = createDemoSeed();
    const projectId = "prj_000001";
    const snapshot = seed.projectSnapshots[projectId];
    if (snapshot) {
      snapshot.items = snapshot.items.map((item) =>
        item.id === "itm_000003"
          ? {
              ...item,
              end_time: "2026-04-04T08:00:00.000Z",
              priority: "urgent",
            }
          : item,
      );
    }

    renderWithProviders(<ProjectScreen projectId={projectId} />, { seed });

    await waitFor(() => {
      expect(screen.getByText("Shared overview hardening")).toBeOnTheScreen();
    });

    expect(screen.getByText("Urgent")).toBeOnTheScreen();
    expect(screen.queryByText("8d overdue")).toBeNull();

    jest.useRealTimers();
  });

  it("keeps stage tint visible when not dragging and strengthens it on hover", () => {
    const todoStage = {
      id: "stg_todo",
      project_id: "prj_000001",
      name: "Todo",
      category: "todo",
      order: 1,
    } as const;

    expect(boardStageCardStyle(todoStage, Colors.light, false)).toEqual({
      borderColor: "rgba(245, 158, 11, 0.18)",
      backgroundColor: "rgba(245, 158, 11, 0.08)",
    });

    expect(boardStageCardStyle(todoStage, Colors.light, true)).toEqual({
      borderColor: "rgba(245, 158, 11, 0.28)",
      backgroundColor: "rgba(245, 158, 11, 0.12)",
    });
  });

  it("filters tasks by search and stage", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.changeText(screen.getByLabelText("Search tasks"), "shared");
    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByLabelText("Filter stage Done"));
    fireEvent.press(screen.getByLabelText("Close view controls"));

    expect(
      screen.getByText("Board view · Done · Search on · 1 of 3 visible"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Shared overview hardening")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Board detail interactions")).toBeNull();
  });

  it("filters tasks by display-only assignee names", () => {
    const seed = createDemoSeed();
    const launchProject = seed.projectSnapshots.prj_000001;
    if (!launchProject) {
      throw new Error("missing launch project");
    }
    launchProject.items = launchProject.items.map((item) =>
      item.id === "itm_000003"
        ? { ...item, assignee_display_name: "Field Contractor" }
        : item,
    );

    renderWithProviders(<ProjectScreen projectId="prj_000001" />, { seed });

    fireEvent.changeText(
      screen.getByLabelText("Search tasks"),
      "field contractor",
    );

    expect(screen.getByText("Shared overview hardening")).toBeOnTheScreen();
    expect(screen.getByLabelText("Assignee Field Contractor")).toBeOnTheScreen();
    expect(screen.getByText("F")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Board detail interactions")).toBeNull();
  });

  it("shows blocked cards and filters by blocked reason", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.getByText("Blocked")).toBeOnTheScreen();

    fireEvent.changeText(
      screen.getByLabelText("Search tasks"),
      "interaction copy",
    );

    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Shared overview hardening")).toBeNull();
  });

  it("filters tasks by story points", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.changeText(
      screen.getByLabelText("Search tasks"),
      "3 story points",
    );

    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Shared overview hardening")).toBeNull();
  });

  it("filters tasks by localized story points", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />, {
      languagePreference: "zh",
    });

    fireEvent.changeText(screen.getByLabelText("搜索任务"), "3 个故事点");

    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Shared overview hardening")).toBeNull();
  });

  it("hides archived tasks from active views and shows them in the archived view", () => {
    const seed = createDemoSeed();
    const launchProject = seed.projectSnapshots.prj_000001;
    if (!launchProject) {
      throw new Error("missing launch project");
    }
    launchProject.items = launchProject.items.map((item) =>
      item.id === "itm_000003"
        ? { ...item, archived_at: "2026-04-16T00:00:00.000Z" }
        : item,
    );

    renderWithProviders(<ProjectScreen projectId="prj_000001" />, { seed });

    expect(
      screen.getByText("Board view · All stages · 2 of 2 visible"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Shared overview hardening")).toBeNull();

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByLabelText("Show archived tasks"));
    fireEvent.press(screen.getByLabelText("Close view controls"));

    expect(
      screen.getByText(
        "Board view · All stages · Archived tasks · 1 of 1 visible",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Shared overview hardening")).toBeOnTheScreen();
    expect(screen.getByText("Archived")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
  });

  it("filters tasks assigned to the current user", () => {
    const seed = createDemoSeed();
    const launchProject = seed.projectSnapshots.prj_000001;
    if (!launchProject) {
      throw new Error("missing launch project");
    }
    launchProject.items = launchProject.items.map((item) =>
      item.id === "itm_000003"
        ? { ...item, assignee_display_name: "Komplete Manager" }
        : item,
    );

    renderWithProviders(<ProjectScreen projectId="prj_000001" />, { seed });

    fireEvent.press(screen.getByLabelText("Open view controls"));
    fireEvent.press(screen.getByLabelText("Filter assignee Assigned to me"));
    fireEvent.press(screen.getByLabelText("Close view controls"));

    expect(
      screen.getByText(
        "Board view · All stages · Assigned to me · 1 of 3 visible",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Board detail interactions")).toBeOnTheScreen();
    expect(screen.queryByText("Ship authentication flow")).toBeNull();
    expect(screen.queryByText("Shared overview hardening")).toBeNull();
  });

  it("pull-to-refresh reloads the project snapshot", async () => {
    const seed = createDemoSeed();
    const projectId = "prj_000001";
    let resolveSnapshot: (() => void) | null = null;
    const pendingSnapshot = new Promise<void>((resolve) => {
      resolveSnapshot = resolve;
    });
    let currentSnapshot = structuredClone(seed.projectSnapshots[projectId]);
    const baseClient = createMockKompleteFlowApiClient(seed);
    const getProject = jest.fn(async () => {
      await pendingSnapshot;
      return structuredClone(currentSnapshot);
    });
    const client: KompleteFlowApiClient = {
      ...baseClient,
      getProject,
      subscribeProject: jest.fn(() => () => undefined),
    };

    renderWithProviders(<ProjectScreen projectId={projectId} />, {
      seed,
      client,
    });

    await act(async () => {
      screen
        .getByTestId("project-scroll-view")
        .props.refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(getProject).toHaveBeenCalledTimes(1);
      expect(
        screen.getByTestId("project-scroll-view").props.refreshControl.props
          .refreshing,
      ).toBe(true);
    });

    currentSnapshot = {
      ...currentSnapshot,
      items: currentSnapshot.items.map((item, index) =>
        index === 0
          ? { ...item, title: "Refreshed authentication flow" }
          : item,
      ),
    };

    await act(async () => {
      resolveSnapshot?.();
      await pendingSnapshot;
    });

    await waitFor(() => {
      expect(
        screen.getByText("Refreshed authentication flow"),
      ).toBeOnTheScreen();
      expect(
        screen.getByTestId("project-scroll-view").props.refreshControl.props
          .refreshing,
      ).toBe(false);
    });
  });

  it("clears the search query from the inline clear button", () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.changeText(screen.getByLabelText("Search tasks"), "shared");

    const clearSearchButton = screen.getByLabelText("Clear search");

    expect(clearSearchButton).toBeOnTheScreen();
    expect(clearSearchButton.props.pointerEvents).toBe("box-only");
    expect(
      screen.getByText("Board view · All stages · Search on · 1 of 3 visible"),
    ).toBeOnTheScreen();

    fireEvent.press(clearSearchButton);

    expect(screen.queryByLabelText("Clear search")).toBeNull();
    expect(
      screen.getByText("Board view · All stages · 3 of 3 visible"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
  });

  it("shares the generated project link as a single iOS URL payload", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "ios",
    });

    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.press(screen.getByLabelText("Share project"));
    fireEvent.press(screen.getByLabelText("Create share link"));

    await waitFor(() => {
      expect(Share.share).toHaveBeenCalledWith({
        url: "http://127.0.0.1:3000/shares/project/project_share_mobile_1",
      });
    });
  });

  it("shares the generated project link as an Android message payload", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    renderWithProviders(<ProjectScreen projectId="prj_000001" />);

    fireEvent.press(screen.getByLabelText("Share project"));
    fireEvent.press(screen.getByLabelText("Create share link"));

    await waitFor(() => {
      expect(Share.share).toHaveBeenCalledWith({
        message: "http://127.0.0.1:3000/shares/project/project_share_mobile_1",
      });
    });
  });

  it("hides the project setup entry point for non-owner members", async () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />, {
      seed: createMemberSeed(),
    });

    await waitFor(() => {
      expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    });

    expect(screen.queryByLabelText("Project setup")).toBeNull();
  });

  it("shows the project share entry point for non-managing members", async () => {
    renderWithProviders(<ProjectScreen projectId="prj_000001" />, {
      seed: createMemberSeed(),
    });

    await waitFor(() => {
      expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    });

    expect(screen.getByLabelText("Share project")).toBeOnTheScreen();
  });

  it("resolves the drop target stage from measured column frames", () => {
    expect(
      pickStageIdForHorizontalDrop(
        [
          { stageId: "backlog", x: 20, width: 120 },
          { stageId: "todo", x: 156, width: 120 },
          { stageId: "done", x: 292, width: 120 },
        ],
        180,
      ),
    ).toBe("todo");

    expect(
      pickStageIdForHorizontalDrop(
        [
          { stageId: "backlog", x: 20, width: 120 },
          { stageId: "todo", x: 156, width: 120 },
        ],
        145,
      ),
    ).toBeNull();
  });

  it("resolves the card insertion point from measured item frames", () => {
    const itemFrames = [
      { stageId: "todo", itemId: "one", y: 100, height: 80 },
      { stageId: "todo", itemId: "two", y: 196, height: 80 },
      { stageId: "todo", itemId: "three", y: 292, height: 80 },
      { stageId: "done", itemId: "done-one", y: 100, height: 80 },
    ];

    expect(
      pickBeforeItemIdForVerticalDrop(itemFrames, "todo", "three", 120),
    ).toBe("one");
    expect(
      pickBeforeItemIdForVerticalDrop(itemFrames, "todo", "one", 250),
    ).toBe("three");
    expect(
      pickBeforeItemIdForVerticalDrop(itemFrames, "todo", "one", 380),
    ).toBeNull();
  });

  it("scrolls the board left and right when dragging near the edges", () => {
    expect(
      getBoardAutoScrollDelta({
        absoluteX: 108,
        viewportX: 100,
        viewportWidth: 320,
        scrollOffset: 140,
        contentWidth: 960,
      }),
    ).toBeLessThan(0);

    expect(
      getBoardAutoScrollDelta({
        absoluteX: 412,
        viewportX: 100,
        viewportWidth: 320,
        scrollOffset: 140,
        contentWidth: 960,
      }),
    ).toBeGreaterThan(0);
  });

  it("does not auto-scroll when the board is already at the nearest edge", () => {
    expect(
      getBoardAutoScrollDelta({
        absoluteX: 108,
        viewportX: 100,
        viewportWidth: 320,
        scrollOffset: 0,
        contentWidth: 960,
      }),
    ).toBe(0);

    expect(
      getBoardAutoScrollDelta({
        absoluteX: 412,
        viewportX: 100,
        viewportWidth: 320,
        scrollOffset: 640,
        contentWidth: 960,
      }),
    ).toBe(0);
  });

  it("builds unique day keys for short timeline windows", () => {
    const timeline = buildTimelineWindow([
      {
        id: "itm_1",
        project_id: "prj_1",
        key: "KFL-1",
        title: "One",
        description_json: "",
        description_text: "",
        stage_id: "stg_1",
        priority: "medium",
        labels: [],
        blocked: false,
        blocked_reason: "",
        progress: 0,
        sort_order: 1024,
        start_time: "2026-04-13T09:00:00.000Z",
        end_time: "2026-04-14T17:00:00.000Z",
      },
    ]);

    expect(timeline).not.toBeNull();
    expect(timeline?.days.map((day) => day.label)).toEqual([
      "Apr 13",
      "Apr 14",
      "Apr 15",
    ]);
    expect(new Set(timeline?.days.map((day) => day.key)).size).toBe(
      timeline?.days.length,
    );
  });

  it("computes day-based timeline placement for multi-day work", () => {
    const timeline = buildTimelineWindow([
      {
        id: "itm_1",
        project_id: "prj_1",
        key: "KFL-1",
        title: "One",
        description_json: "",
        description_text: "",
        stage_id: "stg_1",
        priority: "medium",
        labels: [],
        blocked: false,
        blocked_reason: "",
        progress: 0,
        sort_order: 1024,
        start_time: "2026-04-08T09:00:00.000Z",
        end_time: "2026-04-12T17:00:00.000Z",
      },
      {
        id: "itm_2",
        project_id: "prj_1",
        key: "KFL-2",
        title: "Two",
        description_json: "",
        description_text: "",
        stage_id: "stg_1",
        priority: "medium",
        labels: [],
        blocked: false,
        blocked_reason: "",
        progress: 0,
        sort_order: 2048,
        start_time: "2026-04-10T09:00:00.000Z",
        end_time: "2026-04-11T17:00:00.000Z",
      },
    ]);

    expect(timeline).not.toBeNull();

    const placement = itemTimelinePlacement(
      {
        id: "itm_2",
        project_id: "prj_1",
        key: "KFL-2",
        title: "Two",
        description_json: "",
        description_text: "",
        stage_id: "stg_1",
        priority: "medium",
        labels: [],
        blocked: false,
        blocked_reason: "",
        progress: 0,
        sort_order: 2048,
        start_time: "2026-04-10T09:00:00.000Z",
        end_time: "2026-04-11T17:00:00.000Z",
      },
      timeline!,
    );

    expect(placement).toEqual({
      offsetDays: 2,
      widthDays: 3,
    });
  });
});

function createMemberSeed() {
  const seed = createDemoSeed();
  const companyId = seed.companies[0]?.company.id ?? "";
  const member =
    seed.companyMembersByCompany[companyId]?.find(
      (candidate) => candidate.role === "user",
    ) ?? null;

  if (!member) {
    throw new Error("Expected demo seed member.");
  }

  seed.currentUser = {
    id: member.user_id,
    username: member.username ?? member.user_id,
    display_name: member.display_name,
    email: member.email ?? `${member.user_id}@example.com`,
    avatar_url: member.avatar_url,
  };
  seed.companies = seed.companies.map((entry) => ({
    ...entry,
    role: "user" as const,
  }));

  return seed;
}
