alter table stages
    add column if not exists wip_limit integer;

alter table stages
    drop constraint if exists stages_wip_limit_positive;

alter table stages
    add constraint stages_wip_limit_positive
    check (wip_limit is null or wip_limit > 0);
