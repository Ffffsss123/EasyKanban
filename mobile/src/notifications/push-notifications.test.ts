import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { requestPushToken } from "@/notifications/push-notifications";

describe("push notifications", () => {
  const originalPlatformOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOS,
    });
    jest.clearAllMocks();
  });

  it("creates the Android notification channel before requesting permission", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const calls: string[] = [];
    jest
      .mocked(Notifications.setNotificationChannelAsync)
      .mockImplementation(async (_channelId, _channel) => {
        calls.push("channel");
        return null;
      });
    jest.mocked(Notifications.getPermissionsAsync).mockImplementation(async () => {
      calls.push("get-permission");
      return { status: "denied" } as Awaited<
        ReturnType<typeof Notifications.getPermissionsAsync>
      >;
    });
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockImplementation(async () => {
        calls.push("request-permission");
        return { status: "granted" } as Awaited<
          ReturnType<typeof Notifications.requestPermissionsAsync>
        >;
      });
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockImplementation(async () => {
        calls.push("token");
        return { data: "ExponentPushToken[android-test]" } as Awaited<
          ReturnType<typeof Notifications.getExpoPushTokenAsync>
        >;
      });
    jest.mocked(SecureStore.setItemAsync).mockImplementation(async () => {
      calls.push("store");
    });

    await expect(requestPushToken()).resolves.toEqual({
      status: "registered",
      token: "ExponentPushToken[android-test]",
      platform: "android",
    });

    expect(calls).toEqual([
      "channel",
      "get-permission",
      "request-permission",
      "token",
      "store",
    ]);
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      "workflow-updates-v2",
      expect.objectContaining({
        importance: Notifications.AndroidImportance.HIGH,
      }),
    );
  });
});
