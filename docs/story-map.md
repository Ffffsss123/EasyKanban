# KompleteFlow Story Map

## Roles
- `company_manager`: manages company projects, members, and reporting.
- `company_member`: participates in one or more projects under a company.
- `project_owner`: manages project membership and configuration.
- `project_member`: manages work items inside assigned projects.
- `external_viewer`: accesses approved token-based shared project views.

## Core Stories

### Authentication And Identity
- As a user, I can sign up and sign in with Clerk using an email address.
  - Acceptance:
    - Email is required and unique.
    - The mobile app uses Clerk for session state.
    - The backend accepts Clerk bearer tokens.
- As a user, I can sign in and choose an active company when I belong to more than one.
  - Acceptance:
    - The API returns all company memberships for the authenticated user.
    - The active company follows the Clerk active organization.

### Company Administration
- As a company manager, I can create projects under the current company.
  - Acceptance:
    - A project requires name, key prefix, and owner.
    - New projects receive default stages automatically.
- As a company manager, I can invite teammates into the current company.
  - Acceptance:
    - A manager invites by email instead of creating a password.
    - A manager can update a user's company role.
    - Audit events are emitted for invitations and role changes.

### Project Membership
- As a project owner, I can invite a member into a project.
  - Acceptance:
    - Only company members can be added to projects.
    - A membership event is recorded in the activity log.
- As a project owner, I can remove a member from a project.
  - Acceptance:
    - Owners cannot remove themselves if they are the last owner.
    - Removed members lose access to project resources immediately.

### Board Configuration
- As a project owner, I can edit the stage configuration.
  - Acceptance:
    - New projects start with `Backlog`, `Todo`, `In Progress`, `Done`.
    - A stage has name, order, and category.
    - Existing items remain valid when stages are reordered.

### Work Item Management
- As a project member, I can create a work item with project-scoped key, title, description, assignee, dates, labels, and attachments.
  - Acceptance:
    - Keys use the project prefix and incrementing sequence.
    - Description stores structured rich text and plain-text summary.
    - Attachments never appear in external shares.
- As a project member, I can move an item between stages from the board or detail screen.
  - Acceptance:
    - Stage changes create activity events.
    - Project subscribers receive a live update event.
- As a project member, I can manually order cards inside a stage.
  - Acceptance:
    - Dragging a card persists its position relative to other cards.
    - Board, list, and external project shares use the same workflow order.
- As a project member, I can comment on an item and review its activity history.
  - Acceptance:
    - Comments store author and timestamp.
    - Activity history is immutable.
- As a project member, I can duplicate an item when recurring work needs the same details.
  - Acceptance:
    - The duplicate receives a new project-scoped key and a copy-prefixed title.
    - Description, assignee, stage, dates, priority, labels, story points, and blocked state are copied.
    - Archived source items duplicate into active work.
- As a project member, I can archive completed or obsolete work without permanently deleting it.
  - Acceptance:
    - Archived items are hidden from active board, report, and external share counts.
    - Archived items can be viewed separately and restored.
- As a project member, I can permanently delete an item when it was created by mistake.
  - Acceptance:
    - Deleting removes the item and its related comments and attachments.
    - Project subscribers receive a live deletion event.

### Views And Reporting
- As a project member, I can switch between board and list views on mobile.
  - Acceptance:
    - Both views use the same underlying project data.
    - Filtering and sorting can be applied consistently.
- As a company manager, I can view cross-project status summaries.
  - Acceptance:
    - Reporting includes item counts by stage, overdue counts, and completion rate.
- As a company manager, I can export a project to Excel.
  - Acceptance:
    - The export includes at least project metadata, stages, and work items.

### External Sharing
- As a project owner or manager, I can create an external read-only project share.
  - Acceptance:
    - Board, list, timeline, and task detail views expose only sanitized project data.
    - Access requires the share token.
    - Comments, attachments, member management, and write actions are omitted.

## Non-Functional Stories
- As a mobile user, I need fast interactions for common board workflows.
  - Acceptance:
    - The app uses optimistic updates for item create and move flows.
- As an operator, I need API documentation and predictable test/build commands.
  - Acceptance:
    - OpenAPI is served from the backend.
    - Swagger UI and Scalar render the same API spec.
    - Backend and mobile test/build commands run successfully in CI and locally.
