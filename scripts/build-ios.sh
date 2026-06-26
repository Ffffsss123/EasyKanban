#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
MOBILE_DIR="$REPO_ROOT/mobile"
WORKSPACE_PATH="$REPO_ROOT/mobile/ios/KompleteFlow.xcworkspace"
SCHEME="KompleteFlow"
PODS_RELEASE_XCCONFIG="$MOBILE_DIR/ios/Pods/Target Support Files/Pods-$SCHEME/Pods-$SCHEME.release.xcconfig"
DESTINATION_TIMEOUT_SECONDS="${DESTINATION_TIMEOUT_SECONDS:-20}"
CLEAN_PREBUILD=false
MOBILE_ENV="${KOMPLETEFLOW_MOBILE_ENV:-}"
MOBILE_ENV_FILE=""

# shellcheck source=scripts/mobile-env.sh
source "$SCRIPT_DIR/mobile-env.sh"

die() {
  echo "error: $*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: scripts/build-ios.sh [options]

Builds, installs, and launches the native iOS app on a connected device.

Options:
  --env dev|prod
            Select mobile backend/share env. Defaults to prod.
  --clean    Regenerate mobile/ios before building.
  -h, --help Show this help.

Environment:
  mobile/.env.dev and mobile/.env.prod:
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=<Clerk publishable key for selected env>
  KOMPLETEFLOW_MOBILE_ENV=dev|prod
  GOOGLE_SERVICES_JSON=<path to google-services.json>
    Optional; defaults to ignored mobile/google-services.json when present.
  DEVELOPMENT_TEAM_ID=<Apple development team id>
  DEVELOPMENT_TEAM=<Apple development team id>
  DEVELOPER_ID_APPLICATION=<signing identity containing team id>
EOF
}

trim() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  printf '%s\n' "$value"
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || die "missing required command: $1"
}

parse_build_setting() {
  local key="$1"
  local file="$2"

  awk -F' = ' -v key="$key" '$1 ~ ("^[[:space:]]*" key "$") { print $2; exit }' "$file"
}

extract_team_id_from_developer_id_application() {
  local identity="${DEVELOPER_ID_APPLICATION:-}"

  if [[ "$identity" =~ \(([A-Z0-9]{10})\)[[:space:]]*$ ]]; then
    printf '%s\n' "${BASH_REMATCH[1]}"
  fi
}

resolve_development_team_id() {
  local team_id=""

  if [[ -n "${DEVELOPMENT_TEAM_ID:-}" ]]; then
    printf '%s\n' "$DEVELOPMENT_TEAM_ID"
    return
  fi

  if [[ -n "${DEVELOPMENT_TEAM:-}" ]]; then
    printf '%s\n' "$DEVELOPMENT_TEAM"
    return
  fi

  team_id="$(extract_team_id_from_developer_id_application)"
  if [[ -n "$team_id" ]]; then
    printf '%s\n' "$team_id"
    return
  fi

  die "unable to resolve DEVELOPMENT_TEAM_ID; set DEVELOPMENT_TEAM_ID or DEVELOPMENT_TEAM, or provide DEVELOPER_ID_APPLICATION with a team identifier"
}

