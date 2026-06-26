package app

import (
	"context"
	"strings"

	"kompleteflow/backend/internal/domain"
)

func (s *Service) ListProjectsForActor(actor Actor, companyID string, archived bool) ([]domain.Project, error) {
	if companyID == "" {
		companyID = actor.ActiveCompanyID
	}
	if err := s.requireActiveCompany(actor, companyID); err != nil {
		return nil, err
	}
	return s.ListProjects(actor.User.ID, companyID, archived)
}

func (s *Service) CreateProjectForActor(ctx context.Context, actor Actor, input CreateProjectInput) (domain.Project, error) {
	if err := s.requireActorCompanyRole(actor, input.CompanyID, domain.CompanyRoleAdmin); err != nil {
		return domain.Project{}, err
	}
	if input.OwnerUserID != nil && strings.TrimSpace(*input.OwnerUserID) != "" && strings.TrimSpace(*input.OwnerUserID) != actor.User.ID {
		membership, err := s.syncCompanyMembershipProjectionByUserID(ctx, input.CompanyID, *input.OwnerUserID)
		if err != nil {
			return domain.Project{}, err
		}
		if membership.UserID == "" {
			return domain.Project{}, ErrBadRequest
		}
	}
	return s.CreateProject(actor.User.ID, input)
}

func (s *Service) UpdateProjectForActor(actor Actor, projectID string, input UpdateProjectInput) (domain.Project, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.Project{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.Project{}, err
	}
	return s.UpdateProject(actor.User.ID, projectID, input)
}

func (s *Service) DeleteProjectForActor(actor Actor, projectID string) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	return s.DeleteProject(actor.User.ID, projectID)
}

func (s *Service) ProjectSnapshotForActor(actor Actor, projectID string) (domain.ProjectSnapshot, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.ProjectSnapshot{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.ProjectSnapshot{}, err
	}
	return s.ProjectSnapshot(actor.User.ID, projectID)
}

func (s *Service) AddProjectMemberForActor(ctx context.Context, actor Actor, projectID string, input ProjectMemberInput) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	membership, err := s.syncCompanyMembershipProjectionByUserID(ctx, project.CompanyID, input.UserID)
	if err != nil {
		return err
	}
	if membership.UserID == "" {
		return ErrBadRequest
	}
	return s.AddProjectMember(actor.User.ID, projectID, input)
}

func (s *Service) UpdateProjectMemberRoleForActor(actor Actor, projectID, userID string, input ProjectMemberRoleInput) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	return s.UpdateProjectMemberRole(actor.User.ID, projectID, userID, input)
}

func (s *Service) CreateProjectInvitationForActor(ctx context.Context, actor Actor, projectID string, input ProjectInvitationInput) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	if input.Role == "" {
		input.Role = domain.ProjectRoleMember
	}
	if !input.Role.Assignable() {
		return ErrBadRequest
	}
	email := strings.TrimSpace(strings.ToLower(input.Email))
	if email == "" {
		return ErrBadRequest
	}

	existingMemberships, err := s.identityProvider.ListOrganizationMembershipsByEmail(ctx, project.CompanyID, email)
	if err != nil {
		return err
	}
	if len(existingMemberships) > 0 {
		if _, err := s.syncOrganizationMembershipProjection(ctx, existingMemberships[0]); err != nil {
			return err
		}
		return s.AddProjectMember(actor.User.ID, projectID, ProjectMemberInput{
			UserID: existingMemberships[0].UserID,
			Role:   input.Role,
		})
	}

	invitation, err := s.identityProvider.CreateOrganizationInvitation(
		ctx,
		project.CompanyID,
		email,
		identityRoleFromCompany(domain.CompanyRoleUser),
		actor.User.ID,
		"",
	)
	if err != nil {
		return err
	}

	if err := s.withWriteStore(func(s *Service) {
		now := s.store.Now()
		s.store.UpsertPendingProjectInvitation(domain.PendingProjectInvitation{
			ID:                       s.store.NewID("pin"),
			CompanyID:                project.CompanyID,
			ProjectID:                project.ID,
			Email:                    email,
			Role:                     input.Role,
			InvitedBy:                actor.User.ID,
			OrganizationInvitationID: new(invitation.ID),
			Status:                   "pending",
			CreatedAt:                now,
			UpdatedAt:                now,
		})
		s.addActivityLocked(project.ID, "", actor.User.ID, "project.invitation.created", map[string]any{
			"email": email,
			"role":  input.Role,
		})
	}); err != nil {
		return err
	}
	s.publishProjectEvent(project.ID, "project.invitation.created", map[string]any{
		"email": email,
		"role":  input.Role,
	})
	s.sendManagedProjectNotification(project.ID, "", nil, actor.User.ID, "access", "project.invitation.created", email, newNotificationDeliveryExclusions())
	return nil
}

func (s *Service) RemoveProjectMemberForActor(actor Actor, projectID, userID string) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	return s.RemoveProjectMember(actor.User.ID, projectID, userID)
}

func (s *Service) StagesForActor(actor Actor, projectID string) ([]domain.Stage, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return nil, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return nil, err
	}
	return s.Stages(actor.User.ID, projectID)
}

func (s *Service) UpdateStagesForActor(actor Actor, projectID string, input UpdateStagesInput) ([]domain.Stage, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return nil, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return nil, err
	}
	return s.UpdateStages(actor.User.ID, projectID, input)
}

func (s *Service) CreateItemForActor(actor Actor, projectID string, input CreateItemInput) (domain.WorkItem, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.WorkItem{}, err
	}
	return s.CreateItem(actor.User.ID, projectID, input)
}

func (s *Service) UpdateItemForActor(actor Actor, projectID, itemID string, input UpdateItemInput) (domain.WorkItem, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.WorkItem{}, err
	}
	return s.UpdateItem(actor.User.ID, projectID, itemID, input)
}

func (s *Service) MoveItemForActor(actor Actor, projectID, itemID string, input MoveItemInput) (domain.WorkItem, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.WorkItem{}, err
	}
	return s.MoveItem(actor.User.ID, projectID, itemID, input)
}

func (s *Service) DuplicateItemForActor(actor Actor, projectID, itemID string) (domain.WorkItem, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.WorkItem{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.WorkItem{}, err
	}
	return s.DuplicateItem(actor.User.ID, projectID, itemID)
}

func (s *Service) DeleteItemForActor(actor Actor, projectID, itemID string) error {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return err
	}
	return s.DeleteItem(actor.User.ID, projectID, itemID)
}

func (s *Service) UploadAttachmentForActor(actor Actor, projectID, itemID string, input UploadAttachmentInput) (domain.AttachmentView, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.AttachmentView{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.AttachmentView{}, err
	}
	return s.UploadAttachment(actor.User.ID, projectID, itemID, input)
}

func (s *Service) DeleteAttachmentForActor(actor Actor, projectID, itemID, attachmentID string) error {
	access, err := s.requireActorProjectAccessContext(actor, projectID)
	if err != nil {
		return err
	}
	if err := s.requireActiveCompany(actor, access.Project.CompanyID); err != nil {
		return err
	}
	return s.deleteAttachmentWithAccess(actor.User.ID, access, itemID, attachmentID)
}

func (s *Service) AddCommentForActor(actor Actor, projectID, itemID string, input CommentInput) (domain.Comment, error) {
	project, _, err := s.requireActorProjectAccess(actor, projectID)
	if err != nil {
		return domain.Comment{}, err
	}
	if err := s.requireActiveCompany(actor, project.CompanyID); err != nil {
		return domain.Comment{}, err
	}
	return s.AddComment(actor.User.ID, projectID, itemID, input)
}
