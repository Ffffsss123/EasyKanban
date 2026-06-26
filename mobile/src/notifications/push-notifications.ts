import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { getMobileRuntimeConfig } from "@/config/runtime";

const PUSH_TOKEN_STORAGE_KEY = "kompleteflow.expoPushToken";
const ANDROID_CHANNEL_ID = "workflow-updates-v2";

export type PushRegistrationResult =
  | { status: "registered"; token: string; platform: "ios" | "android" }
  | { status: "unsupported" | "denied" | "missing-project-id" };

export function pushPlatform(): "ios" | "android" | null {
  return Platform.OS === "ios" || Platform.OS === "android"
    ? Platform.OS
    : null;
}

export async function requestPushToken(): Promise<PushRegistrationResult> {
  const platform = pushPlatform();
  if (!platform) {
    return { status: "unsupported" };
  }

  await ensureAndroidNotificationChannel(platform);

  const permission = await resolvePushPermission({ prompt: true });
  if (permission !== "granted") {
    return { status: "denied" };
  }

  return getAndStorePushToken(platform);
}

export async function refreshPushTokenIfPermitted(): Promise<PushRegistrationResult> {
  const platform = pushPlatform();
  if (!platform) {
    return { status: "unsupported" };
  }

  await ensureAndroidNotificationChannel(platform);

  const permission = await resolvePushPermission({ prompt: false });
  if (permission !== "granted") {
    return { status: "denied" };
  }

  return getAndStorePushToken(platform);
}

export async function getStoredPushToken() {
  if (!pushPlatform()) {
    return null;
  }
  return SecureStore.getItemAsync(PUSH_TOKEN_STORAGE_KEY);
}

export async function clearStoredPushToken() {
  if (!pushPlatform()) {
    return;
  }
  await SecureStore.deleteItemAsync(PUSH_TOKEN_STORAGE_KEY);
}

async function resolvePushPermission({ prompt }: { prompt: boolean }) {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === "granted") {
    return "granted";
  }
  if (!prompt) {
    return existing.status;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.status;
}

async function getAndStorePushToken(
  platform: "ios" | "android",
): Promise<PushRegistrationResult> {
  const projectId = resolveExpoProjectId();
  if (!projectId) {
    return { status: "missing-project-id" };
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await SecureStore.setItemAsync(PUSH_TOKEN_STORAGE_KEY, token);
  return { status: "registered", token, platform };
}

async function ensureAndroidNotificationChannel(platform: "ios" | "android") {
  if (platform === "android") {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: "Workflow updates",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#2563EB",
    });
  }
}

function resolveExpoProjectId() {
  const constants = Constants as typeof Constants & {
    easConfig?: { projectId?: string };
    expoConfig?: { extra?: { eas?: { projectId?: string } } };
  };
  return (
    constants.easConfig?.projectId?.trim() ??
    constants.expoConfig?.extra?.eas?.projectId?.trim() ??
    getMobileRuntimeConfig().expoProjectId
  );
}
