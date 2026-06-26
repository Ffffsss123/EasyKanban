# KompleteFlow Local Setup

This guide shows how to run KompleteFlow locally, even if you are not familiar with Railway or React Native.

Read this first:
- The backend, mobile app, and read-only share web app run on your machine.
- You need Postgres for any backend run.
- Railway Postgres is the simplest hosted option, and Docker is fine if you want a local Postgres instance.
- You need Cloudflare R2 only if you want working attachments.
- The backend auto-loads `.env.local` and `.env` from `<repo_root>/backend`. Shell env still wins.
- The mobile app **does** auto-load `.env` files through Expo.

## 1. What You Need

Install these first:
- Go `1.26.2`
- Bun
- Node LTS
- Xcode and iOS Simulator, or Expo Go on your phone
- Docker Desktop only if you want a fully local Postgres stack

Useful checks:

```bash
go version
bun --version
node --version
```

## 2. Choose Your Postgres

You have two practical ways to run this project:

1. Hosted Railway Postgres + optional Cloudflare R2
Best beginner-friendly setup. Backend and mobile run locally, Railway provides Postgres, and R2 stores attachments.

2. Local Postgres
Best if you want everything on your machine. Docker Desktop is fine for this.

The rest of this guide uses Railway-hosted Postgres because it matches production more closely.

## 3. Configure Clerk

Before opening the app, create a Clerk application and copy your API keys.

Do this in Clerk:
1. Create a Clerk application.
2. Enable email/password authentication.
3. Enable Organizations. KompleteFlow uses Clerk Organizations as workspaces.
4. Enable the Native API for the Expo app.
5. Copy the Secret Key into `backend/.env.local` as `CLERK_SECRET_KEY`.
6. Copy the Publishable Key into `mobile/.env.local` as `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`.

