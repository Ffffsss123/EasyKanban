alter table work_items
    add column if not exists sort_order integer not null default 0;

with ranked as (
    select
        id,
        row_number() over (
            partition by project_id, stage_id
            order by created_at asc, id asc
        ) as item_rank
    from work_items
)
update work_items
set sort_order = ranked.item_rank * 1024
from ranked
where work_items.id = ranked.id
    and work_items.sort_order = 0;

create index if not exists idx_work_items_stage_sort
    on work_items (project_id, stage_id, sort_order, created_at);
