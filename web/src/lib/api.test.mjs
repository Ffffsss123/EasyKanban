import { afterEach, describe, expect, it } from "bun:test";

import {
  buildProjectShareFetchURL,
  buildProjectShareSocketURL,
  fetchProjectShare,
  loadProjectShareFromApiBaseUrl,
  loadProjectShare,
  resolveApiBaseUrl,
} from "./api.ts";

describe("project share API URL resolution", () => {
  const legacyPublicApiEnvName = [
    "NEXT",
    "PUBLIC",
    "KOMPLETEFLOW",
    "API",
    "BASE",
    "URL",
  ].join("_");
  const originalApiBaseUrl = process.env.KOMPLETEFLOW_API_BASE_URL;
  const originalLegacyPublicApiBaseUrl =
    process.env[legacyPublicApiEnvName];
  const originalFetch = globalThis.fetch;
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "window",
  );

  afterEach(() => {
    restoreEnv("KOMPLETEFLOW_API_BASE_URL", originalApiBaseUrl);
    restoreEnv(legacyPublicApiEnvName, originalLegacyPublicApiBaseUrl);
    globalThis.fetch = originalFetch;
    restoreWindow(originalWindowDescriptor);
  });

  it("uses the configured API origin", () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "https://configured-api.example/";

    expect(buildProjectShareFetchURL("shr_token")).toBe(
      "https://configured-api.example/shares/project/shr_token",
    );
    expect(buildProjectShareSocketURL("shr_token")).toBe(
      "wss://configured-api.example/shares/project/shr_token/ws",
    );
  });

  it("fails configuration when the API origin is missing", async () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;

    expect(() => resolveApiBaseUrl()).toThrow(
      "KOMPLETEFLOW_API_BASE_URL is required",
    );
    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      status: "configuration_error",
    });
    await expect(fetchProjectShare("shr_token")).resolves.toMatchObject({
      status: "configuration_error",
    });
  });

  it("does not support the old public API env name", async () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;
    process.env[legacyPublicApiEnvName] = "https://ignored-api.example";

    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      status: "configuration_error",
    });
    expect(globalThis.fetch).toBe(originalFetch);
  });

  it("fails configuration when the API origin is blank", async () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "   ";

    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      status: "configuration_error",
    });
  });

  it("fails configuration when the API origin is not absolute HTTP(S)", async () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "backend.kompleteflow.work";

    expect(() => resolveApiBaseUrl()).toThrow(
      "KOMPLETEFLOW_API_BASE_URL must be a valid absolute HTTP(S) URL.",
    );
    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      status: "configuration_error",
    });
  });

  it("returns an invalid-share result for missing backend shares", async () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "https://configured-api.example";
    globalThis.fetch = async () => new Response(null, { status: 404 });

    await expect(loadProjectShare("shr_token")).resolves.toEqual({
      status: "not_found",
    });
  });

  it("returns an upstream failure when the backend cannot be reached", async () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "https://configured-api.example";
    globalThis.fetch = async () => {
      throw new Error("network down");
    };

    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      status: "upstream_error",
    });
  });

  it("returns share data and live endpoints from the configured origin", async () => {
    process.env.KOMPLETEFLOW_API_BASE_URL = "https://configured-api.example";
    globalThis.fetch = async () =>
      Response.json({
        item_count: 0,
        items: [],
        key_prefix: "MF",
        project_description: "Launch plan",
        project_id: "prj_1",
        project_name: "KompleteFlow Launch",
        stages: [],
      });

    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      shareFetchURL: "https://configured-api.example/shares/project/shr_token",
      shareSocketURL:
        "wss://configured-api.example/shares/project/shr_token/ws",
      status: "ok",
    });
  });

  it("loads share data from the browser window API origin", async () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;
    const requestedUrls = [];
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        __KOMPLETEFLOW_API_BASE_URL__: "https://browser-api.example/",
      },
      writable: true,
    });
    globalThis.fetch = async (url) => {
      requestedUrls.push(url.toString());
      return Response.json({
        item_count: 0,
        items: [],
        key_prefix: "MF",
        project_description: "Launch plan",
        project_id: "prj_1",
        project_name: "KompleteFlow Launch",
        stages: [],
      });
    };

    await expect(loadProjectShare("shr_token")).resolves.toMatchObject({
      shareFetchURL: "https://browser-api.example/shares/project/shr_token",
      shareSocketURL: "wss://browser-api.example/shares/project/shr_token/ws",
      status: "ok",
    });
    await expect(fetchProjectShare("shr_token")).resolves.toMatchObject({
      status: "ok",
    });
    expect(requestedUrls).toEqual([
      "https://browser-api.example/shares/project/shr_token",
      "https://browser-api.example/shares/project/shr_token",
    ]);
  });

  it("returns configuration failure for invalid explicit API origins", async () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;

    await expect(
      loadProjectShareFromApiBaseUrl("shr_token", "not a url"),
    ).resolves.toMatchObject({
      status: "configuration_error",
    });
  });

  it("loads share data from an explicit API origin without server env resolution", async () => {
    delete process.env.KOMPLETEFLOW_API_BASE_URL;
    globalThis.fetch = async () =>
      Response.json({
        item_count: 0,
        items: [],
        key_prefix: "MF",
        project_description: "Launch plan",
        project_id: "prj_1",
        project_name: "KompleteFlow Launch",
        stages: [],
      });

    await expect(
      loadProjectShareFromApiBaseUrl(
        "shr_token",
        "https://configured-api.example/",
      ),
    ).resolves.toMatchObject({
      shareFetchURL: "https://configured-api.example/shares/project/shr_token",
      status: "ok",
    });
  });
});

function restoreEnv(key, value) {
  if (value === undefined) {
    delete process.env[key];
    return;
  }

  process.env[key] = value;
}

function restoreWindow(descriptor) {
  if (descriptor === undefined) {
    delete globalThis.window;
    return;
  }

  Object.defineProperty(globalThis, "window", descriptor);
}
