import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type LanguageCode = "en" | "zh";
export type LanguagePreference = "system" | LanguageCode;

export const languagePreferences = ["system", "en", "zh"] as const;

const LANGUAGE_PREFERENCE_KEY = "kompleteflow.languagePreference";

const en = {
  "common.done": "Done",
  "language.current": "Current: {language}",
  "language.english": "English",
  "language.label": "Language",
  "language.system": "System",
  "language.zh": "简体中文",
  "meta.description": "Read-only KompleteFlow project and task shares",
  "meta.title": "KompleteFlow Shares",
  "share.allStages": "All stages",
  "share.assignee": "Assignee",
  "share.attachments": "Attachments",
  "share.backToBoard": "Back to project board",
  "share.blocked": "Blocked",
  "share.blockedReason": "Blocked reason",
  "share.board": "Board",
  "share.boardView": "Board view",
  "share.clearSearch": "Clear search",
  "share.comments": "Comments",
  "share.completion": "Completion",
  "share.default": "Default",
  "share.dueToday": "Due today",
  "share.filterByStage": "Filter by stage",
  "share.labels": "Labels",
  "share.list": "List",
  "share.listView": "List view",
  "share.noDescription": "No project description shared.",
  "share.noComments": "No comments yet.",
  "share.noEstimate": "No estimate",
  "share.noLabels": "No labels",
  "share.notBlocked": "Not blocked",
  "share.noSchedule": "No schedule set",
  "share.noScheduledWork": "No scheduled work yet",
  "share.noTasksInStage": "No tasks in this stage.",
  "share.noTasksVisible": "No tasks match this view.",
  "share.openControls": "Open view controls",
  "share.orderCards": "Order work items",
  "share.priority": "Priority",
  "share.storyPoints": "Story points",
  "share.storyPointsShort": "{count} story points",
  "share.storyPointsValue": "{count} story points",
  "share.progress": "Progress",
  "share.readOnlyBoard": "Read-only project board",
  "share.readOnlyList": "Read-only project list",
  "share.schedule": "Schedule",
  "share.searchOn": "Search on",
  "share.searchPlaceholder": "Search cards, labels, assignees",
  "share.searchWorkItems": "Search work items",
  "share.shareUnavailable": "Share unavailable",
  "share.stage": "Stage",
  "share.startDate": "Start date",
  "share.starts": "Starts {date}",
  "share.ends": "Ends {date}",
  "share.taskSummary": "Task summary",
  "share.failedProjectCopy":
    "The share page could not load this project from the configured backend. Try again shortly.",
  "share.failedProjectTitle": "This project share could not be loaded.",
  "share.unavailableProjectCopy":
    "Ask a manager for a fresh read-only project share link.",
  "share.unavailableProjectTitle": "This project link is invalid or expired.",
  "share.unavailableTaskCopy":
    "This task is no longer available in the shared project view.",
  "share.unavailableTaskTitle": "This task could not be found.",
  "share.tasks": "{count} tasks",
  "share.timeline": "Timeline",
  "share.timelineOrder": "Timeline order",
  "share.timelineOrderCopy":
    "Timeline cards are shown by start date so scheduled work reads left to right.",
  "share.timelineWindow": "Timeline window",
  "share.to": "{start} to {end}",
  "share.unassigned": "Unassigned",
  "share.unknownAuthor": "Unknown author",
  "share.unknown": "Unknown",
  "share.visibleCount": "{visible} of {total} visible",
  "share.view": "View",
  "share.viewControls": "View controls",
  "share.viewControlsModal": "View controls modal",
  "share.wipCount": "{count}/{limit} WIP",
  "share.wipLimit": "WIP limit {limit}",
  "share.wipLimitExceeded": "WIP limit exceeded",
  "share.xDaysLeft": "{days}d left",
  "share.xDaysOverdue": "{days}d overdue",
};

