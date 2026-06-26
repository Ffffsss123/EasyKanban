# EasyKanban

EasyKanban is an easy Kanban tool for managing tasks, projects, and team work from iOS and Android. It is built for small businesses that need a simple way to organize work, track progress, and manage company projects without heavy process overhead.

The repository contains:
- A React Native mobile app built with Expo Router, NativeWind, and Bun.
- A Go backend built with Gin, Swagger, Scalar, WebSocket project events, and Excel export.
- A TanStack Start web app for token-based read-only project and task shares.
- Product and architecture documents that define the roadmap and implementation phases.

## Product Summary

EasyKanban is designed for small business teams that need:
- Simple Kanban boards that work well on iOS and Android.
- Easy task management for daily operations, projects, and client work.
- Company-level RBAC with managers, project owners, and project members.
- Fast mobile workflows for creating, editing, and moving work items.
- Multiple project views such as board, list, and timeline.
- Safe external sharing that exposes progress without leaking sensitive detail.
- Reporting and export workflows for managers.

The system is organized around one shared work-item model so board movement, list views, reports, timeline views, exports, and external shares all derive from the same project data.

## Current Status

The repository already includes a working foundation across the backend and mobile app.

Implemented now:
- Clerk-backed authentication for email/password, sessions, invitations, and active organization switching.
- Multi-company membership with active-company switching.
- Company admin flows for project creation, teammate invitations, company-member management, and project-owner selection.
- Project member management, stage configuration, and safe stage reordering.
- Work item CRUD, duplication, assignment, labels, story points, priorities, blocked status, scheduling, comments, attachments, stage movement, persisted manual card ordering, hard delete, and archive/restore.
- Board, list, and timeline views across app/share surfaces, including drag-based board movement.
- Project external sharing with sanitized board, list, timeline, and task-detail output.
- Company-level reporting and project Excel export.
- Swagger UI, Scalar, and a static OpenAPI document.
- Railway Postgres support, Cloudflare R2 attachment storage, Resend-backed notification delivery, and configurable API rate limiting.
- Railway backend deployment codified with a Dockerfile, pre-deploy migrations, and a healthchecked `railway.toml`.

Not finished yet:
- A richer production-grade rich-text editor experience.
- Background jobs, deeper audit trails, and broader operational hardening.
- Final production infrastructure values, domains, and live post-deploy verification.

## Repository Layout

```text
.
├── backend
│   ├── cmd
│   │   ├── api
│   │   └── migrate
│   ├── internal
│   │   ├── app
│   │   ├── blob
│   │   ├── config
│   │   ├── domain
│   │   ├── httpapi
│   │   ├── identity
│   │   ├── mailer
│   │   ├── migrate
│   │   ├── store
│   │   └── ws
│   ├── migrations
│   └── openapi
├── docs
│   ├── architecture.md
│   ├── prd.md
│   └── story-map.md
├── web
│   ├── app
│   └── lib
└── mobile
    ├── src
    │   ├── api
    │   ├── app
    │   ├── components
    │   ├── features
    │   ├── lib
    │   ├── state
    │   └── test-utils
    └── assets
```

## Architecture

### Mobile

The mobile app is built with:
- Expo SDK 54
- React Native 0.81.5
- Expo Router
- NativeWind
- Bun as the package manager and script runner

Key characteristics:
- Mobile-first screen design.
- Route-driven navigation.
- A provider-based data layer that supports both live HTTP/WebSocket clients and test-friendly mock clients.
- Shared API types generated from the backend OpenAPI document.

### Backend

The backend is built with:
- Go 1.26.2
- Gin
- `pgxpool` for Postgres connectivity
- Gorilla WebSocket
- `excelize` for `.xlsx` export

Key characteristics:
- Transport layer with REST APIs and project-scoped WebSocket subscriptions.
- Service layer with authorization-aware business logic.
- Postgres-backed persistence with SQL migrations.
- OpenAPI served from a committed static spec, with Swagger UI and Scalar mounted from the same source.

### Persistence and Integrations

Production-oriented integrations are already scaffolded:
- Clerk for authentication, organization membership, and invitations.
- Railway Postgres for persistent relational data.
- Cloudflare R2 for attachment uploads and public download URLs.
- Resend for notification delivery.

For local and test workflows:
- Placeholder values are used anywhere a real secret or service URL is required.
- Backend tests run against isolated Postgres schemas, not an in-memory store.

## Core Domain Model

The current implementation is centered on:
- `User`
- `Company`
- `CompanyMembership`
- `Project`
- `ProjectMembership`
- `Stage`
- `WorkItem`
- `Attachment`
- `Comment`
- `ActivityEvent`
- `ShareGrant`
- `NotificationPreferences`

This model supports:
- Company-level administration.
- Project-level ownership and collaboration.
- Configurable workflows with default stages.
- Progress reporting and export.
- Sanitized external visibility.

