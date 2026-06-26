# KompleteFlow Architecture Proposal

## Overview
The repository is split into:
- `backend/`: Go 1.26.2, Gin APIs, OpenAPI docs, WebSocket project events, Excel export, and core application services.
- `mobile/`: Expo Router application managed with Bun, using NativeWind for styling.
- `docs/`: product and architecture artifacts.

## Backend Design
- Transport: Gin routes plus WebSocket endpoint.
- Application layer: authorization-aware use cases for identity sync, companies, projects, items, shares, reports, and exports.
- Domain layer: role rules, stage defaults, key generation, and share sanitization.
- Persistence boundary: repository interfaces behind the application layer.
- Implementation:
  - `postgres`: Railway-ready Postgres adapter using `pgxpool`, placeholder env config, and SQL migrations under `backend/migrations/`.
- Binary attachment storage uses Cloudflare R2 behind a backend-managed upload endpoint so mobile clients never need privileged storage credentials.
- Activity history is stored with explicit company and project scope so company-level admin and delivery events persist correctly in Postgres-backed environments.
- Export and digest execution history is stored as persisted operation runs instead of being reconstructed from audit payloads.
- The deployed backend builds its pg connection string from explicit host, port, database, user, password, and `sslmode` settings.
- Clerk is the identity provider. Backend configuration requires `CLERK_SECRET_KEY`.

## Mobile Design
- Expo Router route groups for auth, company selection, projects, reports, and project details.
- State is organized around a repository abstraction so screens can start with demo data and move to live APIs without rewriting UI flows.
- NativeWind drives spacing, color, typography, and layout primitives.
- The board and list screens consume the same typed project model.
- Clerk Expo provides the mobile session and active organization context.

## API Documentation
- The backend serves a versioned OpenAPI document.
- Swagger UI and Scalar are mounted against the same spec URL.
- Mobile API types are generated from the backend OpenAPI document.
- Request throttling is configured at the API edge with placeholder env values so auth, share, and authorized routes can be rate-limited in production without code changes.

## Initial Data Model
- `User`: Clerk user id, username, email, profile fields, timestamps.
- `Company`: id, name, slug.
- `CompanyMembership`: user id, company id, role.
- `Project`: id, company id, key prefix, name, description, owner ids.
- `ProjectMembership`: project id, user id, role.
- `Stage`: id, project id, name, order, category.
- `WorkItem`: id, project id, key, title, description json, description text, creator id, assignee id, stage id, start time, end time, priority, labels, blocked state, story points, progress, persisted sort order, archived timestamp. Duplicate operations create a new active item and copy the editable Kanban fields from the source.
- `Attachment`: id, work item id, name, content type, size, storage bucket, storage path, uploader, timestamp.
- `Comment`: id, work item id, author id, body.
- `ActivityEvent`: id, scope, company id, optional project id, work item id, actor id, kind, payload, timestamp.
- `ShareGrant`: id, project target, token, description-visibility flag, expiry, created by.
- `OperationRun`: id, company id, scope, kind, status, actor id, optional project id, optional recipient, optional export metadata, optional delivery metrics, timestamp.

## Security Rules
- Company managers can manage all projects and company memberships in their active company.
- Project owners can manage project membership and stage configuration.
- Project members can manage work items and create project share links, but not company or project access.
- Share access requires a valid token and returns sanitized read-only DTOs.
- External APIs always return sanitized DTOs, never internal models.

## Testing Strategy
- Backend:
  - domain rule tests
  - HTTP tests with `httptest`
  - WebSocket event tests
  - export tests
- Mobile:
  - screen and hook tests with Jest and React Native Testing Library
  - route-level tests for Clerk-backed auth and project navigation

## Implementation Notes
- Phase 1 favors delivery speed and correctness over full infrastructure depth.
- Railway is the production database target for persistent backend state.
- Backend tests use isolated Postgres schemas.
- The repo ships placeholder env files for both backend and mobile so real credentials stay out of source control.
