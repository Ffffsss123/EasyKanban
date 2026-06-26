alter table notification_preferences
    add column if not exists assignment_emails boolean not null default true;
