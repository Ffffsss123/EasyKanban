alter table work_items
    add column if not exists estimate_points integer;

alter table work_items
    drop constraint if exists work_items_estimate_points_positive;

alter table work_items
    add constraint work_items_estimate_points_positive
    check (estimate_points is null or estimate_points > 0);
