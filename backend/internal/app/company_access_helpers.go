package app

import "kompleteflow/backend/internal/domain"

func (s *Service) requireCompanyMembership(userID, companyID string) (domain.CompanyMembership, error) {
	var membership domain.CompanyMembership
	if err := s.withReadStore(func(s *Service) {
		membership, _ = s.store.CompanyMembership(companyID, userID)
	}); err != nil {
		return domain.CompanyMembership{}, err
	}
	if membership.UserID == "" {
		return domain.CompanyMembership{}, ErrForbidden
	}
	return membership, nil
}

func (s *Service) requireCompanyRole(userID, companyID string, role domain.CompanyRole) error {
	membership, err := s.requireCompanyMembership(userID, companyID)
	if err != nil {
		return err
	}
	if membership.Role != role {
		return ErrForbidden
	}
	return nil
}

func (s *Service) visibleProjectsForCompany(userID, companyID string, archived bool) ([]domain.Project, domain.CompanyMembership, error) {
	var (
		membership domain.CompanyMembership
		projects   []domain.Project
	)
	if err := s.withReadStore(func(s *Service) {
		membership, _ = s.store.CompanyMembership(companyID, userID)
		if membership.UserID == "" {
			return
		}

		if membership.Role.CanAdministerCompany() {
			if archived {
				projects = s.store.ArchivedProjectsByCompany(companyID)
			} else {
				projects = s.store.ProjectsByCompany(companyID)
			}
			s.assignProjectViewerRolesLocked(projects, userID)
			return
		}

		if archived {
			projects = s.store.ArchivedProjectsByCompanyForUser(companyID, userID)
		} else {
			projects = s.store.ProjectsByCompanyForUser(companyID, userID)
		}
		s.assignProjectViewerRolesLocked(projects, userID)
	}); err != nil {
		return nil, domain.CompanyMembership{}, err
	}
	if membership.UserID == "" {
		return nil, domain.CompanyMembership{}, ErrForbidden
	}
	return projects, membership, nil
}

func (s *Service) assignProjectViewerRolesLocked(projects []domain.Project, userID string) {
	for index := range projects {
		if membership, ok := s.store.ProjectMembership(projects[index].ID, userID); ok {
			role := membership.Role
			projects[index].ViewerRole = &role
		}
	}
}

func (s *Service) requireProjectAccessContext(userID, projectID string) (projectAccessContext, error) {
	var context projectAccessContext
	if err := s.withReadStore(func(s *Service) {
		context.Project, _ = s.store.Project(projectID)
		if context.Project.ID == "" {
			return
		}
		if membership, ok := s.store.ProjectMembership(projectID, userID); ok {
			context.ProjectRole = membership.Role
		}
		if membership, ok := s.store.CompanyMembership(context.Project.CompanyID, userID); ok {
			context.CompanyRole = membership.Role
		}
	}); err != nil {
		return projectAccessContext{}, err
	}
	if context.Project.ID == "" {
		return projectAccessContext{}, ErrNotFound
	}
	if context.ProjectRole == "" && !context.CompanyRole.CanAdministerCompany() {
		return projectAccessContext{}, ErrForbidden
	}
	return context, nil
}

func (s *Service) requireProjectAccess(userID, projectID string) (domain.Project, domain.ProjectRole, error) {
	context, err := s.requireProjectAccessContext(userID, projectID)
	if err != nil {
		return domain.Project{}, "", err
	}
	return context.Project, context.ProjectRole, nil
}