ensure_ios_project() {
  local package_json_backup=""
  local prebuild_args=(expo prebuild --platform ios --bun)

  if [[ "$CLEAN_PREBUILD" == true ]]; then
    prebuild_args+=(--clean)
  fi

  require_command bunx
  require_command pod

  echo "Syncing Expo iOS native project and dependencies..."
  package_json_backup="$(mktemp)"
  cp "$MOBILE_DIR/package.json" "$package_json_backup"

  if ! (cd "$MOBILE_DIR" && bunx "${prebuild_args[@]}"); then
    cp "$package_json_backup" "$MOBILE_DIR/package.json"
    rm -f "$package_json_backup"
    die "Expo iOS prebuild or dependency sync failed"
  fi

  if ! cmp -s "$package_json_backup" "$MOBILE_DIR/package.json"; then
    cp "$package_json_backup" "$MOBILE_DIR/package.json"
    echo "Restored package.json after Expo prebuild."
  fi

  rm -f "$package_json_backup"

  echo "Installing CocoaPods dependencies..."
  if ! (cd "$MOBILE_DIR/ios" && pod install); then
    die "CocoaPods dependency install failed"
  fi

  [[ -f "$PODS_RELEASE_XCCONFIG" ]] || die "CocoaPods install did not generate $PODS_RELEASE_XCCONFIG"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      [[ $# -ge 2 ]] || die "--env requires dev or prod"
      MOBILE_ENV="$2"
      shift 2
      ;;
    --env=*)
      MOBILE_ENV="${1#*=}"
      shift
      ;;
    --clean)
      CLEAN_PREBUILD=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1"
      ;;
  esac
done

require_command xcodebuild
require_command xcrun

[[ -d "$WORKSPACE_PATH" ]] || die "missing Xcode workspace at $WORKSPACE_PATH"
[[ -t 0 ]] || die "device selection requires an interactive terminal"

showdestinations_output="$(mktemp)"
device_preflight_output="$(mktemp)"
buildsettings_output="$(mktemp)"
build_log_output="$(mktemp)"
install_log_output="$(mktemp)"
launch_log_output="$(mktemp)"
trap 'rm -f "$showdestinations_output" "$device_preflight_output" "$buildsettings_output" "$build_log_output" "$install_log_output" "$launch_log_output"' EXIT

echo "Discovering connected iOS devices..."
if ! xcodebuild -workspace "$WORKSPACE_PATH" -scheme "$SCHEME" -showdestinations >"$showdestinations_output"; then
  die "unable to enumerate connected iOS devices"
fi

device_names=()
device_udids=()

while IFS= read -r line; do
  [[ "$line" == *"platform:iOS"* ]] || continue
  [[ "$line" == *"placeholder"* ]] && continue
  [[ "$line" == *"Simulator"* ]] && continue

  udid="$(trim "$(sed -E 's/.*id:([^,}]+).*/\1/' <<<"$line")")"
  name="$(trim "$(sed -E 's/.*name:([^,}]+).*/\1/' <<<"$line")")"

  [[ -n "$udid" && -n "$name" ]] || continue

  device_udids+=("$udid")
  device_names+=("$name")
done <"$showdestinations_output"

(( ${#device_udids[@]} > 0 )) || die "no connected physical iOS devices found"

echo "Select a device:"
for i in "${!device_udids[@]}"; do
  printf '  %d) %s (%s)\n' "$((i + 1))" "${device_names[$i]}" "${device_udids[$i]}"
done

selection=""
while true; do
  printf 'Enter selection [1-%d]: ' "${#device_udids[@]}"
  read -r selection

  [[ "$selection" =~ ^[0-9]+$ ]] || {
    echo "Invalid selection."
    continue
  }

  if (( selection >= 1 && selection <= ${#device_udids[@]} )); then
    break
  fi

  echo "Invalid selection."
done

selected_index="$((selection - 1))"
selected_name="${device_names[$selected_index]}"
selected_udid="${device_udids[$selected_index]}"
destination="id=$selected_udid"

if [[ -z "$MOBILE_ENV" ]]; then
  MOBILE_ENV="${KOMPLETEFLOW_MOBILE_ENV:-prod}"
fi

MOBILE_ENV_FILE="$(mobile_env_file_path "$MOBILE_ENV")" || exit 1
load_mobile_env_file "$MOBILE_ENV_FILE" true || exit 1
select_mobile_env "$MOBILE_ENV" || exit 1
configure_google_services_json false || exit 1

DEVELOPMENT_TEAM_ID="$(resolve_development_team_id)"

ensure_ios_project

echo "Preparing developer services on $selected_name..."
if ! xcrun devicectl device info ddiServices --device "$selected_udid" --timeout "$DESTINATION_TIMEOUT_SECONDS" >"$device_preflight_output" 2>&1; then
  cat "$device_preflight_output" >&2

  if grep -q "Developer Mode is disabled" "$device_preflight_output"; then
    die "Developer Mode is disabled on $selected_name. Enable it in Settings > Privacy & Security > Developer Mode, restart if prompted, unlock the device, then rerun this script."
  fi

  die "unable to prepare developer services on $selected_name"
fi

echo "Building Release for $selected_name..."
if ! xcodebuild \
  -workspace "$WORKSPACE_PATH" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination "$destination" \
  -destination-timeout "$DESTINATION_TIMEOUT_SECONDS" \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration \
  build DEVELOPMENT_TEAM="$DEVELOPMENT_TEAM_ID" 2>&1 | tee "$build_log_output"; then
  if grep -q "requires a development team" "$build_log_output"; then
    die "Xcode signing is not configured. Open mobile/ios/KompleteFlow.xcworkspace and select a Development Team for the KompleteFlow target."
  fi

  if grep -q "Unable to open base configuration reference file .*Pods-$SCHEME.release.xcconfig" "$build_log_output"; then
    die "CocoaPods configuration is missing. The script runs pod install before building; check the CocoaPods output above for the install failure."
  fi

  if grep -q "Developer Mode disabled" "$build_log_output"; then
    die "Developer Mode is disabled on $selected_name. Enable it in Settings > Privacy & Security > Developer Mode, restart if prompted, unlock the device, then rerun this script."
  fi

  if grep -q "doesn't include the currently selected device" "$build_log_output"; then
    if grep -q "already exists on this team" "$build_log_output"; then
      die "$selected_name is already registered on team $DEVELOPMENT_TEAM_ID, but the selected provisioning profile does not include it. In Xcode, open Settings > Accounts, select the team, download profiles, then repair signing for the KompleteFlow target. If it still fails, regenerate the development profile in Apple Developer with this device selected."
    fi

    die "$selected_name is not included in the selected provisioning profile. Register or enable the device in Apple Developer, regenerate the development profile, download it in Xcode, then rerun this script."
  fi

  die "Release build failed"
fi

echo "Resolving build output..."
if ! xcodebuild \
  -workspace "$WORKSPACE_PATH" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination "$destination" \
  -destination-timeout "$DESTINATION_TIMEOUT_SECONDS" \
  -showBuildSettings DEVELOPMENT_TEAM="$DEVELOPMENT_TEAM_ID" >"$buildsettings_output"; then
  die "unable to resolve Release build settings"
fi

built_products_dir="$(trim "$(parse_build_setting BUILT_PRODUCTS_DIR "$buildsettings_output")")"
full_product_name="$(trim "$(parse_build_setting FULL_PRODUCT_NAME "$buildsettings_output")")"
bundle_identifier="$(trim "$(parse_build_setting PRODUCT_BUNDLE_IDENTIFIER "$buildsettings_output")")"

[[ -n "$built_products_dir" ]] || die "unable to resolve BUILT_PRODUCTS_DIR"
[[ -n "$full_product_name" ]] || die "unable to resolve FULL_PRODUCT_NAME"
[[ -n "$bundle_identifier" ]] || die "unable to resolve PRODUCT_BUNDLE_IDENTIFIER"

app_path="$built_products_dir/$full_product_name"
[[ -d "$app_path" ]] || die "built app not found at $app_path"

echo "Installing $full_product_name on $selected_name..."
if ! xcrun devicectl device install app --device "$selected_udid" "$app_path" 2>&1 | tee "$install_log_output"; then
  die "app install failed"
fi

echo "Launching $bundle_identifier on $selected_name..."
if ! xcrun devicectl device process launch --device "$selected_udid" "$bundle_identifier" 2>&1 | tee "$launch_log_output"; then
  if grep -Eqi "locked|could not be.*unlock" "$launch_log_output"; then
    die "$selected_name is locked. Unlock the device, keep it awake, then rerun this script or launch $bundle_identifier from the home screen."
  fi

  die "app launch failed"
fi

echo "Done."
