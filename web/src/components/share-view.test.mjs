import React from "react";
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { resolveLanguage, WebI18nProvider } from "../lib/i18n";
import { buildControlsSummary } from "./project-share-board-helpers";
import {
  buildShareItemSearchValues,
  countShareItemsByStage,
  ProjectShareBoard,
} from "./project-share-board";
import {
  AttachmentsCard,
  BoardStageCard,
  CommentsCard,
  DetailHeaderCard,
  ShareScreen,
  SharedBoardTaskCard,
  SummaryCard,
} from "./share-view";

const overdueTask = {
  item_id: "itm_done",
  item_key: "MFL-1",
  title: "Create the directory",
  description_json: null,
  description_text: null,
  stage_id: "stg_done",
  stage_name: "Complete",
  assignee_name: null,
  assignee_avatar_url: null,
  comments: [],
  priority: "urgent",
  labels: ["external", "launch"],
  attachments: [],
  estimate_points: 8,
  blocked: false,
  blocked_reason: "",
  start_time: null,
  end_time: "2020-01-01T00:00:00.000Z",
  progress: 100,
  sort_order: 1024,
  updated_at: "2020-01-01T00:00:00.000Z",
};

describe("SharedBoardTaskCard", () => {
  test("hides deadline badges for done-category stages even when renamed", () => {
    const doneStage = {
      id: "stg_done",
      name: "Complete",
      order: 3,
      category: "done",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: overdueTask,
        stage: doneStage,
      }),
    );

    expect(markup).toContain("Urgent");
    expect(markup).toContain("#external");
    expect(markup).not.toContain("overdue");
  });

  test("keeps deadline badges for non-done stages", () => {
    const todoStage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: overdueTask,
        stage: todoStage,
      }),
    );

    expect(markup).toContain("overdue");
  });

  test("renders blocked state without the reason in shared board cards", () => {
    const todoStage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: {
          ...overdueTask,
          blocked: true,
          blocked_reason: "Waiting for vendor",
        },
        stage: todoStage,
      }),
    );

    expect(markup).toContain("Blocked");
    expect(markup).not.toContain("Waiting for vendor");
  });

  test("renders story points in shared board cards", () => {
    const todoStage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: overdueTask,
        stage: todoStage,
      }),
    );

    expect(markup).toContain("8 story points");
  });

  test("renders labels as hashtags above the status tags", () => {
    const todoStage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: overdueTask,
        stage: todoStage,
      }),
    );

    expect(markup).toContain("#external");
    expect(markup).toContain("#launch");
    expect(markup.indexOf("#external")).toBeLessThan(markup.indexOf("Urgent"));
  });

  test("uses the first letter when an assignee has no avatar image", () => {
    const todoStage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
    };

    const markup = renderToStaticMarkup(
      React.createElement(SharedBoardTaskCard, {
        item: {
          ...overdueTask,
          assignee_name: "Unknown",
          assignee_avatar_url: null,
        },
        stage: todoStage,
      }),
    );

    expect(markup).toContain("Assignee Unknown");
    expect(markup).toContain(">U</span>");
    expect(markup).not.toContain("<svg");
  });
});

describe("BoardStageCard", () => {
  test("shows WIP limit pressure when a stage is over limit", () => {
    const stage = {
      id: "stg_todo",
      name: "Todo",
      order: 1,
      category: "todo",
      wip_limit: 1,
    };

    const markup = renderToStaticMarkup(
      React.createElement(BoardStageCard, {
        itemCount: 2,
        items: [overdueTask],
        projectShareToken: "shr_token",
        stage,
      }),
    );

    expect(markup).toContain("2/1 WIP");
    expect(markup).toContain("WIP limit exceeded");
    expect(markup).not.toContain("Second task");
  });
});

describe("buildShareItemSearchValues", () => {
  test("uses localized story-points text in the search haystack", () => {
    const values = buildShareItemSearchValues(overdueTask, (key, params) => {
      if (key === "share.storyPointsValue") {
        return `${params.count} 个故事点`;
      }
      if (key === "share.blocked") {
        return "已阻塞";
      }
      return key;
    });

    expect(values).toContain("8 个故事点");
    expect(values).not.toContain("8 story points");
  });
});

