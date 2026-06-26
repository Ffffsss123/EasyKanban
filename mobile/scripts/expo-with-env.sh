#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$MOBILE_DIR/.." && pwd)"
MOBILE_ENV="${KOMPLETEFLOW_MOBILE_ENV:-dev}"

# shellcheck source=../../scripts/mobile-env.sh
source "$REPO_ROOT/scripts/mobile-env.sh"

load_mobile_env_file "$(mobile_env_file_path "$MOBILE_ENV")"
select_mobile_env "$MOBILE_ENV"
configure_google_services_json false

cd "$MOBILE_DIR"
exec "$MOBILE_DIR/node_modules/.bin/expo" "$@"
