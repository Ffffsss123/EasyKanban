package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/store/sqlcdb"
)

func (s *PostgresStore) CreateCompany(company domain.Company) {
	s.mustExec(
		`insert into companies (id, name, slug, created_at, updated_at)
		values ($1, $2, $3, $4, $5)
		on conflict (id)
		do update set
			name = excluded.name,
			slug = excluded.slug,
			updated_at = excluded.updated_at`,
		company.ID,
		company.Name,
		company.Slug,
		company.CreatedAt,
		company.UpdatedAt,
	)
}

func (s *PostgresStore) Company(id string) (domain.Company, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select id, name, slug, created_at, updated_at
		from companies
		where id = $1`,
		id,
	)
	var company domain.Company
	if !s.tryScanRow(row, &company.ID, &company.Name, &company.Slug, &company.CreatedAt, &company.UpdatedAt) {
		return domain.Company{}, false
	}
	return company, true
}

func (s *PostgresStore) CompanyBySlug(slug string) (domain.Company, bool) {
	row := s.runner().QueryRow(
		context.Background(),
		`select id, name, slug, created_at, updated_at
		from companies
		where slug = $1`,
		slug,
	)
	var company domain.Company
	if !s.tryScanRow(row, &company.ID, &company.Name, &company.Slug, &company.CreatedAt, &company.UpdatedAt) {
		return domain.Company{}, false
	}
	return company, true
}

func (s *PostgresStore) CompaniesByIDs(ids []string) map[string]domain.Company {
	companies := make(map[string]domain.Company, len(ids))
	uniqueIDs := uniqueStrings(ids)
	if len(uniqueIDs) == 0 {
		return companies
	}

	rows := s.mustQuery(
		`select id, name, slug, created_at, updated_at
		from companies
		where id = any($1)`,
		uniqueIDs,
	)
	defer rows.Close()

	for rows.Next() {
		var company domain.Company
		s.mustScanRow(rows, &company.ID, &company.Name, &company.Slug, &company.CreatedAt, &company.UpdatedAt)
		companies[company.ID] = company
	}
	s.mustRows(rows)
	return companies
}

func (s *PostgresStore) CompaniesForUser(userID string) []domain.CompanyMembership {
	rows := s.mustQuery(
		`select company_id, user_id, role, created_at, updated_at
		from company_memberships
		where user_id = $1
		order by created_at asc`,
		userID,
	)
	defer rows.Close()

	var memberships []domain.CompanyMembership
	for rows.Next() {
		var membership domain.CompanyMembership
		s.mustScanRow(rows, &membership.CompanyID, &membership.UserID, &membership.Role, &membership.CreatedAt, &membership.UpdatedAt)
		memberships = append(memberships, membership)
	}
	s.mustRows(rows)
	return memberships
}

func (s *PostgresStore) SetCompanyMembership(membership domain.CompanyMembership) {
	s.mustExec(
		`insert into company_memberships (company_id, user_id, role, created_at, updated_at)
		values ($1, $2, $3, $4, $5)
		on conflict (company_id, user_id)
		do update set role = excluded.role, updated_at = excluded.updated_at`,
		membership.CompanyID,
		membership.UserID,
		membership.Role,
		membership.CreatedAt,
		membership.UpdatedAt,
	)
}

func (s *PostgresStore) ReplaceUserCompanyMemberships(userID string, memberships []domain.CompanyMembership) {
	companyIDs := make([]string, 0, len(memberships))
	for _, membership := range memberships {
		companyIDs = append(companyIDs, membership.CompanyID)
	}
	companyIDs = uniqueStrings(companyIDs)
	if len(companyIDs) == 0 {
		s.mustExec(`delete from company_memberships where user_id = $1`, userID)
	} else {
		s.mustExec(
			`delete from company_memberships
			where user_id = $1 and not (company_id = any($2))`,
			userID,
			companyIDs,
		)
	}
	for _, membership := range memberships {
		s.SetCompanyMembership(membership)
	}
}

func (s *PostgresStore) ReplaceCompanyMemberships(companyID string, memberships []domain.CompanyMembership) {
	userIDs := make([]string, 0, len(memberships))
	for _, membership := range memberships {
		userIDs = append(userIDs, membership.UserID)
	}
	userIDs = uniqueStrings(userIDs)
	if len(userIDs) == 0 {
		s.mustExec(`delete from company_memberships where company_id = $1`, companyID)
	} else {
		s.mustExec(
			`delete from company_memberships
			where company_id = $1 and not (user_id = any($2))`,
			companyID,
			userIDs,
		)
	}
	for _, membership := range memberships {
		s.SetCompanyMembership(membership)
	}
}

func (s *PostgresStore) CompanyMembership(companyID, userID string) (domain.CompanyMembership, bool) {
	membership, err := s.queries().GetCompanyMembership(context.Background(), sqlcdb.GetCompanyMembershipParams{
		CompanyID: companyID,
		UserID:    userID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.CompanyMembership{}, false
	}
	s.mustSQLC(err)
	return domainCompanyMembershipFromSQLC(membership), true
}

func (s *PostgresStore) CompanyMembers(companyID string) []domain.CompanyMembership {
	memberships, err := s.queries().ListCompanyMembers(context.Background(), companyID)
	s.mustSQLC(err)
	result := make([]domain.CompanyMembership, 0, len(memberships))
	for _, membership := range memberships {
		result = append(result, domainCompanyMembershipFromSQLC(membership))
	}
	return result
}

func domainCompanyMembershipFromSQLC(membership sqlcdb.CompanyMembership) domain.CompanyMembership {
	return domain.CompanyMembership{
		CompanyID: membership.CompanyID,
		UserID:    membership.UserID,
		Role:      domain.CompanyRole(membership.Role),
		CreatedAt: membership.CreatedAt.Time,
		UpdatedAt: membership.UpdatedAt.Time,
	}
}
