package app

import (
	"context"
	"strings"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/ws"
)

func (s *Service) ListProjects(actorID, companyID string, archived bool) ([]domain.Project, error) {
	projects, _, err := s.visibleProjectsForCompany(actorID, companyID, archived)
	if err != nil {
		return nil, err
	}
	return projects, nil
}

func (s *Service) CreateProject(actorID string, input CreateProjectInput) (domain.Project, error) {
	if err := s.requireCompanyRole(actorID, input.CompanyID, domain.CompanyRoleAdmin); err != nil {
		return domain.Project{}, err
	}
	name := strings.TrimSpace(input.Name)
	keyPrefix := domain.NormalizeKeyPrefix(input.KeyPrefix)
	if name == "" || keyPrefix == "" {
		return domain.Project{}, ErrBadRequest
	}
	ownerUserID := actorID
	if input.OwnerUserID != nil && *input.OwnerUserID != "" {
		ownerUserID = *input.OwnerUserID
	}

	var (
		project       domain.Project
		validationErr error
	)
	if err := s.withWriteStore(func(s *Service) {
		if _, ok := s.store.CompanyMembership(input.CompanyID, ownerUserID); !ok {
			validationErr = ErrBadRequest
			return
		}
		if _, ok := s.store.ProjectByCompanyKeyPrefix(input.CompanyID, keyPrefix); ok {
			validationErr = ErrConflict
			return
		}
		now := s.store.Now()
		project = domain.Project{
			ID:          s.store.NewID("prj"),
			CompanyID:   input.CompanyID,
			Name:        name,
			KeyPrefix:   keyPrefix,
			Description: strings.TrimSpace(input.Description),
			CreatedAt:   now,
			UpdatedAt:   now,
		}
		s.store.CreateProject(project)
		s.store.SetStages(project.ID, domain.DefaultStages(project.ID, now))
		s.store.SetProjectMembership(domain.ProjectMembership{
			ProjectID:  project.ID,
			UserID:     ownerUserID,
			Role:       domain.ProjectRoleOwner,
			CreatedAt:  now,
			UpdatedAt:  now,
			InvitedBy:  actorID,
			InvitedVia: "company_admin",
		})
		s.addActivityLocked(project.ID, "", actorID, "project.created", map[string]any{
			"project_id":    project.ID,
			"name":          project.Name,
			"owner_user_id": ownerUserID,
		})
	}); err != nil {
		if isUniqueViolation(err) {
			return domain.Project{}, ErrConflict
		}
		return domain.Project{}, err
	}
	if validationErr != nil {
		return domain.Project{}, validationErr
	}
	if ownerUserID != actorID {
		s.sendProjectInviteNotification(project, ownerUserID, domain.ProjectRoleOwner)
	}
	s.sendManagedProjectNotification(project.ID, "", nil, actorID, "settings", "project.created", project.Name, newNotificationDeliveryExclusions())
	return project, nil
}

func (s *Service) UpdateProject(actorID, projectID string, input UpdateProjectInput) (domain.Project, error) {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return domain.Project{}, err
	}
	if !access.CanAdministerProject() {
		return domain.Project{}, ErrForbidden
	}
	if !input.Name.Set && !input.Archived.Set {
		return access.Project, nil
	}

	var (
		project                  = access.Project
		validationErr            error
		settingsNotificationKind string
	)
	if err := s.withWriteStore(func(s *Service) {
		existing, ok := s.store.Project(projectID)
		if !ok {
			validationErr = ErrNotFound
			return
		}
		now := s.store.Now()
		project = existing

		if input.Name.Set {
			if input.Name.Value == nil {
				validationErr = ErrBadRequest
				return
			}
			name := strings.TrimSpace(*input.Name.Value)
			if name == "" {
				validationErr = ErrBadRequest
				return
			}
			if name != project.Name {
				updated, ok := s.store.UpdateProjectName(projectID, name, now)
				if !ok {
					validationErr = ErrNotFound
					return
				}
				project = updated
				s.addActivityLocked(projectID, "", actorID, "project.renamed", map[string]any{
					"name": name,
				})
				settingsNotificationKind = "project.renamed"
			}
		}

		if input.Archived.Set {
			archive := input.Archived.Value != nil && *input.Archived.Value
			var archivedAt *time.Time
			if archive {
				archivedAt = &now
			}
			if (project.ArchivedAt == nil) != (archivedAt == nil) {
				updated, ok := s.store.SetProjectArchivedAt(projectID, archivedAt, now)
				if !ok {
					validationErr = ErrNotFound
					return
				}
				project = updated
				eventKind := "project.restored"
				if archive {
					eventKind = "project.archived"
				}
				s.addActivityLocked(projectID, "", actorID, eventKind, map[string]any{
					"project_id": projectID,
				})
				settingsNotificationKind = eventKind
			}
		}
	}); err != nil {
		return domain.Project{}, err
	}
	if validationErr != nil {
		return domain.Project{}, validationErr
	}
	s.publishProjectEvent(projectID, "project.updated", project)
	if settingsNotificationKind != "" {
		s.sendManagedProjectNotification(projectID, "", nil, actorID, "settings", settingsNotificationKind, project.Name, newNotificationDeliveryExclusions())
	}
	return project, nil
}