const zh: Record<keyof typeof en, string> = {
  "common.done": "完成",
  "language.current": "当前：{language}",
  "language.english": "English",
  "language.label": "语言",
  "language.system": "系统",
  "language.zh": "简体中文",
  "meta.description": "只读 KompleteFlow 项目和任务共享页",
  "meta.title": "KompleteFlow 共享",
  "share.allStages": "所有阶段",
  "share.assignee": "负责人",
  "share.attachments": "附件",
  "share.backToBoard": "返回项目看板",
  "share.blocked": "已阻塞",
  "share.blockedReason": "阻塞原因",
  "share.board": "看板",
  "share.boardView": "看板视图",
  "share.clearSearch": "清除搜索",
  "share.comments": "评论",
  "share.completion": "完成度",
  "share.default": "默认",
  "share.dueToday": "今日截止",
  "share.filterByStage": "按阶段筛选",
  "share.labels": "标签",
  "share.list": "列表",
  "share.listView": "列表视图",
  "share.noDescription": "没有共享项目描述。",
  "share.noComments": "暂无评论。",
  "share.noEstimate": "未估算",
  "share.noLabels": "无标签",
  "share.notBlocked": "未阻塞",
  "share.noSchedule": "未设置日程",
  "share.noScheduledWork": "暂无已排期工作",
  "share.noTasksInStage": "此阶段暂无任务。",
  "share.noTasksVisible": "没有匹配此视图的任务。",
  "share.openControls": "打开视图控制",
  "share.orderCards": "工作项排序",
  "share.priority": "优先级",
  "share.storyPoints": "故事点",
  "share.storyPointsShort": "{count} 个故事点",
  "share.storyPointsValue": "{count} 个故事点",
  "share.progress": "进度",
  "share.readOnlyBoard": "只读项目看板",
  "share.readOnlyList": "只读项目列表",
  "share.schedule": "日程",
  "share.searchOn": "搜索开启",
  "share.searchPlaceholder": "搜索卡片、标签、负责人",
  "share.searchWorkItems": "搜索工作项",
  "share.shareUnavailable": "共享不可用",
  "share.stage": "阶段",
  "share.startDate": "开始日期",
  "share.starts": "{date} 开始",
  "share.ends": "{date} 结束",
  "share.taskSummary": "任务摘要",
  "share.failedProjectCopy": "共享页无法从配置的后端加载此项目。请稍后重试。",
  "share.failedProjectTitle": "无法加载此项目共享。",
  "share.unavailableProjectCopy": "请让管理员重新创建只读项目共享链接。",
  "share.unavailableProjectTitle": "此项目链接无效或已过期。",
  "share.unavailableTaskCopy": "此任务已不在共享项目视图中。",
  "share.unavailableTaskTitle": "找不到此任务。",
  "share.tasks": "{count} 个任务",
  "share.timeline": "时间线",
  "share.timelineOrder": "时间线排序",
  "share.timelineOrderCopy": "时间线卡片按开始日期显示，方便从左到右阅读排期工作。",
  "share.timelineWindow": "时间线窗口",
  "share.to": "{start} 至 {end}",
  "share.unassigned": "未分配",
  "share.unknownAuthor": "未知作者",
  "share.unknown": "未知",
  "share.visibleCount": "显示 {visible} / {total}",
  "share.view": "视图",
  "share.viewControls": "视图控制",
  "share.viewControlsModal": "视图控制弹窗",
  "share.wipCount": "{count}/{limit} WIP",
  "share.wipLimit": "WIP 限制 {limit}",
  "share.wipLimitExceeded": "已超出 WIP 限制",
  "share.xDaysLeft": "剩余 {days} 天",
  "share.xDaysOverdue": "逾期 {days} 天",
};

export const translations: Record<LanguageCode, typeof en> = { en, zh };
export type TranslationKey = keyof typeof en;
type TranslationParams = Record<string, string | number>;

type I18nContextValue = {
  language: LanguageCode;
  preference: LanguagePreference;
  setPreference: (preference: LanguagePreference) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
};

const fallbackContext: I18nContextValue = {
  language: "en",
  preference: "system",
  setPreference: () => undefined,
  t: (key, params) => interpolate(translations.en[key], params),
};

const I18nContext = createContext<I18nContextValue>(fallbackContext);

export function WebI18nProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] =
    useState<LanguagePreference>("system");
  const [systemLocale, setSystemLocale] = useState("en");
  const language = resolveLanguage(preference, systemLocale);

  useEffect(() => {
    setPreferenceState(readStoredPreference());
    setSystemLocale(readSystemLocale());
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    document.documentElement.lang = language === "zh" ? "zh-Hans" : "en";
    document.title = translations[language]["meta.title"];
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", translations[language]["meta.description"]);
  }, [language]);

  const setPreference = useCallback((nextPreference: LanguagePreference) => {
    setPreferenceState(nextPreference);
    try {
      globalThis.localStorage?.setItem(
        LANGUAGE_PREFERENCE_KEY,
        nextPreference,
      );
    } catch {
      // Keep the in-memory language switch even if storage is unavailable.
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      interpolate(translations[language][key], params),
    [language],
  );

  const value = useMemo(
    () => ({ language, preference, setPreference, t }),
    [language, preference, setPreference, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useWebI18n() {
  return useContext(I18nContext);
}

export function resolveLanguage(
  preference: LanguagePreference,
  systemLocale?: string | null,
): LanguageCode {
  if (preference !== "system") {
    return preference;
  }
  const normalized = systemLocale?.trim().toLowerCase();
  if (normalized === "zh" || normalized?.startsWith("zh-")) {
    return "zh";
  }
  return "en";
}

function readStoredPreference(): LanguagePreference {
  try {
    const stored = globalThis.localStorage?.getItem(LANGUAGE_PREFERENCE_KEY);
    if (stored === "system" || stored === "en" || stored === "zh") {
      return stored;
    }
  } catch {
    return "system";
  }
  return "system";
}

function readSystemLocale() {
  return globalThis.navigator?.languages?.[0] ?? globalThis.navigator?.language ?? "en";
}

function interpolate(value: string, params?: TranslationParams) {
  if (!params) {
    return value;
  }
  return value.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params, key)
      ? String(params[key])
      : match,
  );
}