Useful official docs:
- Clerk environment variable conventions: [Conventions](https://clerk.com/docs/guides/development/sdk-development/conventions)
- Clerk Expo setup: [Expo Quickstart](https://clerk.com/docs/quickstarts/get-started-with-expo)

## 4. Beginner-Friendly Persistent Setup: Hosted Railway Postgres

### 4.1 Create a Railway project

Create a Railway project and add a PostgreSQL service.

Useful official docs:
- Railway databases: [Databases](https://docs.railway.com/guides/databases)
- Railway reference variables: [Using Variables](https://docs.railway.com/guides/variables)
- Cloudflare R2 buckets: [Create a bucket](https://developers.cloudflare.com/r2/buckets/create-buckets/)
- Cloudflare R2 API tokens: [R2 API tokens](https://developers.cloudflare.com/r2/api/tokens/)

### 4.2 Get the values you need from Railway and Cloudflare

You need these backend values:

1. Database fields
- In Railway, open the PostgreSQL service.
- Copy the database connection details into:
  - `KOMPLETEFLOW_DATABASE_HOST`
  - `KOMPLETEFLOW_DATABASE_PORT`
  - `KOMPLETEFLOW_DATABASE_NAME`
  - `KOMPLETEFLOW_DATABASE_USER`
  - `KOMPLETEFLOW_DATABASE_PASSWORD`
  - optional `KOMPLETEFLOW_DATABASE_SSL_MODE`

2. `KOMPLETEFLOW_R2_ENDPOINT`
- In Cloudflare, open `R2`.
- Open `Manage R2 API tokens`.
- Copy the S3 API endpoint.
- It looks like `https://<account-id>.r2.cloudflarestorage.com`.

3. `KOMPLETEFLOW_R2_ACCESS_KEY_ID`
- In `Manage R2 API tokens`, create or use an R2 token with bucket write access.
- Copy the access key ID.

4. `KOMPLETEFLOW_R2_SECRET_ACCESS_KEY`
- Copy the matching secret access key for that R2 token.

5. `KOMPLETEFLOW_R2_PUBLIC_BASE_URL`
- If you attached a public custom domain to the bucket, set it here.
- Example: `https://komplete-attach.tty0.top`
- The backend uses this base URL when returning attachment download links.

Important:
- This is a backend-only secret.
- Never put it in the mobile `.env.local`.
- Never expose it in browser or client-side code.

6. Storage bucket
- In Cloudflare R2, create a bucket named `kompleteflow-attachments`
- Attach a public custom domain if attachments should be downloadable by clients.

### 4.3 Backend env for Postgres

Create `/Users/shibang/Code/personal/KompleteFlow/backend/.env.local`:

```dotenv
CLERK_SECRET_KEY=[YOUR-CLERK-SECRET-KEY]
KOMPLETEFLOW_ENV=development
KOMPLETEFLOW_ADDR=:8080

KOMPLETEFLOW_R2_ENDPOINT=https://[YOUR-ACCOUNT-ID].r2.cloudflarestorage.com
KOMPLETEFLOW_R2_ACCESS_KEY_ID=[YOUR-R2-ACCESS-KEY-ID]
KOMPLETEFLOW_R2_SECRET_ACCESS_KEY=[YOUR-R2-SECRET-ACCESS-KEY]
KOMPLETEFLOW_R2_BUCKET=kompleteflow-attachments
KOMPLETEFLOW_R2_PUBLIC_BASE_URL=https://komplete-attach.tty0.top

KOMPLETEFLOW_DATABASE_HOST=[YOUR-POSTGRES-HOST]
KOMPLETEFLOW_DATABASE_PORT=[YOUR-POSTGRES-PORT]
KOMPLETEFLOW_DATABASE_NAME=[YOUR-POSTGRES-DATABASE]
KOMPLETEFLOW_DATABASE_USER=[YOUR-POSTGRES-USER]
KOMPLETEFLOW_DATABASE_PASSWORD=[YOUR-PASSWORD]
KOMPLETEFLOW_DATABASE_SSL_MODE=require

KOMPLETEFLOW_PG_MAX_CONNS=10
KOMPLETEFLOW_LOG_LEVEL=info
KOMPLETEFLOW_CORS_ALLOW_ORIGINS=http://localhost:8081,http://localhost:3000
KOMPLETEFLOW_RATE_LIMIT_REQUESTS=60
KOMPLETEFLOW_RATE_LIMIT_WINDOW=1m
KOMPLETEFLOW_AVATAR_MAX_BYTES=2097152
KOMPLETEFLOW_ATTACHMENT_MAX_BYTES=26214400
KOMPLETEFLOW_MIGRATIONS_DIR=migrations

# Optional for local development. Leave blank to disable real emails.
# KOMPLETEFLOW_RESEND_FROM_ADDRESS must use a sender address from a verified Resend domain.
KOMPLETEFLOW_RESEND_API_KEY=
KOMPLETEFLOW_RESEND_FROM_ADDRESS=

# Optional. Only set if Expo Push Service enhanced security is enabled.
KOMPLETEFLOW_EXPO_PUSH_ACCESS_TOKEN=
```

Notes:
- `CLERK_SECRET_KEY` is required in all environments.
- `KOMPLETEFLOW_ENV` can be `development`, `test`, or `production`. Production rejects wildcard CORS and requires R2 and Resend.
- In Railway, you can leave `KOMPLETEFLOW_ADDR` unset and let the backend bind to Railway's injected `PORT`.
- If Railway or your local Postgres gives you a full DSN, set `KOMPLETEFLOW_DATABASE_URL` instead of the individual `KOMPLETEFLOW_DATABASE_*` fields.
- Keep the database settings under the `KOMPLETEFLOW_` prefix.
- The backend builds the pg connection string from those values.
- Attachments are stored in Cloudflare R2.
- If `KOMPLETEFLOW_R2_PUBLIC_BASE_URL` is set, attachment URLs use that public domain directly.
- If Resend is blank, email-sending endpoints still work logically, but actual emails are skipped.

### 4.4 Run migrations

```bash
cd /Users/shibang/Code/personal/KompleteFlow/backend
go run ./cmd/migrate
```

### 4.5 Start the backend

In the same shell:

```bash
go run ./cmd/api
```

The backend should start on:

```text
http://127.0.0.1:8080
```

### 4.6 Create your mobile env

Create `/Users/shibang/Code/personal/KompleteFlow/mobile/.env.local`:

```dotenv
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=[YOUR-CLERK-PUBLISHABLE-KEY]
EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL=http://127.0.0.1:8080
EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL=ws://127.0.0.1:8080
EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL=http://127.0.0.1:3000
EXPO_PUBLIC_EXPO_PROJECT_ID=
```

If you are using a physical phone:
- `127.0.0.1` will not work.
- Replace it with your Mac’s LAN IP, for example:

```dotenv
EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL=http://192.168.1.23:8080
EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL=ws://192.168.1.23:8080
EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL=http://192.168.1.23:3000
EXPO_PUBLIC_EXPO_PROJECT_ID=
```

Find your Mac’s LAN IP:

```bash
ipconfig getifaddr en0
```

If `en0` is empty, check System Settings and use your active network interface IP.

Important:
- `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL` must point to the web app origin because shared links open in the browser.

### 4.7 Create your web env

Create `/Users/shibang/Code/personal/KompleteFlow/web/.env.local`:

```dotenv
KOMPLETEFLOW_API_BASE_URL=http://127.0.0.1:8080
```

If you are opening shared links from another device, use the backend address that device can reach.
`KOMPLETEFLOW_API_BASE_URL` is required. The web app does not derive backend origins from share hosts.

### 4.8 Start the web app

```bash
cd /Users/shibang/Code/personal/KompleteFlow/web
bun install
bun run dev
```

The share site should start on:

```text
http://127.0.0.1:3000
```

### 4.9 Start the mobile app

```bash
cd /Users/shibang/Code/personal/KompleteFlow/mobile
bun install
bun run start
```

Then:
- press `i` for the iOS simulator, or
- scan the QR code with Expo Go

### 4.10 Sign up and create your first workspace

In the app:
1. Sign up with your email and password through Clerk.
2. After sign-in, create your first workspace from the home flow.
3. Create a project from the workspace admin flow.

That is the simplest working local setup.

## 5. Environment Variables Reference

### Backend

These are the backend env vars the code understands today.

| Variable | Required | Meaning |
| --- | --- | --- |
| `KOMPLETEFLOW_ENV` | No | Runtime environment. Use `development`, `test`, or `production`. Default `development`. |
| `KOMPLETEFLOW_ADDR` | No | HTTP bind address. Defaults to `:8080`. If unset and `PORT` exists, the backend binds to `:$PORT`. |
| `KOMPLETEFLOW_DATABASE_URL` | No | Full Postgres DSN. When set, it wins over the individual `KOMPLETEFLOW_DATABASE_*` fields. |
| `KOMPLETEFLOW_DATABASE_HOST` | Yes when `KOMPLETEFLOW_DATABASE_URL` is not set | Postgres host. |
| `KOMPLETEFLOW_DATABASE_PORT` | No | Railway Postgres port. Default `5432`. |
| `KOMPLETEFLOW_DATABASE_NAME` | Yes when `KOMPLETEFLOW_DATABASE_URL` is not set | Postgres database name. |
| `KOMPLETEFLOW_DATABASE_USER` | Yes when `KOMPLETEFLOW_DATABASE_URL` is not set | Postgres username. |
| `KOMPLETEFLOW_DATABASE_PASSWORD` | No | Railway Postgres password. |
| `KOMPLETEFLOW_DATABASE_SSL_MODE` | No | Postgres `sslmode`. Default `require`. |
| `KOMPLETEFLOW_PG_MAX_CONNS` | No | Max pgx pool connections. Default `10`. |
| `KOMPLETEFLOW_LOG_LEVEL` | No | Log threshold. Use `debug`, `info`, `warn`, or `error`. Default `info`. |
| `KOMPLETEFLOW_CORS_ALLOW_ORIGINS` | No | Comma-separated browser origins allowed to call the API. Default `*`. For local web/dev tools, use values like `http://localhost:8081,http://localhost:3000`. |
| `KOMPLETEFLOW_RATE_LIMIT_REQUESTS` | No | Fixed-window request limit. Default `60`. |
| `KOMPLETEFLOW_RATE_LIMIT_WINDOW` | No | Rate-limit window as a Go duration string. Default `1m`. |
| `KOMPLETEFLOW_AVATAR_MAX_BYTES` | No | Max avatar upload size in raw bytes. Default `2097152` (2 MB). |
| `KOMPLETEFLOW_ATTACHMENT_MAX_BYTES` | No | Max attachment upload size in raw bytes. Default `26214400` (25 MB). |
| `KOMPLETEFLOW_MIGRATIONS_DIR` | No | Migration directory. Default `migrations`. |
| `KOMPLETEFLOW_R2_ENDPOINT` | Required for attachments | R2 S3 API endpoint, usually `https://<account-id>.r2.cloudflarestorage.com`. |
| `KOMPLETEFLOW_R2_ACCESS_KEY_ID` | Required for attachments | R2 access key ID. |
| `KOMPLETEFLOW_R2_SECRET_ACCESS_KEY` | Required for attachments | R2 secret access key. |
| `KOMPLETEFLOW_R2_BUCKET` | No | Bucket name. Default `kompleteflow-attachments`. |
| `KOMPLETEFLOW_R2_PUBLIC_BASE_URL` | Required for attachments | Public attachment base URL used to build download links. |
| `KOMPLETEFLOW_RESEND_API_KEY` | Optional | Resend API key for backend email delivery. Must be set together with `KOMPLETEFLOW_RESEND_FROM_ADDRESS` to enable outbound mail. |
| `KOMPLETEFLOW_RESEND_FROM_ADDRESS` | Optional | Sender email address for Resend. Must belong to a verified Resend domain and be set together with `KOMPLETEFLOW_RESEND_API_KEY`. |
| `KOMPLETEFLOW_EXPO_PUSH_ACCESS_TOKEN` | Optional | Expo Push Service access token. Set this only if enhanced push security is enabled in Expo. |
| `CLERK_SECRET_KEY` | Yes | Clerk backend secret key. Required in all environments. |

### Mobile

| Variable | Required | Meaning |
| --- | --- | --- |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key for the Expo app. |
| `EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL` | Yes | Base HTTP URL for the backend. |
| `EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL` | Yes | Base WebSocket URL for the backend. |
| `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL` | Yes | Base URL of the web app that renders shared project and task pages. |
| `EXPO_PUBLIC_EXPO_PROJECT_ID` | Optional | Expo project id fallback for local native builds that need push token registration. EAS builds can provide the project id automatically. |

Important:
- Only `EXPO_PUBLIC_*` values go in mobile env.
- Never put Postgres passwords, R2 secrets, or Resend API keys in mobile env.
- Never put `KOMPLETEFLOW_EXPO_PUSH_ACCESS_TOKEN` in mobile env.

### Web

| Variable | Required | Meaning |
| --- | --- | --- |
| `KOMPLETEFLOW_API_BASE_URL` | Yes | Base HTTP URL for the backend used by the TanStack Start share app. |

## 6. Useful Commands

Full repository verification:

```bash
cd /Users/shibang/Code/personal/KompleteFlow
./scripts/check.sh
```

### Backend

```bash
cd /Users/shibang/Code/personal/KompleteFlow/backend
go run ./cmd/migrate
go run ./cmd/api
go test ./...
go build ./cmd/api ./cmd/migrate ./cmd/backfill-usernames
```

## Railway Backend Deployment

This repo now includes Railway deployment config for the backend.

Use this setup:
1. Create an empty Railway project.
2. Add a PostgreSQL service.
3. Add a backend service connected to this repo.
4. Set the backend service Root Directory to `/backend`.
5. Keep the deploy config in [`backend/railway.toml`](./backend/railway.toml). If you set a custom config-as-code path in Railway, use `/backend/railway.toml`.

Set these Railway backend variables:
- `KOMPLETEFLOW_DATABASE_URL=${{Postgres.DATABASE_URL}}`
- `KOMPLETEFLOW_ENV=production`
- `CLERK_SECRET_KEY`
- `KOMPLETEFLOW_CORS_ALLOW_ORIGINS`
- R2 variables
- Resend variables

Production notes:
- Logs go to stdout/stderr for Railway log capture.
- Keep the backend at one replica for now because websocket fanout and rate limiting are process-local.
- The pre-deploy migration command is already encoded in `backend/railway.toml`.

## Railway Web Deployments

Deploy the two web surfaces as separate Railway services.

Authenticated Expo web app:
1. Add a Railway service connected to this repo.
2. Set the service Root Directory to `/mobile`.
3. Keep the deploy config in [`mobile/railway.toml`](./mobile/railway.toml). If you set a custom config-as-code path in Railway, use `/mobile/railway.toml`.
4. Set the authenticated web app variables before building:
   - `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL=https://<backend-origin>`
   - `EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL=wss://<backend-origin>`
   - `EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL=https://<share-web-origin>`

Railway builds this service with `bun run build:web` and starts it with `bun run serve:web`. The static server listens on Railway's injected `PORT`, serves the generated `dist` directory, and falls back to `index.html` for deep links such as `/project/<id>`.

Share web app:
1. Add a separate Railway service connected to this repo.
2. Set the service Root Directory to `/web`.
3. Keep the deploy config in [`web/railway.toml`](./web/railway.toml). If you set a custom config-as-code path in Railway, use `/web/railway.toml`.
4. Set `KOMPLETEFLOW_API_BASE_URL=https://<backend-origin>`.

Backend CORS must include both web origins in `KOMPLETEFLOW_CORS_ALLOW_ORIGINS`: the authenticated Expo web app origin and the share app origin.

### Mobile

```bash
cd mobile
bun install
bun run start
bun run ios
bun run android
bun run typecheck
bun run test
bun run lint
bun run generate:api-types
```

Bundled install to a connected Android device or emulator:

```bash
../scripts/build-android.sh --env dev
```

The Android build script runs Expo prebuild for Android when `mobile/android` is missing, builds a standalone Release APK, and installs and launches the app when an adb device is connected. Use `../scripts/build-android.sh --env dev` for dev services, or `../scripts/build-android.sh --env prod` for prod services. Add `--no-install` to build only. It requires Android Studio or the Android SDK plus JDK 17-21.

Bundled install to a connected iPhone or iPad:

```bash
../scripts/build-ios.sh
```

The script runs Expo prebuild for iOS, runs `pod install` to generate the CocoaPods workspace files, then performs the Release build, device install, and launch.

Before using the script, configure Xcode signing once:

The script uses `DEVELOPMENT_TEAM_ID` or `DEVELOPMENT_TEAM` if set. Otherwise, it extracts the team ID from an exported `DEVELOPER_ID_APPLICATION` value such as `Developer ID Application: Example Name (TEAMID1234)`.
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

### Web

```bash
cd /Users/shibang/Code/personal/KompleteFlow/web
bun install
bun run dev
bun run typecheck
bun run test
bun run build
```

## 7. How to Know It Works

Backend:
- [http://127.0.0.1:8080/healthz](http://127.0.0.1:8080/healthz) returns `{"status":"ok"}`
- [http://127.0.0.1:8080/docs/swagger](http://127.0.0.1:8080/docs/swagger) opens

Mobile:
- app opens
- sign up or sign in works
- workspace creation works
- you can create a project from Admin

Web:
- [http://127.0.0.1:3000](http://127.0.0.1:3000) opens
- a generated share link loads a read-only project or task page

## 8. Common Problems

### The mobile app cannot reach the backend

Cause:
- You used `127.0.0.1` on a physical phone.

Fix:
- Use your Mac’s LAN IP in `mobile/.env.local`.
- Make sure phone and Mac are on the same Wi‑Fi.

### The backend exits saying `CLERK_SECRET_KEY is required`

Cause:
- `CLERK_SECRET_KEY` is missing from `backend/.env.local` and your current shell environment.

Fix:

```bash
cd /Users/shibang/Code/personal/KompleteFlow/backend
go run ./cmd/api
```

### The app opens but feels empty

Cause:
- You signed in but have not created a workspace yet.

Fix:
- Create a workspace from the in-app home flow.

### The app crashes immediately with `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is required`

Cause:
- The Expo env file does not include the Clerk publishable key.

Fix:
- Add `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` to `mobile/.env.local`.
- Restart Expo after changing env values.

### Clerk logs `useOrganizationList requires an active user session` or shows `enableOrganizationsPrompt`

Cause:
- The app was asking Clerk for organization data before sign-in completed, or Organizations are disabled in your Clerk dashboard.

Fix:
- Make sure you are on the latest app code.
- In Clerk Dashboard, enable Organizations for the application.
- Restart Expo with a cleared cache after changing Clerk-related dependencies:

```bash
cd /Users/shibang/Code/personal/KompleteFlow/mobile
bunx expo start --clear
```

### Attachments fail

Cause:
- bucket does not exist, or
- R2 credentials are missing, or
- R2 endpoint is wrong

Fix:
- create the R2 bucket
- set `KOMPLETEFLOW_R2_ENDPOINT`
- set `KOMPLETEFLOW_R2_ACCESS_KEY_ID`
- set `KOMPLETEFLOW_R2_SECRET_ACCESS_KEY`

### `go run ./cmd/api` says a database env var is required

Cause:
- `backend/.env.local` is missing the required `KOMPLETEFLOW_DATABASE_*` values, or a valid `KOMPLETEFLOW_DATABASE_URL`.

Fix:

```bash
cd /Users/shibang/Code/personal/KompleteFlow/backend
go run ./cmd/api
```

### I changed mobile `.env.local` but the app still uses old values

Expo inlines `EXPO_PUBLIC_*` variables in the bundle.

Fix:
- reload the app fully
- if needed, restart Expo with a clean cache

```bash
cd /Users/shibang/Code/personal/KompleteFlow/mobile
bunx expo start --clear
```

## 9. Recommended Path

If you just want to get moving:

1. Create a Clerk app and copy the Secret Key and Publishable Key.
2. Provision Postgres.
3. Run the backend migrations.
4. Run the backend and mobile app.
5. Sign up in the app.
6. Create one workspace.

After that:

1. Create the `kompleteflow-attachments` bucket.
2. Configure R2 env vars.
3. Re-run the backend if needed.

That path is the least frustrating way to learn this codebase.
