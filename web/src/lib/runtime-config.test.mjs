import { afterEach, describe, expect, it } from "bun:test";

import {
  resolveDocumentApiBaseUrl,
  resolveApiBaseUrl,
  resolveNormalizedApiBaseUrl,
} from "./runtime-config.ts";

describe("web runtime config", () => {
  const originalApiBaseUrl = process.env.KOMPLETEFLOW_API_BASE_URL;

  afterEach(() => {
    if (originalApiBaseUrl === undefined) {
      delete process.env.KOMPLETEFLOW_API_BASE_URL;
      return;
    }
    process.env.KOMPLETEFLOW_API_BASE_URL = originalApiBaseUrl;
  });

  it("normalizes the configured API origin", () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "https://api.example.com/";

    expect(resolveApiBaseUrl()).toBe("https://api.example.com");
  });

  it("rejects missing and invalid API origins", () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;
    expect(() => resolveApiBaseUrl()).toThrow("KOMPLETEFLOW_API_BASE_URL is required");

    expect(() => resolveNormalizedApiBaseUrl("api.example.com")).toThrow(
      "KOMPLETEFLOW_API_BASE_URL must be a valid absolute HTTP(S) URL.",
    );
  });

  it("does not throw while resolving the API origin for document injection", () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "api.example.com";

    expect(resolveDocumentApiBaseUrl()).toBe("");
  });
});
