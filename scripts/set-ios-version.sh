#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_JSON="$REPO_ROOT/mobile/app.json"
INFO_PLIST="$REPO_ROOT/mobile/ios/KompleteFlow/Info.plist"
PROJECT_FILE="$REPO_ROOT/mobile/ios/KompleteFlow.xcodeproj/project.pbxproj"

VERSION=""
BUILD_NUMBER=""

usage() {
  cat <<'EOF'
Usage: scripts/set-ios-version.sh <version> [build-number]
       scripts/set-ios-version.sh <version> [--build number]

Updates the iOS marketing version used by Xcode archives.
If build-number/--build is omitted, the current build number is incremented.

Examples:
  scripts/set-ios-version.sh 1.0.1
  scripts/set-ios-version.sh 1.0.1 1
  scripts/set-ios-version.sh 1.0.1 --build 1
EOF
}

die() {
  echo "error: $*" >&2
  exit 1
}

require_file() {
  [[ -f "$1" ]] || die "missing required file: $1"
}

current_build_number() {
  /usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$INFO_PLIST"
}

increment_build_number() {
  local value="$1"
  local prefix=""
  local last="$value"

  if [[ "$value" == *.* ]]; then
    prefix="${value%.*}."
    last="${value##*.}"
  fi

  echo "${prefix}$((10#$last + 1))"
}

validate_version() {
  local value="$1"

  [[ "$value" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] || die "invalid version '$value'; expected 1, 1.0, or 1.0.0"
}

validate_build_number() {
  local value="$1"

  [[ "$value" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] || die "invalid build number '$value'; expected digits with up to two dots"
}

update_app_json() {
  node - "$APP_JSON" "$VERSION" "$BUILD_NUMBER" <<'NODE'
const fs = require("node:fs");

const [appJsonPath, version, buildNumber] = process.argv.slice(2);
const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));

appJson.expo ??= {};
appJson.expo.version = version;
appJson.expo.ios ??= {};
appJson.expo.ios.buildNumber = buildNumber;

fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
NODE
}

update_info_plist() {
  /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$INFO_PLIST"
  /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_NUMBER" "$INFO_PLIST"
}

update_xcode_project() {
  perl -0pi -e 's/CURRENT_PROJECT_VERSION = [^;]+;/CURRENT_PROJECT_VERSION = $ENV{BUILD_NUMBER};/g; s/MARKETING_VERSION = [^;]+;/MARKETING_VERSION = $ENV{VERSION};/g' "$PROJECT_FILE"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)
      [[ $# -ge 2 ]] || die "--version requires a value"
      VERSION="$2"
      shift 2
      ;;
    --version=*)
      VERSION="${1#*=}"
      shift
      ;;
    --build)
      [[ $# -ge 2 ]] || die "--build requires a value"
      BUILD_NUMBER="$2"
      shift 2
      ;;
    --build=*)
      BUILD_NUMBER="${1#*=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      if [[ -z "$VERSION" ]]; then
        VERSION="$1"
        shift
      elif [[ -z "$BUILD_NUMBER" ]]; then
        BUILD_NUMBER="$1"
        shift
      else
        die "unknown option: $1"
      fi
      ;;
  esac
done

require_file "$APP_JSON"
require_file "$INFO_PLIST"
require_file "$PROJECT_FILE"

[[ -n "$VERSION" ]] || {
  usage >&2
  die "version is required"
}

if [[ -z "$BUILD_NUMBER" ]]; then
  CURRENT_BUILD_NUMBER="$(current_build_number)"
  validate_build_number "$CURRENT_BUILD_NUMBER"
  BUILD_NUMBER="$(increment_build_number "$CURRENT_BUILD_NUMBER")"
fi

validate_version "$VERSION"
validate_build_number "$BUILD_NUMBER"

export VERSION BUILD_NUMBER

update_app_json
update_info_plist
update_xcode_project

echo "Set iOS version to $VERSION ($BUILD_NUMBER)"
