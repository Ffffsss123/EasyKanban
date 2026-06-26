package app

import (
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) ListCompanies(userID string) ([]CompanyWithRole, error) {
	var companies []CompanyWithRole
	if err := s.withReadStore(func(s *Service) {
		memberships := s.store.CompaniesForUser(userID)
		companyIDs := make([]string, 0, len(memberships))
		for _, membership := range memberships {
			companyIDs = append(companyIDs, membership.CompanyID)
		}
		companiesByID := s.store.CompaniesByIDs(companyIDs)
		for _, membership := range memberships {
			if company, ok := companiesByID[membership.CompanyID]; ok {
				companies = append(companies, CompanyWithRole{Company: company, Role: membership.Role})
			}
		}
	}); err != nil {
		return nil, err
	}
	return companies, nil
}

func (s *Service) CreateCompany(actorID string, input CreateCompanyInput) (domain.Company, error) {
	name := strings.TrimSpace(input.Name)
	slug := strings.TrimSpace(strings.ToLower(input.Slug))
	if name == "" || slug == "" {
		return domain.Company{}, ErrBadRequest
	}

	var (
		company       domain.Company
		validationErr error
	)
	if err := s.withWriteStore(func(s *Service) {
		if _, exists := s.store.CompanyBySlug(slug); exists {
			validationErr = ErrConflict
			return
		}
		now := s.store.Now()
		company = domain.Company{
			ID:        s.store.NewID("co"),
			Name:      name,
			Slug:      slug,
			CreatedAt: now,
			UpdatedAt: now,
		}
		s.store.CreateCompany(company)
		s.store.SetCompanyMembership(domain.CompanyMembership{
			CompanyID: company.ID,
			UserID:    actorID,
			Role:      domain.CompanyRoleAdmin,
			CreatedAt: now,
			UpdatedAt: now,
		})
	}); err != nil {
		return domain.Company{}, err
	}
	if validationErr != nil {
		return domain.Company{}, validationErr
	}
	return company, nil
}

func (s *Service) CompanyMembers(actorID, companyID string) ([]domain.CompanyMembership, error) {
	var (
		members       []domain.CompanyMembership
		validationErr error
	)
	if err := s.withReadStore(func(s *Service) {
		membership, ok := s.store.CompanyMembership(companyID, actorID)
		if !ok {
			validationErr = ErrForbidden
			return
		}
		if membership.Role != domain.CompanyRoleAdmin {
			validationErr = ErrForbidden
			return
		}
		members = s.enrichCompanyMembershipsLocked(s.store.CompanyMembers(companyID))
	}); err != nil {
		return nil, err
	}
	if validationErr != nil {
		return nil, validationErr
	}
	return members, nil
}
