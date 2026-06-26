# Engineering Rules

KompleteFlow follows the Twelve-Factor App model where it fits the repo: config comes from environment variables, backing services are attached resources, logs are event streams, and admin work runs as one-off commands under `backend/cmd`.

## Runtime Contracts

- Backend config is decoded once at startup through `backend/internal/config`.
- Production must not use wildcard CORS, file logging, or no-op backing services for Clerk, R2, and Resend.
- Mobile runtime config is explicit. Do not add localhost defaults for API, WebSocket, share, or Clerk values.
- Web runtime config uses only `KOMPLETEFLOW_API_BASE_URL`; do not add public-prefixed aliases.
- Railway backend remains one replica until WebSocket fanout and rate limiting move to shared backing services.

## Code Boundaries

- Keep route registration grouped by capability and keep `httpapi.NewRouter(...)` as the public constructor.
- App services depend on capability ports, not on ad hoc persistence details.
- Keep `useKompleteFlow()` as the mobile screen facade, but place test fixtures and mock clients under `mobile/src/test-utils`.
- Production code must not import test fixtures from `mobile/src/test-utils`.
- Runtime demo fixtures are allowed only under `mobile/src/demo`; they must stay in-memory and must not call live backend, Clerk, R2, or Resend services.
- Generated files, OpenAPI output, lockfiles, and route trees are exempt from handwritten file-size targets.

## Refactor Triggers

- Treat 900 lines as the soft limit for handwritten files.
- When a screen or service crosses the limit, extract pure helpers first, then presentational components, then capability-specific actions.
- Prefer small adapters/facades over direct cross-layer imports.
- Remove compatibility fallbacks when backend, mobile, and web change together in the same clean-break pass.

## Verification

Run the project-wide gate before committing broad changes:

```bash
./scripts/check.sh
```

## Mobile Touch Controls

- `Pressable` icon-only touchables should keep the parent as the hit-test target with `pointerEvents="box-only"`. `TouchableOpacity` shared controls should mark only their visual `icon` prop with `pointerEvents="none"` so custom children remain interactive.
- Native `ScrollView`/`FlatList` containers with text inputs should use `keyboardShouldPersistTaps="handled"` and `keyboardDismissMode="on-drag"` unless the screen has a deliberate reason to keep the keyboard open. Avoid `keyboardShouldPersistTaps="always"` on iOS form surfaces because outside taps will not dismiss the keyboard.
