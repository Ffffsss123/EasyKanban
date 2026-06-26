package app

import "kompleteflow/backend/internal/domain"

func (s *Service) enrichCompanyMembershipsLocked(memberships []domain.CompanyMembership) []domain.CompanyMembership {
	result := make([]domain.CompanyMembership, len(memberships))
	userIDs := make([]string, 0, len(memberships))
	for _, membership := range memberships {
		userIDs = append(userIDs, membership.UserID)
	}
	usersByID := s.store.UsersByIDs(userIDs)
	for index, membership := range memberships {
		enriched := membership
		if user, ok := usersByID[membership.UserID]; ok {
			enriched.Username = &user.Username
			enriched.DisplayName = user.DisplayName
			enriched.Email = optionalStringPointer(user.Email)
			enriched.AvatarURL = user.AvatarURL
		}
		result[index] = enriched
	}
	return result
}

func (context projectAccessContext) CanAdministerProject() bool {
	return context.CompanyRole.CanAdministerCompany() || context.ProjectRole.CanAdministerProject()
}

func (s *Service) enrichProjectMembershipsLocked(actorID string, canManage bool, companyID string, memberships []domain.ProjectMembership) []domain.ProjectMembership {
	result := make([]domain.ProjectMembership, len(memberships))
	userIDs := make([]string, 0, len(memberships))
	permissions := domain.ProjectMemberPermissions(actorID, canManage, memberships)
	companyRolesByUserID := make(map[string]domain.CompanyRole)
	for _, membership := range s.store.CompanyMembers(companyID) {
		companyRolesByUserID[membership.UserID] = membership.Role
	}
	for _, membership := range memberships {
		userIDs = append(userIDs, membership.UserID)
	}
	usersByID := s.store.UsersByIDs(userIDs)
	for index, membership := range memberships {
		enriched := membership
		if user, ok := usersByID[membership.UserID]; ok {
			enriched.Username = &user.Username
			enriched.DisplayName = user.DisplayName
			enriched.Email = optionalStringPointer(user.Email)
			enriched.AvatarURL = user.AvatarURL
		}
		if companyRole, ok := companyRolesByUserID[membership.UserID]; ok {
			companyRoleValue := companyRole
			enriched.CompanyRole = &companyRoleValue
		}
		if permission, ok := permissions[membership.UserID]; ok {
			enriched.CanUpdateRole = permission.CanUpdateRole
			enriched.CanRemove = permission.CanRemove
			enriched.GuardReason = permission.GuardReason
		}
		result[index] = enriched
	}
	return result
}

func (s *Service) projectMembershipMutationError(
	actorID string,
	projectID string,
	userID string,
	canManage bool,
	updatingRole bool,
) error {
	var result error = ErrConflict
	if err := s.withReadStore(func(s *Service) {
		targetMembership, ok := s.store.ProjectMembership(projectID, userID)
		if !ok {
			result = ErrNotFound
			return
		}
		permission := domain.ProjectMemberPermission(actorID, canManage, targetMembership)
		if permission.CanUpdateRole || permission.CanRemove {
			result = nil
			return
		}
		if permission.GuardReason == nil {
			result = ErrConflict
			return
		}
		switch *permission.GuardReason {
		case domain.ProjectMemberGuardReasonSelf, domain.ProjectMemberGuardReasonOwner:
			result = ErrForbidden
		default:
			result = ErrConflict
		}
	}); err != nil {
		return err
	}
	if result == nil {
		if updatingRole {
			return ErrBadRequest
		}
		return ErrConflict
	}
	return result
}
