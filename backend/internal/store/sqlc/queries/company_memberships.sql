-- name: GetCompanyMembership :one
select company_id, user_id, role, created_at, updated_at
from company_memberships
where company_id = $1 and user_id = $2;

-- name: ListCompanyMembers :many
select company_id, user_id, role, created_at, updated_at
from company_memberships
where company_id = $1
order by created_at asc;
