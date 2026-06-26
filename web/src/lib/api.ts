import type { ProjectShareView } from "./share-types";
import {
  resolveApiBaseUrl,
  resolveNormalizedApiBaseUrl,
  resolveRuntimeApiBaseUrl,
} from "./runtime-config";

export { ApiConfigurationError, resolveApiBaseUrl } from "./runtime-config";

export type ProjectShareLoadResult =
  | {
      status: "ok";
      share: ProjectShareView;
      shareFetchURL: string;
      shareSocketURL: string;
    }
  | { status: "not_found" }
  | { status: "configuration_error"; message: string }
  | { status: "upstream_error"; message: string };

type ShareFetchResult<T> =
  | { status: "ok"; share: T }
  | { status: "not_found" }
  | { status: "configuration_error"; message: string }
  | { status: "upstream_error"; message: string };

export async function loadProjectShare(
  token: string,
): Promise<ProjectShareLoadResult> {
  let apiBaseUrl: string;
  try {
    apiBaseUrl = resolveRuntimeApiBaseUrl();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to resolve backend URL.";
    console.error("[kompleteflow-web] Share backend configuration failed", {
      message,
    });
    return { status: "configuration_error", message };
  }

  return loadProjectShareFromApiBaseUrl(token, apiBaseUrl);
}

export async function fetchProjectShare(
  token: string,
): Promise<ShareFetchResult<ProjectShareView>> {
  let apiBaseUrl: string;
  try {
    apiBaseUrl = resolveRuntimeApiBaseUrl();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to resolve backend URL.";
    console.error("[kompleteflow-web] Share backend configuration failed", {
      message,
    });
    return { status: "configuration_error", message };
  }

  return fetchShare<ProjectShareView>(
    buildProjectShareFetchURL(token, apiBaseUrl),
  );
}

export async function loadProjectShareFromApiBaseUrl(
  token: string,
  apiBaseUrl: string,
): Promise<ProjectShareLoadResult> {
  let normalizedApiBaseUrl: string | null;
  try {
    normalizedApiBaseUrl = resolveNormalizedApiBaseUrl(apiBaseUrl);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to resolve backend URL.";
    console.error("[kompleteflow-web] Share backend configuration failed", {
      message,
    });
    return {
      status: "configuration_error",
      message,
    };
  }

  if (!normalizedApiBaseUrl) {
    return {
      status: "configuration_error",
      message: "KOMPLETEFLOW_API_BASE_URL is required for the web share app.",
    };
  }

  const shareFetchURL = buildProjectShareFetchURL(token, normalizedApiBaseUrl);
  const shareSocketURL = buildProjectShareSocketURL(token, normalizedApiBaseUrl);
  const result = await fetchShare<ProjectShareView>(shareFetchURL);

  if (result.status === "ok") {
    return {
      status: "ok",
      share: result.share,
      shareFetchURL,
      shareSocketURL,
    };
  }

  return result;
}

export function buildProjectShareFetchURL(token: string, apiBaseUrl?: string) {
  return `${apiBaseUrl ?? resolveApiBaseUrl()}/shares/project/${encodeURIComponent(
    token,
  )}`;
}

export function buildProjectShareSocketURL(token: string, apiBaseUrl?: string) {
  const shareFetchURL = buildProjectShareFetchURL(token, apiBaseUrl);
  const socketURL = new URL(`${shareFetchURL}/ws`);
  socketURL.protocol = socketURL.protocol === "https:" ? "wss:" : "ws:";
  return socketURL.toString();
}

async function fetchShare<T>(url: string): Promise<ShareFetchResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
    });
  } catch (error) {
    console.error("[kompleteflow-web] Share backend request failed", {
      error: error instanceof Error ? error.message : String(error),
      url: redactShareURL(url),
    });
    return {
      status: "upstream_error",
      message: "Unable to reach the configured backend.",
    };
  }

  if (response.status === 401 || response.status === 404) {
    return { status: "not_found" };
  }

  if (!response.ok) {
    console.error("[kompleteflow-web] Share backend returned an error", {
      status: response.status,
      statusText: response.statusText,
      url: redactShareURL(url),
    });
    return {
      status: "upstream_error",
      message: `The configured backend returned ${response.status}.`,
    };
  }

  try {
    return { status: "ok", share: (await response.json()) as T };
  } catch (error) {
    console.error("[kompleteflow-web] Share backend returned invalid JSON", {
      error: error instanceof Error ? error.message : String(error),
      url: redactShareURL(url),
    });
    return {
      status: "upstream_error",
      message: "The configured backend returned invalid share data.",
    };
  }
}

function redactShareURL(url: string) {
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.replace(
      /\/shares\/project\/[^/]+/,
      "/shares/project/redacted-token",
    );
    return parsed.toString();
  } catch {
    return "<invalid-url>";
  }
}
