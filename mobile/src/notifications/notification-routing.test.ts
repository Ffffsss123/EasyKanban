import {
  notificationResponseKey,
  notificationRouteFromData,
  rememberNotificationResponseKey,
} from "@/notifications/notification-routing";

describe("notificationRouteFromData", () => {
  it("routes work-item notifications to the item detail screen", () => {
    expect(
      notificationRouteFromData({
        project_id: "prj_123",
        work_item_id: "itm_456",
      }),
    ).toEqual({
      pathname: "/project/[projectId]/item/[itemId]",
      params: { projectId: "prj_123", itemId: "itm_456" },
    });
  });

  it("routes project notifications to the project screen", () => {
    expect(notificationRouteFromData({ project_id: "prj_123" })).toEqual({
      pathname: "/project/[projectId]",
      params: { projectId: "prj_123" },
    });
  });

  it("ignores notifications without a project id", () => {
    expect(notificationRouteFromData({ kind: "unknown" })).toBeNull();
  });

  it("builds a stable key for deduping handled notification taps", () => {
    expect(
      notificationResponseKey({
        actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
        notification: {
          date: 1779092707000,
          request: {
            identifier: "notification-1",
            content: {
              data: {
                project_id: "prj_123",
                work_item_id: "itm_456",
              },
            },
          },
        },
      }),
    ).toBe(
      "expo.modules.notifications.actions.DEFAULT:notification-1:1779092707000:prj_123:itm_456",
    );
  });

  it("caps remembered notification response keys", () => {
    const cache = {
      keys: new Set<string>(),
      order: [] as string[],
    };

    expect(rememberNotificationResponseKey(cache, "first", 2)).toBe(true);
    expect(rememberNotificationResponseKey(cache, "first", 2)).toBe(false);
    expect(rememberNotificationResponseKey(cache, "second", 2)).toBe(true);
    expect(rememberNotificationResponseKey(cache, "third", 2)).toBe(true);

    expect(cache.keys.has("first")).toBe(false);
    expect(cache.keys.has("second")).toBe(true);
    expect(cache.keys.has("third")).toBe(true);
  });
});
