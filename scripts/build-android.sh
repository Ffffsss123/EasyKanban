#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
MOBILE_DIR="$REPO_ROOT/mobile"
ANDROID_DIR="$MOBILE_DIR/android"
GRADLEW="$ANDROID_DIR/gradlew"
GRADLE_ARGS=(--no-daemon)
VARIANT="release"
INSTALL_APP=true
CLEAN_PREBUILD=false
DEVICE_SERIAL="${ANDROID_SERIAL:-}"
MOBILE_ENV=""
MOBILE_ENV_FILE=""

# shellcheck source=scripts/mobile-env.sh
source "$SCRIPT_DIR/mobile-env.sh"

die() {
  echo "error: $*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: scripts/build-android.sh --env dev|prod [options]

Builds the native Android app from the Expo project.

Options:
  --env dev|prod      Select mobile backend/share env. Always builds Release.
  --device <serial>   Install and launch on the selected adb device.
  --no-install        Build only; skip device install and launch.
  --clean             Regenerate mobile/android before building.
  -h, --help          Show this help.

Environment:
  ANDROID_SERIAL=<adb device serial>
  mobile/.env.dev and mobile/.env.prod:
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=<Clerk publishable key for selected env>
  GOOGLE_SERVICES_JSON=<path to google-services.json>
    Optional; defaults to ignored mobile/google-services.json when present.
EOF
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || die "missing required command: $1"
}

java_major_version() {
  "$1" -version 2>&1 | awk -F'"' '/version/ {
    split($2, parts, ".")
    if (parts[1] == "1") {
      print parts[2]
    } else {
      print parts[1]
    }
    exit
  }'
}

use_java_home_if_supported() {
  local java_home="$1"
  local java_bin="$java_home/bin/java"
  local major=""

  [[ -x "$java_bin" ]] || return 1

  major="$(java_major_version "$java_bin")"
  [[ "$major" =~ ^[0-9]+$ ]] || return 1

  if (( major >= 17 && major <= 21 )); then
    export JAVA_HOME="$java_home"
    export PATH="$JAVA_HOME/bin:$PATH"
    return 0
  fi

  return 1
}

