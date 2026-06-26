# KompleteFlow PRD

## Product Goal
KompleteFlow is a mobile-first Kanban system for company-based project delivery. It focuses on fast board operations, clear role boundaries, and safe external progress sharing without exposing sensitive project details.

## Target Users
- Company managers who oversee multiple projects and need status visibility.
- Project owners who configure project membership and workflows.
- Project members who spend most of their time creating, updating, and moving work items on mobile.
- External stakeholders who only need approved progress views.

## Product Principles
- Mobile first: primary workflows must be reachable within a few taps.
- Shared domain model: board, list, timeline, reporting, exports, and shares come from the same work item data.
- Secure by default: external views are token-based, read-only, and sanitized.
- Delivery discipline: user stories, PRD, proposal, TDD, then implementation.

## Functional Requirements

### Identity And Access
- Clerk-based authentication with required email.
- Multi-company membership with active company selection.
- Company roles: `manager`, `member`.
- Project roles: `owner`, `member`.

### Company Workflows
- Create and manage projects.
- Invite teammates by email and manage company roles.
- View aggregate reporting across current-company projects.

### Project Workflows
- Invite and remove project members.
- Configure stages with defaults on project creation.
- Create, edit, duplicate, comment on, assign, move, manually order, hard-delete, archive, and restore work items.
- Support rich descriptions, attachments, labels, priorities, dates, and activity history.

### Views
- Board view for drag-based workflow changes.
- List view for compact scanning and filtering.
- Timeline view for scheduled work.

### External Access
- Project shares expose sanitized board, list, timeline, and task-detail views for active work.
- Shared task detail routes stay under the project share token and omit comments, attachments, member management, and write actions.

### Export
- Excel export for projects, stages, and work items.

## Phase Scope

### Phase 0
- Story map, PRD, architecture proposal, and acceptance criteria.

### Phase 1
- Authentication, active company selection, project CRUD, project membership, stage defaults/configuration, work item CRUD, comments, activity, board/list views, project shares with task detail routes, API docs, and live board events.

### Phase 2
- Filters, search, notification preferences, richer editor support, and collaboration hardening.

### Phase 3
- Reporting depth, Gantt/timeline, Excel export, and cross-project status views.

### Phase 4
- Operational hardening, audit depth, security and performance work, and release automation.

## Success Metrics
- A signed-in user can move an item across stages on mobile in under 10 seconds from project entry.
- A company manager can understand project status from the report screen without opening item details.
- An external viewer can access only approved summary data with no sensitive leakage.

## Risks
- Rich text support in React Native can become unstable if the editor stack is not constrained.
- Real-time collaboration can introduce ordering conflicts when multiple users move the same item.
- External sharing must be sanitized consistently across API and mobile surfaces.

## Open Decisions Fixed By This Repository
- Mobile targets are iOS and Android.
- Expo Router is the navigation shell.
- Bun is the mobile package manager and script runner.
- Collaboration is online-first with live realtime project updates.
- Railway Postgres is the production system of record for persistent backend data.
- Cloudflare R2 is the production attachment store, accessed through backend-managed uploads and public attachment URLs.
