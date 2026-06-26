alter table work_items
    add column if not exists assignee_display_name text;

alter table work_items
    drop constraint if exists work_items_assignee_display_name_nonempty;

alter table work_items
    add constraint work_items_assignee_display_name_nonempty
    check (assignee_display_name is null or btrim(assignee_display_name) <> '');

alter table work_items
    drop constraint if exists work_items_single_assignee;

alter table work_items
    add constraint work_items_single_assignee
    check (assignee_user_id is null or assignee_display_name is null);
