alter table work_items
    add column if not exists blocked boolean not null default false,
    add column if not exists blocked_reason text not null default '';
