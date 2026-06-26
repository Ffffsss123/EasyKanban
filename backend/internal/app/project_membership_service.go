package app

import "kompleteflow/backend/internal/domain"

func (s *Service) AddProjectMember(actorID, projectID string, input ProjectMemberInput) error {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return err
	}
	if input.Role == "" {
		input.Role = domain.ProjectRoleMember
	}
	if !input.Role.Assignable() {
		return ErrBadRequest
	}
	if !access.CanAdministerProject() {
		return ErrForbidden
	}

	var (
		updated          bool
		created          bool
		validCompanyUser bool
		updatedEvent     string
		updatedPayload   map[string]any
	)
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.CompanyMembership(access.Project.CompanyID, input.UserID); !ok {
			return
		}
		validCompanyUser = true
		now := s.store.Now()
		membership, exists := s.store.ProjectMembership(access.Project.ID, input.UserID)
		if exists {
			permission := domain.ProjectMemberPermission(actorID, access.CanAdministerProject(), membership)
			if !permission.CanUpdateRole && !permission.CanRemove {
				return
			}
		}
		if exists && membership.Role == input.Role {
			updated = true
			return
		}
		createdAt := now
		if exists {
			createdAt = membership.CreatedAt
		}
		s.store.SetProjectMembership(domain.ProjectMembership{
			ProjectID:  access.Project.ID,
			UserID:     input.UserID,
			Role:       input.Role,
			CreatedAt:  createdAt,
			UpdatedAt:  now,
			InvitedBy:  actorID,
			InvitedVia: "project",
		})
		created = !exists
		updatedEvent = "project.member.added"
		updatedPayload = map[string]any{
			"user_id": input.UserID,
			"role":    input.Role,
		}
		if exists {
			updatedEvent = "project.member.role.updated"
		}
		s.addActivityLocked(access.Project.ID, "", actorID, updatedEvent, updatedPayload)
		updated = true
	}); err != nil {
		return err
	}
	if !validCompanyUser {
		return ErrBadRequest
	}
	if !updated {
		return s.projectMembershipMutationError(actorID, projectID, input.UserID, access.CanAdministerProject(), true)
	}
	if updatedEvent != "" {
		s.publishProjectEvent(access.Project.ID, updatedEvent, updatedPayload)
	}
	if created {
		s.sendProjectInviteNotification(access.Project, input.UserID, input.Role)
	}
	if updatedEvent != "" {
		s.sendManagedProjectNotification(access.Project.ID, "", nil, actorID, "access", updatedEvent, "", newNotificationDeliveryExclusions())
	}
	return nil
}

func (s *Service) UpdateProjectMemberRole(actorID, projectID, userID string, input ProjectMemberRoleInput) error {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return err
	}
	if input.Role == "" {
		input.Role = domain.ProjectRoleMember
	}
	if !input.Role.Assignable() {
		return ErrBadRequest
	}
	if !access.CanAdministerProject() {
		return ErrForbidden
	}

	var updated bool
	if err := s.withWriteStore(func(s *Service) {
		member, ok := s.store.ProjectMembership(projectID, userID)
		if !ok {
			return
		}
		if member.Role == input.Role {
			updated = true
			return
		}
		permission := domain.ProjectMemberPermission(actorID, access.CanAdministerProject(), member)
		if !permission.CanUpdateRole {
			return
		}
		now := s.store.Now()
		s.store.SetProjectMembership(domain.ProjectMembership{
			ProjectID:  member.ProjectID,
			UserID:     member.UserID,
			Role:       input.Role,
			CreatedAt:  member.CreatedAt,
			UpdatedAt:  now,
			InvitedBy:  actorID,
			InvitedVia: "project_role_update",
		})
		s.addActivityLocked(projectID, "", actorID, "project.member.role.updated", map[string]any{
			"user_id": userID,
			"role":    input.Role,
		})
		updated = true
	}); err != nil {
		return err
	}
	if !updated {
		return s.projectMembershipMutationError(actorID, projectID, userID, access.CanAdministerProject(), true)
	}
	s.publishProjectEvent(projectID, "project.member.role.updated", map[string]any{
		"user_id": userID,
		"role":    input.Role,
	})
	s.sendManagedProjectNotification(projectID, "", nil, actorID, "access", "project.member.role.updated", "", newNotificationDeliveryExclusions())
	return nil
}

func (s *Service) RemoveProjectMember(actorID, projectID, userID string) error {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return err
	}
	if !access.CanAdministerProject() {
		return ErrForbidden
	}

	var removed bool
	if err := s.withWriteStore(func(s *Service) {
		member, ok := s.store.ProjectMembership(projectID, userID)
		if !ok {
			return
		}
		permission := domain.ProjectMemberPermission(actorID, access.CanAdministerProject(), member)
		if !permission.CanRemove {
			return
		}
		s.store.DeleteProjectMembership(projectID, userID)
		s.addActivityLocked(projectID, "", actorID, "project.member.removed", map[string]any{
			"user_id": userID,
		})
		removed = true
	}); err != nil {
		return err
	}
	if !removed {
		return s.projectMembershipMutationError(actorID, projectID, userID, access.CanAdministerProject(), false)
	}
	s.publishProjectEvent(projectID, "project.member.removed", map[string]any{
		"user_id": userID,
	})
	s.sendManagedProjectNotification(projectID, "", nil, actorID, "access", "project.member.removed", "", newNotificationDeliveryExclusions())
	return nil
}
