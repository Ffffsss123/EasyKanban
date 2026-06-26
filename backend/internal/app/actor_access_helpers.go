package app

import (
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) requireActiveCompany(actor Actor, companyID string) error {
	if strings.TrimSpace(companyID) == "" {
		return ErrBadRequest
	}
	if strings.TrimSpace(actor.ActiveCompanyID) == "" || actor.ActiveCompanyID != companyID {
		return ErrForbidden
	}
	return nil
}

func (s *Service) requireActorCompanyRole(actor Actor, companyID string, role domain.CompanyRole) error {
	if err := s.requireActiveCompany(actor, companyID); err != nil {
		return err
	}
	if actor.ActiveCompanyRole != role {
		return ErrForbidden
	}
	return nil
}

func (s *Service) requireActorProjectAccessContext(actor Actor, projectID string) (projectAccessContext, error) {
	context, err := s.requireProjectAccessContext(actor.User.ID, projectID)
	if err != nil {
		return projectAccessContext{}, err
	}
	if err := s.requireActiveCompany(actor, context.Project.CompanyID); err != nil {
		return projectAccessContext{}, err
	}
	if actor.ActiveCompanyRole != "" {
		context.CompanyRole = actor.ActiveCompanyRole
	}
	return context, nil
}

func (s *Service) requireActorProjectAccess(actor Actor, projectID string) (domain.Project, domain.ProjectRole, error) {
	context, err := s.requireActorProjectAccessContext(actor, projectID)
	if err != nil {
		return domain.Project{}, "", err
	}
	return context.Project, context.ProjectRole, nil
}

func (s *Service) companyProjectsByID(companyID string, projectIDs []string) ([]domain.Project, error) {
	if len(projectIDs) == 0 {
		return nil, nil
	}
	projects := make([]domain.Project, 0, len(projectIDs))
	seen := map[string]struct{}{}
	if err := s.withReadStore(func(s *Service) {
		for _, projectID := range projectIDs {
			projectID = strings.TrimSpace(projectID)
			if projectID == "" {
				continue
			}
			if _, ok := seen[projectID]; ok {
				continue
			}
			seen[projectID] = struct{}{}
			project, ok := s.store.Project(projectID)
			if !ok || project.CompanyID != companyID {
				projects = nil
				return
			}
			projects = append(projects, project)
		}
	}); err != nil {
		return nil, err
	}
	if len(seen) != len(projects) {
		return nil, ErrBadRequest
	}
	return projects, nil
}

func (s *Service) companyAdminCount(companyID string) int {
	count := 0
	_ = s.withReadStore(func(s *Service) {
		count = s.companyAdminCountLocked(companyID)
	})
	return count
}
