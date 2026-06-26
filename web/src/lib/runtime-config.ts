declare global {
  interface Window {
    __KOMPLETEFLOW_API_BASE_URL__?: string;
  }
}

export class ApiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiConfigurationError";
  }
}

export function resolveApiBaseUrl() {
  const configured = resolveNormalizedApiBaseUrl(
    process.env.KOMPLETEFLOW_API_BASE_URL,
  );
  if (!configured) {
    throw new ApiConfigurationError(
      "KOMPLETEFLOW_API_BASE_URL is required for the web share app.",
    );
  }

  return configured;
}

export function resolveClientApiBaseUrl() {
  if (typeof window === "undefined") {
    throw new ApiConfigurationError(
      "Browser backend configuration is unavailable before hydration.",
    );
  }

  const configured = resolveNormalizedApiBaseUrl(
    window.__KOMPLETEFLOW_API_BASE_URL__,
  );
  if (!configured) {
    throw new ApiConfigurationError(
      "KOMPLETEFLOW_API_BASE_URL is required for the web share app.",
    );
  }

  return configured;
}

export function resolveRuntimeApiBaseUrl() {
  return typeof window === "undefined"
    ? resolveApiBaseUrl()
    : resolveClientApiBaseUrl();
}

export function resolveDocumentApiBaseUrl() {
  try {
    return resolveNormalizedApiBaseUrl(process.env.KOMPLETEFLOW_API_BASE_URL) ?? "";
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to resolve backend URL.";
    console.error("[kompleteflow-web] Share backend configuration failed", {
      message,
    });
    return "";
  }
}

export function resolveNormalizedApiBaseUrl(value?: string | null) {
  const configured = normalizeApiBaseUrl(value);
  if (!configured) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new ApiConfigurationError(
      "KOMPLETEFLOW_API_BASE_URL must be a valid absolute HTTP(S) URL.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiConfigurationError(
      "KOMPLETEFLOW_API_BASE_URL must be a valid absolute HTTP(S) URL.",
    );
  }

  return configured;
}

function normalizeApiBaseUrl(value?: string | null) {
  const configured = value?.trim();
  return configured ? configured.replace(/\/+$/, "") : null;
}
