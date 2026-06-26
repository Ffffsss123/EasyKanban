package store

import (
	"context"

	"kompleteflow/backend/internal/domain"
)

func (s *PostgresStore) AddShare(grant domain.ShareGrant) {
	s.mustExec(
		`insert into share_grants (
			id, token, target_type, target_id, project_id, include_description, expires_at, created_by, created_at
		) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		grant.ID,
		grant.Token,
		grant.TargetType,
		grant.TargetID,
		grant.ProjectID,
		grant.IncludeDescription,
		grant.ExpiresAt,
		grant.CreatedBy,
		grant.CreatedAt,
	)
}

func (s *PostgresStore) ProjectShares(companyID, createdBy string) []domain.ShareGrant {
	rows := s.mustQuery(
		`select sg.id, sg.token, sg.target_type, sg.target_id, sg.project_id, sg.include_description, sg.expires_at, sg.created_by, sg.created_at
		from share_grants sg
		inner join projects p on p.id = sg.project_id
		where p.company_id = $1
			and sg.created_by = $2
			and sg.target_type = 'project'
		order by sg.created_at desc, sg.id desc`,
		companyID,
		createdBy,
	)
	defer rows.Close()

	grants := make([]domain.ShareGrant, 0)
	for rows.Next() {
		var grant domain.ShareGrant
		s.mustScanRow(rows, &grant.ID, &grant.Token, &grant.TargetType, &grant.TargetID, &grant.ProjectID, &grant.IncludeDescription, &grant.ExpiresAt, &grant.CreatedBy, &grant.CreatedAt)
		grants = append(grants, grant)
	}
	s.mustRows(rows)
	return grants
}

func (s *PostgresStore) ShareByID(shareID string) (domain.ShareGrant, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select id, token, target_type, target_id, project_id, include_description, expires_at, created_by, created_at
		from share_grants
		where id = $1`,
		shareID,
	)
	var grant domain.ShareGrant
	if !s.tryScanRow(row, &grant.ID, &grant.Token, &grant.TargetType, &grant.TargetID, &grant.ProjectID, &grant.IncludeDescription, &grant.ExpiresAt, &grant.CreatedBy, &grant.CreatedAt) {
		return domain.ShareGrant{}, false
	}
	return grant, true
}

func (s *PostgresStore) Share(token string) (domain.ShareGrant, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select id, token, target_type, target_id, project_id, include_description, expires_at, created_by, created_at
		from share_grants
		where token = $1`,
		token,
	)
	var grant domain.ShareGrant
	if !s.tryScanRow(row, &grant.ID, &grant.Token, &grant.TargetType, &grant.TargetID, &grant.ProjectID, &grant.IncludeDescription, &grant.ExpiresAt, &grant.CreatedBy, &grant.CreatedAt) {
		return domain.ShareGrant{}, false
	}
	return grant, true
}

func (s *PostgresStore) DeleteShare(shareID string) bool {
	commandTag, err := s.runner().Exec(
		context.Background(),
		`delete from share_grants where id = $1`,
		shareID,
	)
	if err != nil {
		panic(storeFailure{err: err})
	}
	return commandTag.RowsAffected() > 0
}
