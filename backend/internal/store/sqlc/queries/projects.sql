-- name: CreateProject :exec
insert into projects (
    id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
) values ($1, $2, $3, $4, $5, 0, $6, $7, $8);

-- name: GetProject :one
select id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
from projects
where id = $1;

-- name: ListProjectsByIDs :many
select id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
from projects
where id = any($1::text[]);

-- name: ListProjectsByCompany :many
select id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
from projects
where company_id = $1
    and archived_at is null
order by created_at asc;

-- name: ListArchivedProjectsByCompany :many
select id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at
from projects
where company_id = $1
    and archived_at is not null
order by archived_at desc, created_at asc;

-- name: UpdateProjectName :one
update projects
set name = $2,
    updated_at = $3
where id = $1
returning id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at;

-- name: SetProjectArchivedAt :one
update projects
set archived_at = $2,
    updated_at = $3
where id = $1
returning id, company_id, name, key_prefix, description, item_sequence, archived_at, created_at, updated_at;

-- name: DeleteProject :execrows
delete from projects
where id = $1;
