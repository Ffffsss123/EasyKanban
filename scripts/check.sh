#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

(
  cd "$ROOT_DIR/backend"
  go test ./...
  go build ./cmd/api ./cmd/migrate ./cmd/backfill-usernames
)

(
  cd "$ROOT_DIR/mobile"
  bun run typecheck
  bun run test
  bun run lint
)

(
  cd "$ROOT_DIR/web"
  bun run typecheck
  bun run test
  bun run build
)

cd "$ROOT_DIR"
git diff --check
