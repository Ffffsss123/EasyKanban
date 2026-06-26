alter table notification_preferences
    add column if not exists stage_change_emails boolean not null default true,
    add column if not exists push_enabled boolean not null default false,
    add column if not exists invite_push boolean not null default true,
    add column if not exists assignment_push boolean not null default true,
    add column if not exists comment_push boolean not null default true,
    add column if not exists attachment_push boolean not null default true,
    add column if not exists stage_change_push boolean not null default true;

create table if not exists notification_push_tokens (
    token text primary key,
    user_id text not null references users(id) on delete cascade,
    platform text not null default '',
    enabled boolean not null default true,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    last_seen_at timestamptz not null
);

create index if not exists idx_notification_push_tokens_user_enabled
    on notification_push_tokens (user_id, enabled, updated_at desc);
