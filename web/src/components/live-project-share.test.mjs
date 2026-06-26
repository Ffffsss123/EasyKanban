import React from "react";
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { LiveProjectShareItemDetail } from "./live-project-share";

const sharedItem = {
  item_id: "itm_1",
  item_key: "MFL-1",
  title: "Prepare launch image",
  description_json: null,
  description_text: "No project description shared.",
  stage_id: "stg_backlog",
  stage_name: "Backlog",
  assignee_name: null,
  assignee_avatar_url: null,
  comments: [
    {
      id: "cmt_1",
      author_name: "Rocky Shi",
      author_avatar_url: null,
      body: "Looks good.",
      created_at: "2026-05-18T05:00:00.000Z",
    },
  ],
  priority: "medium",
  labels: [],
  attachments: [
    {
      id: "att_1",
      project_id: "prj_1",
      work_item_id: "itm_1",
      file_name: "IMG_1567.jpg",
      content_type: "image/jpeg",
      size_bytes: 1887437,
      source: "direct",
      uploaded_by: "usr_1",
      created_at: "2026-05-18T04:00:00.000Z",
      download_url: "https://r2.example.com/IMG_1567.jpg",
    },
  ],
  estimate_points: null,
  blocked: false,
  blocked_reason: "",
  start_time: null,
  end_time: null,
  progress: 0,
  sort_order: 1024,
  updated_at: "2026-05-18T05:00:00.000Z",
};

const share = {
  project_id: "prj_1",
  project_name: "KompleteFlow",
  project_description: "",
  key_prefix: "MFL",
  stages: [
    {
      id: "stg_backlog",
      name: "Backlog",
      order: 0,
      category: "backlog",
    },
  ],
  items: [sharedItem],
  completion_pct: 0,
  item_count: 1,
  updated_at: "2026-05-18T05:00:00.000Z",
};

describe("LiveProjectShareItemDetail", () => {
  test("renders attachments and comments before the task summary", () => {
    const markup = renderToStaticMarkup(
      React.createElement(LiveProjectShareItemDetail, {
        initialShare: share,
        itemId: "itm_1",
        shareFetchURL: "https://api.example.com/shares/project/shr_1",
        shareSocketURL: "wss://api.example.com/shares/project/shr_1/ws",
        token: "shr_1",
      }),
    );

    const attachmentIndex = markup.indexOf(">Attachments<");
    const commentIndex = markup.indexOf(">Comments<");
    const summaryIndex = markup.indexOf(">Task summary<");

    expect(attachmentIndex).toBeGreaterThan(-1);
    expect(commentIndex).toBeGreaterThan(attachmentIndex);
    expect(summaryIndex).toBeGreaterThan(commentIndex);
    expect(markup).toContain("IMG_1567.jpg");
    expect(markup).toContain("Looks good.");
  });
});
