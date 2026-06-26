alter table projects
    add column if not exists archived_at timestamptz;

create index if not exists idx_projects_company_archived
    on projects (company_id, archived_at, created_at);