describe("ShareScreen", () => {
  test("uses a desktop-width shell instead of a fixed mobile phone column", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ShareScreen, null, "Shared board"),
    );

    expect(markup).toContain("min(100%");
    expect(markup).toContain("1360px");
    expect(markup).not.toContain("430px");
  });

  test("renders the compact public footer copy", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ShareScreen, null, "Shared board"),
    );

    expect(markup).toContain("Copyright MonkeyT3ch. All rights reserved.");
    expect(markup).toContain("rockxnz@gmail.com");
    expect(markup).toContain("+64 0272822622");
    expect(markup).not.toContain('aria-hidden="true">+</span>');
    expect(markup).not.toContain("LBS Property LTD");
    expect(markup).not.toContain("NZBN");
  });
});

describe("AttachmentsCard", () => {
  test("renders direct attachments when descriptions are hidden", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AttachmentsCard, {
        attachments: [
          {
            id: "att_direct",
            project_id: "prj_1",
            work_item_id: "itm_1",
            file_name: "launch-photo.png",
            content_type: "image/png",
            size_bytes: 2048,
            source: "direct",
            uploaded_by: "usr_1",
            created_at: "2026-01-01T00:00:00.000Z",
            download_url: "https://r2.example.com/direct.png",
          },
          {
            id: "att_description",
            project_id: "prj_1",
            work_item_id: "itm_1",
            file_name: "description-photo.png",
            content_type: "image/png",
            size_bytes: 2048,
            source: "description",
            uploaded_by: "usr_1",
            created_at: "2026-01-01T00:00:00.000Z",
            download_url: "https://r2.example.com/description.png",
          },
        ],
      }),
    );

    expect(markup).toContain("Attachments");
    expect(markup).toContain("launch-photo.png");
    expect(markup).toContain("https://r2.example.com/direct.png");
    expect(markup).not.toContain("description-photo.png");
    expect(markup).not.toContain("https://r2.example.com/description.png");
  });
});

describe("DetailHeaderCard", () => {
  test("renders without the outer section box", () => {
    const markup = renderToStaticMarkup(
      React.createElement(DetailHeaderCard, {
        descriptionJSON: null,
        descriptionText: null,
        projectName: "KompleteFlow Launch",
        taskKey: "MFL-1",
        title: "Create the directory",
      }),
    );

    expect(markup).not.toContain("box-shadow");
    expect(markup).not.toContain("border-radius:28px");
  });

  test("renders description images only when description content is provided", () => {
    const markup = renderToStaticMarkup(
      React.createElement(DetailHeaderCard, {
        descriptionJSON:
          '{"type":"doc","content":[{"type":"image","attrs":{"src":"https://r2.example.com/description.png","alt":"Description image"}}]}',
        descriptionText: null,
        projectName: "KompleteFlow Launch",
        taskKey: "MFL-1",
        title: "Create the directory",
      }),
    );

    expect(markup).toContain("https://r2.example.com/description.png");
    expect(markup).toContain("Description image");
    expect(markup).not.toContain("Attachments");
  });
});

describe("SummaryCard", () => {
  test("renders section content without the outer section box", () => {
    const markup = renderToStaticMarkup(
      React.createElement(SummaryCard, { title: "Task summary" }, "Summary"),
    );

    expect(markup).toContain("Task summary");
    expect(markup).not.toContain("box-shadow");
    expect(markup).not.toContain("border-radius:28px");
  });
});

