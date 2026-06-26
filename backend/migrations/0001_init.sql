create table if not exists app_sequences (
    name text primary key,
    value integer not null
);

create table if not exists users (
    id text primary key,
    username text not null default '',
    display_name text,
    email text not null unique,
    avatar_storage_bucket text not null default '',
    avatar_storage_path text not null default '',
    avatar_url text,
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create table if not exists companies (
    id text primary key,
    name text not null,
    slug text not null unique,
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create table if not exists company_memberships (
    company_id text not null references companies(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    role text not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    primary key (company_id, user_id)
);

create index if not exists idx_company_memberships_user_id on company_memberships (user_id, created_at);
create index if not exists idx_company_memberships_company_id on company_memberships (company_id, created_at);

create table if not exists projects (
    id text primary key,
    company_id text not null references companies(id) on delete cascade,
    name text not null,
    key_prefix text not null,
    description text not null default '',
    item_sequence integer not null default 0,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    unique (company_id, key_prefix)
);

create index if not exists idx_projects_company_id on projects (company_id, created_at);

create table if not exists project_memberships (
    project_id text not null references projects(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    role text not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    invited_by text not null references users(id) on delete restrict,
    invited_via text not null,
    primary key (project_id, user_id)
);

create index if not exists idx_project_memberships_user_id on project_memberships (user_id, project_id);
create index if not exists idx_project_memberships_project_id on project_memberships (project_id, created_at);

create table if not exists pending_project_invitations (
    id text primary key,
    company_id text not null references companies(id) on delete cascade,
    project_id text not null references projects(id) on delete cascade,
    email text not null,
    role text not null,
    invited_by text not null references users(id) on delete restrict,
    organization_invitation_id text,
    status text not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    accepted_at timestamptz,
    accepted_user_id text references users(id) on delete set null,
    unique (project_id, email)
);

create index if not exists idx_pending_project_invitations_company_email
    on pending_project_invitations (company_id, lower(email), created_at)
    where status = 'pending';

create table if not exists stages (
    id text primary key,
    project_id text not null references projects(id) on delete cascade,
    name text not null,
    stage_order integer not null,
    category text not null,
    wip_limit integer constraint stages_wip_limit_positive check (wip_limit is null or wip_limit > 0),
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create index if not exists idx_stages_project_id on stages (project_id, stage_order);

create table if not exists work_items (
    id text primary key,
    project_id text not null references projects(id) on delete cascade,
    item_key text not null,
    title text not null,
    description_json text not null default '',
    description_text text not null default '',
    creator_user_id text not null references users(id) on delete restrict,
    assignee_user_id text references users(id) on delete set null,
    stage_id text not null,
    start_time timestamptz,
    end_time timestamptz,
    priority text not null,
    labels text[] not null default '{}'::text[],
    estimate_points integer constraint work_items_estimate_points_positive check (estimate_points is null or estimate_points > 0),
    blocked boolean not null default false,
    blocked_reason text not null default '',
    progress integer not null default 0,
    sort_order integer not null default 0,
    archived_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    unique (project_id, item_key)
);

create index if not exists idx_work_items_project_id on work_items (project_id, created_at);
create index if not exists idx_work_items_stage_id on work_items (project_id, stage_id);
create index if not exists idx_work_items_stage_sort on work_items (project_id, stage_id, sort_order, created_at);

create table if not exists comments (
    id text primary key,
    project_id text not null references projects(id) on delete cascade,
    work_item_id text not null references work_items(id) on delete cascade,
    author_id text not null references users(id) on delete restrict,
    body text not null,
    created_at timestamptz not null
);

create index if not exists idx_comments_project_id on comments (project_id, created_at);

create table if not exists activity_events (
    id text primary key,
    scope text not null default 'project',
    company_id text not null references companies(id) on delete cascade,
    project_id text references projects(id) on delete cascade,
    work_item_id text references work_items(id) on delete set null,
    actor_id text not null references users(id) on delete restrict,
    kind text not null,
    payload jsonb not null default '{}'::jsonb,
    created_at timestamptz not null
);

create index if not exists idx_activity_events_company_id on activity_events (company_id, created_at)
    where scope = 'company';
create index if not exists idx_activity_events_project_id on activity_events (project_id, created_at);

create table if not exists operation_runs (
    id text primary key,
    company_id text not null references companies(id) on delete cascade,
    scope text not null,
    kind text not null,
    status text not null,
    project_id text references projects(id) on delete cascade,
    project_name text,
    actor_id text not null references users(id) on delete restrict,
    recipient_email text,
    format text,
    file_name text,
    subject text,
    project_count integer,
    item_count integer,
    overdue_count integer,
    completion_pct integer,
    error_message text,
    created_at timestamptz not null
);

create index if not exists idx_operation_runs_company_id on operation_runs (company_id, created_at desc);

create table if not exists attachments (
    id text primary key,
    project_id text not null references projects(id) on delete cascade,
    work_item_id text not null references work_items(id) on delete cascade,
    file_name text not null,
    content_type text not null,
    size_bytes bigint not null,
    storage_bucket text not null,
    storage_path text not null,
    public_url text not null default '',
    uploaded_by text not null references users(id) on delete restrict,
    created_at timestamptz not null
);

create index if not exists idx_attachments_project_id on attachments (project_id, created_at);
create index if not exists idx_attachments_work_item_id on attachments (work_item_id, created_at);

create table if not exists notification_preferences (
    user_id text primary key references users(id) on delete cascade,
    email_enabled boolean not null,
    invite_emails boolean not null,
    comment_emails boolean not null,
    attachment_emails boolean not null,
    project_digest_emails boolean not null,
    updated_at timestamptz not null
);

create table if not exists share_grants (
    id text primary key,
    token text not null unique,
    target_type text not null,
    target_id text not null,
    project_id text not null references projects(id) on delete cascade,
    include_description boolean not null default false,
    expires_at timestamptz,
    created_by text not null references users(id) on delete restrict,
    created_at timestamptz not null
);

create index if not exists idx_share_grants_project_id on share_grants (project_id);
