-- name: DeleteStagesByProject :exec
delete from stages
where project_id = $1;

-- name: CreateStage :exec
insert into stages (
    id, project_id, name, stage_order, category, wip_limit, created_at, updated_at
) values ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: GetStage :one
select id, project_id, name, stage_order, category, wip_limit, created_at, updated_at
from stages
where project_id = $1 and id = $2;

-- name: ListStagesByProject :many
select id, project_id, name, stage_order, category, wip_limit, created_at, updated_at
from stages
where project_id = $1
order by stage_order asc, created_at asc;

-- name: ListStagesByProjectIDs :many
select id, project_id, name, stage_order, category, wip_limit, created_at, updated_at
from stages
where project_id = any($1::text[])
order by project_id, stage_order asc, created_at asc;
