import { getMobileRuntimeConfig } from "@/config/runtime";

describe("getMobileRuntimeConfig", () => {
  const validEnvironment = {
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_123",
    EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL: "https://api.example.com/",
    EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL: "wss://api.example.com/",
    EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL: "https://share.example.com/",
  };

  it("reads and normalizes explicit runtime config", () => {
    expect(getMobileRuntimeConfig(validEnvironment)).toEqual({
      clerkPublishableKey: "pk_test_123",
      apiBaseUrl: "https://api.example.com",
      wsBaseUrl: "wss://api.example.com",
      shareBaseUrl: "https://share.example.com",
      expoProjectId: "",
    });
  });

  it("requires all public runtime values", () => {
    expect(() =>
      getMobileRuntimeConfig({
        ...validEnvironment,
        EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL: "",
      }),
    ).toThrow("EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL is required.");
  });

  it("rejects invalid runtime URLs", () => {
    expect(() =>
      getMobileRuntimeConfig({
        ...validEnvironment,
        EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL: "https://api.example.com",
      }),
    ).toThrow("EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL must be a valid absolute URL.");
  });
});
