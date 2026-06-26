-- name: UpsertProjectMembership :exec
insert into project_memberships (
    project_id, user_id, role, created_at, updated_at, invited_by, invited_via
) values ($1, $2, $3, $4, $5, $6, $7)
on conflict (project_id, user_id)
do update set
    role = excluded.role,
    updated_at = excluded.updated_at,
    invited_by = excluded.invited_by,
    invited_via = excluded.invited_via;

-- name: DeleteProjectMembership :exec
delete from project_memberships
where project_id = $1 and user_id = $2;

-- name: GetProjectMembership :one
select project_id, user_id, role, created_at, updated_at, invited_by, invited_via
from project_memberships
where project_id = $1 and user_id = $2;

-- name: ListProjectMembers :many
select project_id, user_id, role, created_at, updated_at, invited_by, invited_via
from project_memberships
where project_id = $1
order by created_at asc;