configure_java_home() {
  local current_java=""
  local current_major=""
  local candidate=""
  local candidates=(
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home"
    "/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home"
    "/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home"
    "/Library/Java/JavaVirtualMachines/microsoft-17.jdk/Contents/Home"
  )

  if [[ -n "${JAVA_HOME:-}" ]] && use_java_home_if_supported "$JAVA_HOME"; then
    return
  fi

  current_java="$(command -v java || true)"
  if [[ -n "$current_java" ]]; then
    current_major="$(java_major_version "$current_java")"
    if [[ "$current_major" =~ ^[0-9]+$ ]] && (( current_major >= 17 && current_major <= 21 )); then
      return
    fi
  fi

  for candidate in "${candidates[@]}"; do
    if use_java_home_if_supported "$candidate"; then
      echo "Using JAVA_HOME=$JAVA_HOME"
      return
    fi
  done

  for candidate in /Library/Java/JavaVirtualMachines/*/Contents/Home; do
    if use_java_home_if_supported "$candidate"; then
      echo "Using JAVA_HOME=$JAVA_HOME"
      return
    fi
  done

  die "Android builds require JDK 17-21; current java is ${current_major:-unavailable}"
}

capitalize_variant() {
  case "$1" in
    debug) printf 'Debug\n' ;;
    release) printf 'Release\n' ;;
    *) die "unsupported Android build variant: $1" ;;
  esac
}

read_android_package() {
  node -e '
    const config = require("./app.json").expo;
    const packageName = config && config.android && config.android.package;
    if (!packageName) process.exit(1);
    process.stdout.write(packageName);
  '
}

read_cached_autolinking_package() {
  local config_file="$1"

  [[ -f "$config_file" ]] || return 1

  node -e '
    const fs = require("fs");
    const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const packageName = config?.project?.android?.packageName;
    if (!packageName) process.exit(1);
    process.stdout.write(packageName);
  ' "$config_file"
}

clear_android_autolinking_cache() {
  local cache_dir="$ANDROID_DIR/build/generated/autolinking"

  rm -f "$cache_dir/autolinking.json" "$cache_dir"/*.sha
  rm -rf "$ANDROID_DIR/app/build/generated/autolinking"
}

clear_android_bundle_outputs() {
  local did_clear=false
  local path=""
  local paths=(
    "$ANDROID_DIR/app/build/generated/assets/createBundle${VARIANT_CAPITALIZED}JsAndAssets"
    "$ANDROID_DIR/app/build/generated/res/createBundle${VARIANT_CAPITALIZED}JsAndAssets"
    "$ANDROID_DIR/app/build/generated/sourcemaps/react/$VARIANT"
    "$ANDROID_DIR/app/build/intermediates/assets/$VARIANT/merge${VARIANT_CAPITALIZED}Assets"
    "$ANDROID_DIR/app/build/intermediates/compressed_assets/$VARIANT/compress${VARIANT_CAPITALIZED}Assets"
    "$ANDROID_DIR/app/build/intermediates/incremental/merge${VARIANT_CAPITALIZED}Assets"
    "$ANDROID_DIR/app/build/intermediates/sourcemaps/react/$VARIANT"
  )

  for path in "${paths[@]}"; do
    if [[ -e "$path" ]]; then
      rm -rf "$path"
      did_clear=true
    fi
  done

  if [[ "$did_clear" == true ]]; then
    echo "Cleared Android JS bundle outputs for selected env."
  fi
}

ensure_android_autolinking_cache_matches_package() {
  local expected_package="$1"
  local config_file="$ANDROID_DIR/build/generated/autolinking/autolinking.json"
  local cached_package=""

  [[ -f "$config_file" ]] || return

  if ! cached_package="$(read_cached_autolinking_package "$config_file" 2>/dev/null)"; then
    clear_android_autolinking_cache
    echo "Cleared invalid Android autolinking cache."
    return
  fi

  if [[ "$cached_package" != "$expected_package" ]]; then
    clear_android_autolinking_cache
    echo "Cleared stale Android autolinking cache ($cached_package -> $expected_package)."
  fi
}

ensure_android_project() {
  local package_json_backup=""
  local prebuild_args=(expo prebuild --platform android --no-install)

  if [[ "$CLEAN_PREBUILD" == true ]]; then
    prebuild_args+=(--clean)
  fi

  echo "Syncing Expo Android native project..."
  package_json_backup="$(mktemp)"
  cp "$MOBILE_DIR/package.json" "$package_json_backup"

  if ! (cd "$MOBILE_DIR" && bunx "${prebuild_args[@]}"); then
    cp "$package_json_backup" "$MOBILE_DIR/package.json"
    rm -f "$package_json_backup"
    die "Expo Android prebuild failed"
  fi

  if ! cmp -s "$package_json_backup" "$MOBILE_DIR/package.json"; then
    cp "$package_json_backup" "$MOBILE_DIR/package.json"
    echo "Restored package.json after Expo prebuild."
  fi

  rm -f "$package_json_backup"

  [[ -x "$GRADLEW" ]] || die "missing Gradle wrapper at $GRADLEW"
}

select_device() {
  local devices_output
  local serial state line selection i
  local -a device_serials=()
  local -a device_labels=()
  devices_output="$(adb devices -l)"

  while IFS= read -r line; do
    [[ -n "$line" ]] || continue
    [[ "$line" == "List of devices attached"* ]] && continue

    serial="$(awk '{print $1}' <<<"$line")"
    state="$(awk '{print $2}' <<<"$line")"

    [[ "$state" == "device" ]] || continue

    device_serials+=("$serial")
    device_labels+=("$line")
  done <<<"$devices_output"

  if [[ -n "$DEVICE_SERIAL" ]]; then
    for serial in "${device_serials[@]}"; do
      [[ "$serial" == "$DEVICE_SERIAL" ]] && return
    done

    die "adb device $DEVICE_SERIAL is not connected and ready"
  fi

  if (( ${#device_serials[@]} == 0 )); then
    DEVICE_SERIAL=""
    return
  fi

  echo "Connected Android devices:"
  for i in "${!device_serials[@]}"; do
    printf '  %d) %s\n' "$((i + 1))" "${device_labels[$i]}"
  done

  if (( ${#device_serials[@]} == 1 )); then
    DEVICE_SERIAL="${device_serials[0]}"
    return
  fi

  [[ -t 0 ]] || die "multiple Android devices found; set ANDROID_SERIAL or pass --device <serial>"

  selection=""
  while true; do
    printf 'Enter selection [1-%d]: ' "${#device_serials[@]}"
    read -r selection

    [[ "$selection" =~ ^[0-9]+$ ]] || {
      echo "Invalid selection."
      continue
    }

    if (( selection >= 1 && selection <= ${#device_serials[@]} )); then
      DEVICE_SERIAL="${device_serials[$((selection - 1))]}"
      return
    fi

    echo "Invalid selection."
  done
}

while (( $# > 0 )); do
  case "$1" in
    --env)
      [[ $# -ge 2 ]] || die "--env requires dev or prod"
      MOBILE_ENV="$2"
      shift
      ;;
    --env=*)
      MOBILE_ENV="${1#*=}"
      ;;
    --device)
      [[ $# -ge 2 ]] || die "--device requires a serial"
      DEVICE_SERIAL="$2"
      shift
      ;;
    --no-install)
      INSTALL_APP=false
      ;;
    --clean)
      CLEAN_PREBUILD=true
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1"
      ;;
  esac

  shift
done

[[ -n "$MOBILE_ENV" ]] || die "missing required --env dev|prod"

case "$MOBILE_ENV" in
  dev|development)
    MOBILE_ENV="dev"
    ;;
  prod|production)
    MOBILE_ENV="prod"
    ;;
  *)
    die "unsupported mobile env '$MOBILE_ENV'; expected dev or prod"
    ;;
esac

VARIANT_CAPITALIZED="$(capitalize_variant "$VARIANT")"

MOBILE_ENV_FILE="$(mobile_env_file_path "$MOBILE_ENV")" || exit 1
load_mobile_env_file "$MOBILE_ENV_FILE" true || exit 1
select_mobile_env "$MOBILE_ENV" || exit 1

if [[ "$INSTALL_APP" == true ]]; then
  require_command adb
fi
require_command bunx
require_command node
configure_java_home

[[ -d "$MOBILE_DIR" ]] || die "missing mobile project at $MOBILE_DIR"

application_id="$(cd "$MOBILE_DIR" && read_android_package)" || die "missing expo.android.package in mobile/app.json"
configure_google_services_json true "$application_id" || exit 1

ensure_android_project
ensure_android_autolinking_cache_matches_package "$application_id"
clear_android_bundle_outputs

if [[ -z "${NODE_ENV:-}" ]]; then
  if [[ "$VARIANT" == "release" ]]; then
    export NODE_ENV=production
  else
    export NODE_ENV=development
  fi
fi

echo "Building Android $VARIANT_CAPITALIZED..."
(cd "$ANDROID_DIR" && "$GRADLEW" "${GRADLE_ARGS[@]}" ":app:assemble$VARIANT_CAPITALIZED")

apk_path="$ANDROID_DIR/app/build/outputs/apk/$VARIANT/app-$VARIANT.apk"
[[ -f "$apk_path" ]] || die "built APK not found at $apk_path"

echo "Built $apk_path"

if [[ "$INSTALL_APP" != true ]]; then
  echo "Done."
  exit 0
fi

select_device

if [[ -z "$DEVICE_SERIAL" ]]; then
  echo "No connected Android device found; skipping install and launch."
  echo "Done."
  exit 0
fi

echo "Installing $application_id on $DEVICE_SERIAL..."
(cd "$ANDROID_DIR" && ANDROID_SERIAL="$DEVICE_SERIAL" "$GRADLEW" "${GRADLE_ARGS[@]}" ":app:install$VARIANT_CAPITALIZED")

echo "Launching $application_id on $DEVICE_SERIAL..."
adb -s "$DEVICE_SERIAL" shell monkey -p "$application_id" -c android.intent.category.LAUNCHER 1 >/dev/null

echo "Done."
