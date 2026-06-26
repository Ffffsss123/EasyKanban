export type NotificationNavigationTarget =
  | {
      pathname: "/project/[projectId]/item/[itemId]";
      params: { projectId: string; itemId: string };
    }
  | {
      pathname: "/project/[projectId]";
      params: { projectId: string };
    };

export const MAX_HANDLED_NOTIFICATION_RESPONSE_KEYS = 32;

export type HandledNotificationResponseKeyCache = {
  keys: Set<string>;
  order: string[];
};

export function notificationRouteFromData(
  data: Record<string, unknown>,
): NotificationNavigationTarget | null {
  const projectId = typeof data.project_id === "string" ? data.project_id : "";
  if (!projectId) {
    return null;
  }
  const itemId = typeof data.work_item_id === "string" ? data.work_item_id : "";
  if (itemId) {
    return {
      pathname: "/project/[projectId]/item/[itemId]",
      params: { projectId, itemId },
    };
  }
  return {
    pathname: "/project/[projectId]",
    params: { projectId },
  };
}

type NotificationResponseLike = {
  actionIdentifier?: string;
  notification?: {
    date?: number;
    request?: {
      identifier?: string;
      content?: {
        data?: Record<string, unknown>;
      };
    };
  };
};

export function notificationResponseKey(
  response: NotificationResponseLike,
): string {
  const data = response.notification?.request?.content?.data ?? {};
  const projectId = typeof data.project_id === "string" ? data.project_id : "";
  const itemId = typeof data.work_item_id === "string" ? data.work_item_id : "";

  return [
    response.actionIdentifier ?? "",
    response.notification?.request?.identifier ?? "",
    response.notification?.date ?? 0,
    projectId,
    itemId,
  ].join(":");
}

export function rememberNotificationResponseKey(
  cache: HandledNotificationResponseKeyCache,
  key: string,
  maxSize = MAX_HANDLED_NOTIFICATION_RESPONSE_KEYS,
) {
  if (cache.keys.has(key)) {
    return false;
  }

  cache.keys.add(key);
  cache.order.push(key);

  while (cache.order.length > maxSize) {
    const expiredKey = cache.order.shift();
    if (expiredKey) {
      cache.keys.delete(expiredKey);
    }
  }

  return true;
}
