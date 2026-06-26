alter table work_items
    add column if not exists archived_at timestamptz;