func (s *Service) DeleteProject(actorID, projectID string) error {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return err
	}
	if !access.CompanyRole.CanAdministerCompany() && access.ProjectRole != domain.ProjectRoleOwner {
		return ErrForbidden
	}

	var (
		attachments []domain.Attachment
		found       bool
	)
	if err := s.withReadStore(func(s *Service) {
		if _, ok := s.store.Project(projectID); !ok {
			return
		}
		found = true
		attachments = s.store.Attachments(projectID)
	}); err != nil {
		return err
	}
	if !found {
		return ErrNotFound
	}
	if err := s.deleteAttachmentBlobs(attachments); err != nil {
		return err
	}

	deleted := false
	if err := s.withWriteStore(func(s *Service) {
		deleted = s.store.DeleteProject(projectID)
	}); err != nil {
		return err
	}
	if !deleted {
		return ErrNotFound
	}
	s.publishProjectEvent(projectID, "project.deleted", map[string]string{
		"project_id": projectID,
	})
	return nil
}

func (s *Service) ProjectSnapshot(actorID, projectID string) (domain.ProjectSnapshot, error) {
	access, err := s.requireProjectAccessContext(actorID, projectID)
	if err != nil {
		return domain.ProjectSnapshot{}, err
	}

	var snapshot domain.ProjectSnapshot
	if err := s.withReadStore(func(s *Service) {
		stages := s.store.Stages(projectID)
		items := domain.NormalizeWorkItemProgress(stages, s.store.Items(projectID))
		snapshot = domain.ProjectSnapshot{
			Project:        access.Project,
			Members:        s.enrichProjectMembershipsLocked(actorID, access.CanAdministerProject(), access.Project.CompanyID, s.store.ProjectMembers(projectID)),
			Stages:         stages,
			Items:          items,
			Attachments:    s.attachmentViewsLocked(s.store.Attachments(projectID)),
			Comments:       s.store.Comments(projectID),
			ActivityEvents: s.store.Activity(projectID),
		}
	}); err != nil {
		return domain.ProjectSnapshot{}, err
	}
	return snapshot, nil
}

func (s *Service) publishProjectEvent(projectID, eventType string, payload any) {
	s.publishEvent(ws.Event{
		Type:      eventType,
		ProjectID: projectID,
		Payload:   payload,
	})
}

func (s *Service) publishEvent(event ws.Event) {
	if s.projectEvents == nil || strings.TrimSpace(event.ProjectID) == "" {
		return
	}
	if s.postCommitEvents != nil {
		*s.postCommitEvents = append(*s.postCommitEvents, event)
		return
	}
	s.publishEvents([]ws.Event{event})
}

func (s *Service) publishEvents(events []ws.Event) {
	for _, event := range events {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		err := s.projectEvents.Publish(ctx, event)
		cancel()
		if err != nil {
			s.logger.Warn("publish websocket event", "project_id", event.ProjectID, "type", event.Type, "error", err)
		}
	}
}