## Feature Coverage

### Identity and Access

- Company roles: `manager`, `member`
- Project roles: `owner`, `member`
- Clerk is the identity source of truth.
- The mobile app signs users in with Clerk email/username + password.
- The backend requires a Clerk session token plus an active Clerk organization.
- Company managers can manage company users and all projects in the active company.
- Project owners can invite and remove project members and configure stage flow.
- Project members can manage work items and create project share links.

### Project Delivery

- Default stages are created with each project.
- Stages can be renamed, reordered, extended, and safely pruned when empty.
- Work item keys use a project prefix such as `KFL-1`.
- Work items support:
  - title
  - description text and JSON payload
  - assignee
  - start and end dates
  - labels
  - story points
  - priority
  - blocked status and blocked reason
  - attachments
  - comments
  - progress
  - persisted sort order inside stages
  - duplication into a new active task
  - archived timestamp for hidden/restorable work

### Views

- Board view
- List view
- Timeline view
- Company reports view

### Sharing and Export

- Project overview shares expose only active sanitized summary data.
- Shared task detail routes are served under project share tokens and expose sanitized metadata such as title, progress, stage, assignee, priority, labels, story points, schedule, and blocked state.
- Project exports are generated as Excel workbooks.

### Operational Controls

- Clerk session verification on the backend
- Notification preference controls
- API rate limiting on auth, share, and authorized routes

## Getting Started

For the full local setup guide, use [get_started.md](./get_started.md).

### Prerequisites

- Bun
- Node LTS
- Go 1.26.2
- Postgres details

### 1. Configure Environment Files

Mobile placeholders live in:
- [`mobile/.env.example`](./mobile/.env.example)

Backend placeholders live in:
- [`backend/.env.example`](./backend/.env.example)

Web placeholders live in:
- [`web/.env.example`](./web/.env.example)

Use placeholder-safe local files and keep real credentials out of source control.
The backend auto-loads `backend/.env.local` and `backend/.env`; explicit shell environment variables still win.

### 2. Run the Backend

Set the Clerk and Postgres values from `backend/.env.example`, then run:

```bash
cd backend
go run ./cmd/migrate
go run ./cmd/api
```

Default API address:

```text
http://127.0.0.1:8080
```

#### Regenerate sqlc query code

```bash
cd backend
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.30.0 generate
```

### 3. Run the Mobile App

```bash
cd mobile
bun install
bun run start
```

Useful scripts:

```bash
bun run ios
bun run android
bun run web
bun run typecheck
bun run test
bun run generate:api-types
../scripts/build-android.sh --env dev
../scripts/build-ios.sh
```

The native build scripts auto-load `mobile/.env.dev` for `--env dev` and `mobile/.env.prod` for `--env prod`. Put each mobile Clerk publishable key in the matching file as `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=...`; the selected env file overrides stale shell values for native builds. The scripts intentionally force the deployed backend, WebSocket, and share endpoints from `scripts/mobile-env.sh`.

The Android build script runs Expo prebuild for Android when `mobile/android` is missing, builds a standalone Release APK, and installs and launches the app when an adb device is connected. Use `../scripts/build-android.sh --env dev` for dev services, or `../scripts/build-android.sh --env prod` for prod services. Add `--no-install` to build only. It requires Android Studio or the Android SDK plus JDK 17-21. The script uses a fresh Gradle build process so the embedded JS bundle cannot inherit `EXPO_PUBLIC_*` values from a stale Gradle daemon. The script automatically uses the ignored local `mobile/google-services.json` file for Firebase/FCM config, or an explicit `GOOGLE_SERVICES_JSON=<path>` if set.

The iOS build script runs Expo prebuild for iOS, runs `pod install` to generate the CocoaPods workspace files, then performs the Release build, device install, and launch. If the local ignored `mobile/google-services.json` exists, the script also exports it for Expo config resolution so Android push config stays consistent during prebuild.

Before using the iOS build script, configure Xcode signing once:

The script uses `DEVELOPMENT_TEAM_ID` or `DEVELOPMENT_TEAM` if set. Otherwise, it extracts the team ID from an exported `DEVELOPER_ID_APPLICATION` value such as `Developer ID Application: Your Name (TEAMID)`.
Keep the selected device unlocked and awake while the script installs and launches the app.

1. Open [mobile/ios/KompleteFlow.xcworkspace](mobile/ios/KompleteFlow.xcworkspace) in Xcode.
2. Go to `Xcode > Settings > Accounts` and sign in with the Apple account for your developer team.
3. In the Project navigator, select the `KompleteFlow` project, then select the `KompleteFlow` target under `TARGETS`.
4. Open `Signing & Capabilities`.
5. Enable `Automatically manage signing`.
6. Choose your `Team`. Use `Personal Team` if needed.
7. If `com.monkeyt3ch.kompleteflow` is unavailable for that team, change the bundle identifier to a unique value such as `com.yourname.kompleteflow`.
8. On the device, enable `Settings > Privacy & Security > Developer Mode`, restart if prompted, unlock the device, connect it, trust the Mac if prompted, then build once in Xcode so Xcode can register the device and create the development profile.

