type RuntimeEnvironment = Record<string, string | undefined>;

export type MobileRuntimeConfig = {
  clerkPublishableKey: string;
  apiBaseUrl: string;
  wsBaseUrl: string;
  shareBaseUrl: string;
  expoProjectId: string;
};

const bundledRuntimeEnvironment: RuntimeEnvironment = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
  EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL:
    process.env.EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL,
  EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL:
    process.env.EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL,
  EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL:
    process.env.EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL,
  EXPO_PUBLIC_EXPO_PROJECT_ID: process.env.EXPO_PUBLIC_EXPO_PROJECT_ID,
};

export function getMobileRuntimeConfig(
  environment: RuntimeEnvironment = bundledRuntimeEnvironment,
): MobileRuntimeConfig {
  return {
    clerkPublishableKey: requiredValue(
      environment,
      "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY",
    ),
    apiBaseUrl: requiredAbsoluteURL(environment, "EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL", [
      "http:",
      "https:",
    ]),
    wsBaseUrl: requiredAbsoluteURL(environment, "EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL", [
      "ws:",
      "wss:",
    ]),
    shareBaseUrl: requiredAbsoluteURL(
      environment,
      "EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL",
      ["http:", "https:"],
    ),
    expoProjectId: optionalValue(environment, "EXPO_PUBLIC_EXPO_PROJECT_ID"),
  };
}

function requiredValue(environment: RuntimeEnvironment, key: string) {
  const value = environment[key]?.trim();
  if (!value) {
    throw new Error(`${key} is required.`);
  }
  return value;
}

function optionalValue(environment: RuntimeEnvironment, key: string) {
  return environment[key]?.trim() ?? "";
}

function requiredAbsoluteURL(
  environment: RuntimeEnvironment,
  key: string,
  allowedProtocols: string[],
) {
  const value = requiredValue(environment, key);
  try {
    const parsed = new URL(value);
    if (!allowedProtocols.includes(parsed.protocol)) {
      throw new Error();
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    throw new Error(`${key} must be a valid absolute URL.`);
  }
}
