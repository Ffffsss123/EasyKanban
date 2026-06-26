-- name: CreateActivityEvent :exec
insert into activity_events (
    id, scope, company_id, project_id, work_item_id, actor_id, kind, payload, created_at
) values ($1, $2, $3, $4, $5, $6, $7, $8, $9);
