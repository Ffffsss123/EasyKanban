#!/usr/bin/env bash

set -euo pipefail

resolve_node_binary() {
  if [[ -n "${NODE_BINARY:-}" ]]; then
    if [[ -x "$NODE_BINARY" ]]; then
      printf '%s\n' "$NODE_BINARY"
      return 0
    fi

    if [[ "$NODE_BINARY" == */* ]]; then
      return 1
    fi

    if command -v "$NODE_BINARY" >/dev/null 2>&1; then
      command -v "$NODE_BINARY"
      return 0
    fi

    return 1
  fi

  command -v node
}

load_mobile_env_file() {
  local env_file="$1"
  local override_existing="${2:-false}"
  local display_path="$env_file"
  local name=""
  local value=""
  local node_binary=""
  local parsed_env_output=""

  [[ -f "$env_file" ]] || return 0

  node_binary="$(resolve_node_binary)" || {
    echo "error: missing required command: ${NODE_BINARY:-node}" >&2
    return 1
  }

  parsed_env_output="$(mktemp)"
  if ! "$node_binary" - "$env_file" >"$parsed_env_output" <<'NODE'
const fs = require("node:fs");

const envFile = process.argv[2];

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function findUnescapedQuote(value, quote) {
  for (let index = 1; index < value.length; index += 1) {
    if (value[index] !== quote) {
      continue;
    }

    let backslashCount = 0;
    for (let prev = index - 1; prev >= 0 && value[prev] === "\\"; prev -= 1) {
      backslashCount += 1;
    }

    if (backslashCount % 2 === 0) {
      return index;
    }
  }

  return -1;
}

function parseValue(rawValue, lineNumber) {
  let value = rawValue.trim();

  if (value.startsWith("'") || value.startsWith('"')) {
    const quote = value[0];
    const closeIndex = findUnescapedQuote(value, quote);

    if (closeIndex === -1) {
      fail(`invalid mobile env file ${envFile}:${lineNumber}: unterminated quoted value`);
    }

    const trailing = value.slice(closeIndex + 1).trim();
    if (trailing && !trailing.startsWith("#")) {
      fail(`invalid mobile env file ${envFile}:${lineNumber}: unexpected text after quoted value`);
    }

    value = value.slice(1, closeIndex);
    if (quote === '"') {
      value = value
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\t/g, "\t")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
    }

    return value;
  }

  return value.replace(/\s+#.*$/, "").trimEnd();
}

let contents = "";
try {
  contents = fs.readFileSync(envFile, "utf8");
} catch (error) {
  fail(`unable to read mobile env file ${envFile}: ${error.message}`);
}

const parsed = {};
const lines = contents.replace(/^\uFEFF/, "").split("\n");

for (const [index, originalLine] of lines.entries()) {
  const lineNumber = index + 1;
  let line = originalLine.replace(/\r$/, "");
  const trimmed = line.trim();

  if (!trimmed || trimmed.startsWith("#")) {
    continue;
  }

  if (trimmed.startsWith("export ")) {
    line = trimmed.slice("export ".length);
  }

  const separatorIndex = line.indexOf("=");
  if (separatorIndex === -1) {
    fail(`invalid mobile env file ${envFile}:${lineNumber}: expected KEY=value`);
  }

  const key = line.slice(0, separatorIndex).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
    fail(`invalid mobile env key ${envFile}:${lineNumber}: ${key || "(empty)"}`);
  }

  parsed[key] = parseValue(line.slice(separatorIndex + 1), lineNumber);
}

for (const [key, value] of Object.entries(parsed)) {
  process.stdout.write(key);
  process.stdout.write("\0");
  process.stdout.write(value);
  process.stdout.write("\0");
}
NODE
  then
    rm -f "$parsed_env_output"
    return 1
  fi

  while IFS= read -r -d '' name && IFS= read -r -d '' value; do
    if [[ "$override_existing" != true && "${!name+x}" == x ]]; then
      continue
    fi

    export "$name=$value"
  done <"$parsed_env_output"

  rm -f "$parsed_env_output"

  if [[ -n "${REPO_ROOT:-}" && "$env_file" == "$REPO_ROOT/"* ]]; then
    display_path="${env_file#"$REPO_ROOT/"}"
  fi

  echo "Loaded mobile env file: $display_path"
}

mobile_env_file_path() {
  local mobile_env="$1"

  case "$mobile_env" in
    dev|development)
      printf '%s/.env.dev\n' "$MOBILE_DIR"
      ;;
    prod|production)
      printf '%s/.env.prod\n' "$MOBILE_DIR"
      ;;
    *)
      echo "error: unsupported mobile env '$mobile_env'; expected dev or prod" >&2
      return 1
      ;;
  esac
}

select_mobile_env() {
  local mobile_env="$1"

  # Endpoint values are intentionally owned by this selector. The selected
  # mobile env forces API, WebSocket, and share hosts for native builds.
  case "$mobile_env" in
    dev|development)
      mobile_env="dev"
      export EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL="https://backend-dev.mahiflow.work"
      export EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL="wss://backend-dev.mahiflow.work"
      export EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL="https://share-dev.mahiflow.work"
      ;;
    prod|production)
      mobile_env="prod"
      export EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL="https://backend.mahiflow.work"
      export EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL="wss://backend.mahiflow.work"
      export EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL="https://share.mahiflow.work"
      ;;
    *)
      echo "error: unsupported mobile env '$mobile_env'; expected dev or prod" >&2
      return 1
      ;;
  esac

  if [[ -z "${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:-}" ]]; then
    echo "error: EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is required for the selected mobile env" >&2
    return 1
  fi

  export KOMPLETEFLOW_MOBILE_ENV="$mobile_env"

  echo "Using KompleteFlow mobile env: $mobile_env"
  echo "  API:   $EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL"
  echo "  WS:    $EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL"
  echo "  Share: $EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL"
}

configure_google_services_json() {
  local required="${1:-false}"
  local expected_package="${2:-}"
  local google_services_file="${GOOGLE_SERVICES_JSON:-}"
  local google_services_file_was_set=false
  local node_binary=""

  [[ -n "$google_services_file" ]] && google_services_file_was_set=true

  if [[ -z "$google_services_file" && -f "$MOBILE_DIR/google-services.json" ]]; then
    google_services_file="$MOBILE_DIR/google-services.json"
  fi

  if [[ -z "$google_services_file" ]]; then
    if [[ "$required" == true ]]; then
      echo "error: Android builds require mobile/google-services.json or GOOGLE_SERVICES_JSON=<path>" >&2
      echo "error: keep the file ignored locally; EAS cloud builds use the GOOGLE_SERVICES_JSON file env var" >&2
      return 1
    fi

    return 0
  fi

  if [[ "$google_services_file" != /* ]]; then
    google_services_file="$MOBILE_DIR/$google_services_file"
  fi

  if [[ ! -f "$google_services_file" ]]; then
    if [[ "$required" == true || "$google_services_file_was_set" == true ]]; then
      echo "error: GOOGLE_SERVICES_JSON points to a missing file: $google_services_file" >&2
      return 1
    fi

    return 0
  fi

  node_binary="$(resolve_node_binary)" || {
    echo "error: missing required command: ${NODE_BINARY:-node}" >&2
    return 1
  }

  if ! "$node_binary" - "$google_services_file" "$expected_package" <<'NODE'
const fs = require("node:fs");

const file = process.argv[2];
const expectedPackage = process.argv[3];

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

let config;
try {
  config = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (error) {
  fail(`invalid Google services file ${file}: ${error.message}`);
}

if (!expectedPackage) {
  process.exit(0);
}

const clients = Array.isArray(config.client) ? config.client : [];
const packageNames = clients
  .map((client) => client?.client_info?.android_client_info?.package_name)
  .filter(Boolean);

if (!packageNames.includes(expectedPackage)) {
  fail(
    `Google services file ${file} does not include Android package ${expectedPackage}. Found: ${
      packageNames.length ? packageNames.join(", ") : "none"
    }`
  );
}
NODE
  then
    return 1
  fi

  export GOOGLE_SERVICES_JSON="$google_services_file"

  if [[ -n "${REPO_ROOT:-}" && "$google_services_file" == "$REPO_ROOT/"* ]]; then
    google_services_file="${google_services_file#"$REPO_ROOT/"}"
  fi

  echo "Using Google services file: $google_services_file"
}
