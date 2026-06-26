export type SharedProjectStage = {
  id: string;
  name: string;
  order: number;
  category: "backlog" | "todo" | "in_progress" | "done";
  wip_limit?: number | null;
};

export type SharedAttachment = {
  id: string;
  project_id: string;
  work_item_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  source: "direct" | "description";
  uploaded_by: string;
  created_at: string;
  download_url?: string | null;
};

export type SharedComment = {
  id: string;
  author_name?: string | null;
  author_avatar_url?: string | null;
  body: string;
  created_at: string;
};

export type SharedTaskSummary = {
  item_id: string;
  item_key: string;
  title: string;
  description_json?: string | null;
  description_text?: string | null;
  stage_id: string;
  stage_name: string;
  assignee_name?: string | null;
  assignee_avatar_url?: string | null;
  comments: SharedComment[];
  priority: string;
  labels: string[];
  attachments: SharedAttachment[];
  estimate_points?: number | null;
  blocked: boolean;
  blocked_reason: string;
  start_time?: string | null;
  end_time?: string | null;
  progress: number;
  sort_order: number;
  updated_at: string;
};

export type ProjectShareView = {
  project_id: string;
  project_name: string;
  project_description: string;
  key_prefix: string;
  stages: SharedProjectStage[];
  items: SharedTaskSummary[];
  completion_pct: number;
  item_count: number;
  updated_at: string;
};