If Xcode says the device already exists on the team but the provisioning profile does not include it, the device is registered but the profile is stale. In Xcode, open `Xcode > Settings > Accounts`, select the team, and download profiles. If the error persists, open Apple Developer `Certificates, Identifiers & Profiles`, ensure the device is enabled, regenerate the development profile for the app with that device selected, download it in Xcode, then rerun `../scripts/build-ios.sh`.

## API Documentation

When the backend is running, the docs are available at:
- Swagger UI: [http://127.0.0.1:8080/docs/swagger](http://127.0.0.1:8080/docs/swagger)
- Scalar: [http://127.0.0.1:8080/docs/scalar](http://127.0.0.1:8080/docs/scalar)
- OpenAPI JSON: [http://127.0.0.1:8080/openapi.json](http://127.0.0.1:8080/openapi.json)

The committed source of truth for the API spec is:
- [`backend/openapi/openapi.json`](./backend/openapi/openapi.json)

The generated mobile types live in:
- [`mobile/src/api/openapi.d.ts`](./mobile/src/api/openapi.d.ts)

## Environment Variables

### Backend

Important backend variables:
- `CLERK_SECRET_KEY`
- `KOMPLETEFLOW_ENV`
- `KOMPLETEFLOW_ADDR`
- `KOMPLETEFLOW_DATABASE_URL`
- `KOMPLETEFLOW_DATABASE_HOST`
- `KOMPLETEFLOW_DATABASE_PORT`
- `KOMPLETEFLOW_DATABASE_NAME`
- `KOMPLETEFLOW_DATABASE_USER`
- `KOMPLETEFLOW_DATABASE_PASSWORD`
- `KOMPLETEFLOW_DATABASE_SSL_MODE`
- `KOMPLETEFLOW_PG_MAX_CONNS`
- `KOMPLETEFLOW_LOG_LEVEL`
- `KOMPLETEFLOW_RATE_LIMIT_REQUESTS`
- `KOMPLETEFLOW_RATE_LIMIT_WINDOW`
- `KOMPLETEFLOW_AVATAR_MAX_BYTES`
- `KOMPLETEFLOW_ATTACHMENT_MAX_BYTES`
- `KOMPLETEFLOW_R2_ENDPOINT`
- `KOMPLETEFLOW_R2_ACCESS_KEY_ID`
- `KOMPLETEFLOW_R2_SECRET_ACCESS_KEY`
- `KOMPLETEFLOW_R2_BUCKET`
- `KOMPLETEFLOW_R2_PUBLIC_BASE_URL`
- `KOMPLETEFLOW_RESEND_API_KEY`
- `KOMPLETEFLOW_RESEND_FROM_ADDRESS`
- `KOMPLETEFLOW_EXPO_PUSH_ACCESS_TOKEN`
- `KOMPLETEFLOW_CLERK_INVITATION_REDIRECT_URL`
- `KOMPLETEFLOW_REDIS_URL`
- `KOMPLETEFLOW_REDIS_KEY_PREFIX`

Notes:
- `KOMPLETEFLOW_ENV` defaults to `development`. In `production`, wildcard CORS is rejected and Clerk, R2, Resend, and Redis must be configured.
- `KOMPLETEFLOW_ADDR` defaults to `:8080`. If it is unset and Railway provides `PORT`, the backend binds to `:$PORT`.
- `KOMPLETEFLOW_RATE_LIMIT_WINDOW` uses Go duration strings such as `1m`.
- `KOMPLETEFLOW_AVATAR_MAX_BYTES` and `KOMPLETEFLOW_ATTACHMENT_MAX_BYTES` are raw byte limits. Defaults are `2097152` and `26214400`.
- `KOMPLETEFLOW_REDIS_URL` enables Redis-backed websocket fanout and distributed rate limiting. If it is unset outside production, the backend falls back to in-memory local behavior.
- `KOMPLETEFLOW_REDIS_KEY_PREFIX` defaults to `kompleteflow:<environment>` and scopes Redis Pub/Sub channels and rate-limit keys.
- Backend logs are written to stdout/stderr for platform log capture.
- `KOMPLETEFLOW_RESEND_API_KEY` stays backend-only and must not be exposed to mobile or web clients.
- `KOMPLETEFLOW_RESEND_FROM_ADDRESS` must use a sender address from a verified Resend domain.
- `KOMPLETEFLOW_EXPO_PUSH_ACCESS_TOKEN` is optional and enables Expo Push Service enhanced security when configured in Expo.

## Railway Deployment

The repo is ready to deploy to Railway as separate backend, authenticated web, and share web services.

Backend service:
- Create an empty Railway project.
- Add a PostgreSQL service in the same project.
- Add a Redis or Valkey service in the same project.
- Add a backend service, connect this repo, and set the service Root Directory to `/backend`.
- Keep deployment config in [`backend/railway.toml`](./backend/railway.toml). If you set a custom config-as-code path in Railway, use `/backend/railway.toml`.
- Use [`backend/Dockerfile`](./backend/Dockerfile) for builds. The image contains both the API binary and the migrate binary.
- Set `KOMPLETEFLOW_DATABASE_URL=${{Postgres.DATABASE_URL}}` on the backend service.
- Set `KOMPLETEFLOW_REDIS_URL` from the Redis/Valkey service connection string.
- Set `KOMPLETEFLOW_ENV=production`, `CLERK_SECRET_KEY`, exact `KOMPLETEFLOW_CORS_ALLOW_ORIGINS`, and the R2, Resend, and optional Expo push secrets in Railway variables.
- Keep `numReplicas = 1` for the first Redis-backed deploy. After `KOMPLETEFLOW_REDIS_URL` is configured and websocket fanout/rate limiting are verified in production, backend replicas can be raised.

Deployment behavior encoded in the repo:
- Railway runs `/app/bin/migrate` as the pre-deploy command before switching traffic.
- Railway starts the API with `/app/bin/api`.
- Railway uses `/healthz` as the healthcheck path.

Web service:
- Add a separate Railway service for the share app and set its Root Directory to `/web`.
- Keep deployment config in [`web/railway.toml`](./web/railway.toml). If you set a custom config-as-code path in Railway, use `/web/railway.toml`.
- Set `KOMPLETEFLOW_API_BASE_URL` on the web service to the deployed backend origin.
- The web share app is served by TanStack Start with Nitro. Railway can serve it directly from the package start script.

Authenticated web app service:
- Add a separate Railway service for the full authenticated Expo web app and set its Root Directory to `/mobile`.
- Keep deployment config in [`mobile/railway.toml`](./mobile/railway.toml). If you set a custom config-as-code path in Railway, use `/mobile/railway.toml`.
- Railway builds the Expo web export with `bun run build:web` and starts it with `bun run serve:web`, which serves the generated `mobile/dist` directory and falls back to `index.html` for client-side routes.
- Set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL`, `EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL`, and `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL` on the authenticated web app service.
- Include both the authenticated web app origin and the share app origin in backend `KOMPLETEFLOW_CORS_ALLOW_ORIGINS`.

### Mobile

Important mobile variables:
- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL`
- `EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL`
- `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL`
- `EXPO_PUBLIC_EXPO_PROJECT_ID`

Important:
- All mobile public env values are required at bundle time; the app no longer derives localhost or share hosts.
- `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL` should point to the web app origin that serves shared pages, not the backend API origin.
- `EXPO_PUBLIC_EXPO_PROJECT_ID` is optional for EAS builds that already expose the project id, but set it for local native builds that need Expo push tokens.
- For the Railway authenticated web service, set these same `EXPO_PUBLIC_*` variables in Railway before building.

### Web

Important web variables:
- `KOMPLETEFLOW_API_BASE_URL`

## Testing and Verification

Full repository check:

```bash
./scripts/check.sh
```

Backend:

```bash
cd backend
go test ./...
go build ./cmd/api ./cmd/migrate ./cmd/backfill-usernames
```

Mobile:

```bash
cd mobile
bun run typecheck
bun run test
bun run lint
```

Web:

```bash
cd web
bun run typecheck
bun run test
bun run build
```

The codebase is being implemented with TDD-oriented slices. Backend coverage currently focuses on:
- auth
- reports and export
- shares
- attachments
- notifications
- stage reconfiguration
- rate limiting

Mobile coverage currently focuses on:
- auth
- company admin
- company dashboard
- project board/list/timeline
- item detail editing
- settings, sharing, and reporting

## Product Documents

The main planning documents are in [`docs`](./docs):
- [`docs/story-map.md`](./docs/story-map.md)
- [`docs/prd.md`](./docs/prd.md)
- [`docs/architecture.md`](./docs/architecture.md)

These define the delivery order and product scope:
1. User stories
2. PRD
3. Architecture and implementation proposal
4. Phased implementation

## Roadmap Direction

The upcoming major slices after the current foundation are:
- Richer rich-text editing
- Deeper audit and background processing
- More production-grade deployment and operational readiness work

## Notes

- The repository intentionally uses placeholders for any configuration that needs real values.
- Bun is the package manager for the mobile workspace.
- The backend is Postgres-only in runtime and tests.