describe("ProjectShareBoard", () => {
  test("lays visible stages out as a responsive desktop grid", () => {
    const stages = [
      { id: "stg_backlog", name: "Backlog", order: 0, category: "backlog" },
      { id: "stg_todo", name: "Todo", order: 1, category: "todo" },
      {
        id: "stg_progress",
        name: "In Progress",
        order: 2,
        category: "in_progress",
      },
      { id: "stg_done", name: "Done", order: 3, category: "done" },
    ];
    const markup = renderToStaticMarkup(
      React.createElement(ProjectShareBoard, {
        share: {
          completion_pct: 0,
          item_count: 0,
          items: [],
          key_prefix: "MFL",
          project_description: "Launch plan",
          project_id: "prj_1",
          project_name: "KompleteFlow Launch",
          stages,
          updated_at: "2026-01-01T00:00:00.000Z",
        },
        token: "shr_token",
      }),
    );

    expect(markup).toContain(`grid-template-columns:repeat(${stages.length},`);
    expect(markup).toContain("minmax(260px");
    expect(markup).toContain("min-width:max(100%,");
    expect(markup).toContain("1088px");
  });

  test("renders task labels in shared board cards", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ProjectShareBoard, {
        share: {
          completion_pct: 0,
          item_count: 1,
          items: [{ ...overdueTask, stage_id: "stg_todo", stage_name: "Todo" }],
          key_prefix: "MFL",
          project_description: "Launch plan",
          project_id: "prj_1",
          project_name: "KompleteFlow Launch",
          stages: [
            { id: "stg_todo", name: "Todo", order: 1, category: "todo" },
          ],
          updated_at: "2026-01-01T00:00:00.000Z",
        },
        token: "shr_token",
      }),
    );

    expect(markup).toContain("#external");
    expect(markup).toContain("#launch");
    expect(markup).toContain("8 story points");
  });

  test("counts stage WIP from all shared tasks", () => {
    expect(
      countShareItemsByStage([
        { ...overdueTask, item_id: "itm_first", stage_id: "stg_todo" },
        { ...overdueTask, item_id: "itm_second", stage_id: "stg_todo" },
        { ...overdueTask, item_id: "itm_done", stage_id: "stg_done" },
      ]),
    ).toEqual({
      stg_done: 1,
      stg_todo: 2,
    });
  });

  test("keeps the server render stable before reading browser languages", () => {
    const originalNavigator = globalThis.navigator;
    const originalLocalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { language: "zh-CN", languages: ["zh-CN"] },
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => null,
        setItem: () => undefined,
      },
    });

    const markup = renderToStaticMarkup(
      React.createElement(
        WebI18nProvider,
        null,
        React.createElement(ProjectShareBoard, {
          share: {
            completion_pct: 0,
            item_count: 0,
            items: [],
            key_prefix: "MFL",
            project_description: "Launch plan",
            project_id: "prj_1",
            project_name: "KompleteFlow Launch",
            stages: [
              { id: "stg_todo", name: "Todo", order: 1, category: "todo" },
            ],
            updated_at: "2026-01-01T00:00:00.000Z",
          },
          token: "shr_token",
        }),
      ),
    );

    expect(markup).toContain("Board view");
    expect(markup).toContain("Search cards, labels, assignees");
    expect(markup).not.toContain("看板视图");

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: originalLocalStorage,
    });
  });

  test("uses a stored English preference over Chinese browser languages", () => {
    const originalNavigator = globalThis.navigator;
    const originalLocalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { language: "zh-CN", languages: ["zh-CN"] },
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => "en",
        setItem: () => undefined,
      },
    });

    const markup = renderToStaticMarkup(
      React.createElement(
        WebI18nProvider,
        null,
        React.createElement(ProjectShareBoard, {
          share: {
            completion_pct: 0,
            item_count: 0,
            items: [],
            key_prefix: "MFL",
            project_description: "Launch plan",
            project_id: "prj_1",
            project_name: "KompleteFlow Launch",
            stages: [
              { id: "stg_todo", name: "Todo", order: 1, category: "todo" },
            ],
            updated_at: "2026-01-01T00:00:00.000Z",
          },
          token: "shr_token",
        }),
      ),
    );

    expect(markup).toContain("Board view");
    expect(markup).toContain("Search cards, labels, assignees");

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: originalLocalStorage,
    });
  });

  test("summarizes the web list view distinctly from board and timeline", () => {
    const t = (key, params) => {
      if (key === "share.visibleCount") {
        return `${params.visible} of ${params.total} visible`;
      }
      const labels = {
        "share.allStages": "All stages",
        "share.boardView": "Board view",
        "share.listView": "List view",
        "share.searchOn": "Search on",
        "share.timeline": "Timeline",
      };
      return labels[key];
    };

    expect(
      buildControlsSummary({
        searchActive: true,
        t,
        totalCount: 4,
        viewMode: "list",
        visibleCount: 2,
      }),
    ).toBe("List view · All stages · Search on · 2 of 4 visible");
  });
});

describe("CommentsCard", () => {
  test("renders shared task comments", () => {
    const markup = renderToStaticMarkup(
      React.createElement(CommentsCard, {
        comments: [
          {
            id: "cmt_1",
            author_name: "Alex Worker",
            author_avatar_url: null,
            body: "Please confirm the launch date.",
            created_at: "2026-05-18T05:00:00.000Z",
          },
        ],
      }),
    );

    expect(markup).toContain("Comments");
    expect(markup).toContain("Alex Worker");
    expect(markup).toContain("Please confirm the launch date.");
    expect(markup).toContain(">A</span>");
  });
});

describe("resolveLanguage", () => {
  test("maps Chinese locales to simplified Chinese and unsupported locales to English", () => {
    expect(resolveLanguage("system", "zh-Hans-CN")).toBe("zh");
    expect(resolveLanguage("system", "en-US")).toBe("en");
    expect(resolveLanguage("system", "fr-FR")).toBe("en");
    expect(resolveLanguage("en", "zh-CN")).toBe("en");
  });
});
