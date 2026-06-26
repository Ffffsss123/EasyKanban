package app

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/mailer"
)

func (s *Service) CreateProjectShare(actorID, projectID string, input ShareInput) (domain.ShareGrant, error) {
	if _, err := s.requireProjectAccessContext(actorID, projectID); err != nil {
		return domain.ShareGrant{}, err
	}
	return s.createShare(actorID, projectID, projectID, domain.ShareTargetProject, input)
}

func (s *Service) ProjectShares(actorID, companyID string) ([]domain.ProjectShareListItem, error) {
	visibleProjects, _, err := s.visibleProjectsForCompany(actorID, companyID, false)
	if err != nil {
		return nil, err
	}
	visibleProjectIDs := make(map[string]struct{}, len(visibleProjects))
	for _, project := range visibleProjects {
		visibleProjectIDs[project.ID] = struct{}{}
	}

	shares := make([]domain.ProjectShareListItem, 0)
	if err := s.withReadStore(func(s *Service) {
		now := s.store.Now()
		grants := s.store.ProjectShares(companyID, actorID)
		projectIDs := make([]string, 0, len(grants))
		for _, grant := range grants {
			if domain.ShareExpired(grant, now) {
				continue
			}
			if _, ok := visibleProjectIDs[grant.ProjectID]; !ok {
				continue
			}
			projectIDs = append(projectIDs, grant.ProjectID)
		}
		projectsByID := s.store.ProjectsByIDs(projectIDs)
		for _, grant := range grants {
			if domain.ShareExpired(grant, now) {
				continue
			}
			if _, ok := visibleProjectIDs[grant.ProjectID]; !ok {
				continue
			}
			project, ok := projectsByID[grant.ProjectID]
			if !ok {
				continue
			}
			shares = append(shares, domain.ProjectShareListItem{
				ID:                 grant.ID,
				Token:              grant.Token,
				ProjectID:          grant.ProjectID,
				ProjectName:        project.Name,
				IncludeDescription: grant.IncludeDescription,
				ExpiresAt:          grant.ExpiresAt,
				CreatedAt:          grant.CreatedAt,
			})
		}
	}); err != nil {
		return nil, err
	}

	return shares, nil
}

func (s *Service) RevokeProjectShare(actorID, companyID, shareID string) error {
	if _, err := s.requireCompanyMembership(actorID, companyID); err != nil {
		return err
	}

	var (
		access         projectAccessContext
		shareCreatedBy string
	)
	if err := s.withReadStore(func(s *Service) {
		grant, ok := s.store.ShareByID(shareID)
		if !ok || grant.TargetType != domain.ShareTargetProject {
			return
		}
		shareCreatedBy = grant.CreatedBy
		access.Project, _ = s.store.Project(grant.ProjectID)
		if access.Project.ID == "" || access.Project.CompanyID != companyID {
			return
		}
		if membership, ok := s.store.ProjectMembership(grant.ProjectID, actorID); ok {
			access.ProjectRole = membership.Role
		}
		if membership, ok := s.store.CompanyMembership(access.Project.CompanyID, actorID); ok {
			access.CompanyRole = membership.Role
		}
	}); err != nil {
		return err
	}
	if access.Project.ID == "" {
		return ErrNotFound
	}
	if !access.CanAdministerProject() && shareCreatedBy != actorID {
		return ErrForbidden
	}

	var validationErr error
	var projectID string
	if err := s.withWriteStore(func(s *Service) {
		grant, ok := s.store.ShareByID(shareID)
		if !ok {
			validationErr = ErrNotFound
			return
		}
		if grant.TargetType != domain.ShareTargetProject {
			validationErr = ErrNotFound
			return
		}
		project, ok := s.store.Project(grant.ProjectID)
		if !ok || project.CompanyID != companyID {
			validationErr = ErrNotFound
			return
		}
		if !s.store.DeleteShare(shareID) {
			validationErr = ErrNotFound
			return
		}
		projectID = grant.ProjectID
		s.addActivityLocked(project.ID, "", actorID, "share.revoked", map[string]any{
			"share_id":    grant.ID,
			"target_type": grant.TargetType,
			"target_id":   grant.TargetID,
		})
	}); err != nil {
		return err
	}
	if validationErr != nil {
		return validationErr
	}
	s.publishProjectEvent(projectID, "share.revoked", map[string]any{
		"share_id": shareID,
	})
	s.sendManagedProjectNotification(projectID, "", nil, actorID, "access", "share.revoked", "", newNotificationDeliveryExclusions())
	return nil
}

func (s *Service) ProjectShare(token string) (domain.ProjectShareView, error) {
	var view domain.ProjectShareView
	if err := s.withReadStore(func(s *Service) {
		grant, ok := s.store.Share(token)
		if !ok || grant.TargetType != domain.ShareTargetProject || domain.ShareExpired(grant, s.store.Now()) {
			return
		}
		project, ok := s.store.Project(grant.ProjectID)
		if !ok {
			return
		}
		stages := s.store.Stages(project.ID)
		items := domain.ActiveWorkItems(domain.NormalizeWorkItemProgress(stages, s.store.Items(project.ID)))
		attachmentsByItemID := make(map[string][]domain.AttachmentView)
		for _, attachment := range s.store.Attachments(project.ID) {
			if !domain.AttachmentIsDirect(attachment) {
				continue
			}
			attachmentsByItemID[attachment.WorkItemID] = append(
				attachmentsByItemID[attachment.WorkItemID],
				s.attachmentViewLocked(attachment),
			)
		}
		commentsByItemID := make(map[string][]domain.Comment)
		comments := s.store.Comments(project.ID)
		for _, comment := range comments {
			commentsByItemID[comment.WorkItemID] = append(
				commentsByItemID[comment.WorkItemID],
				comment,
			)
		}
		userIDs := domain.SharedTaskAssigneeIDs(items)
		userIDs = append(userIDs, domain.SharedCommentAuthorIDs(comments)...)
		usersByID := s.store.UsersByIDs(userIDs)
		sharedStages := make([]domain.SharedProjectStage, 0, len(stages))
		for _, stage := range stages {
			sharedStages = append(sharedStages, domain.SharedProjectStage{
				ID:       stage.ID,
				Name:     stage.Name,
				Order:    stage.Order,
				Category: stage.Category,
				WIPLimit: stage.WIPLimit,
			})
		}
		sharedItems := make([]domain.SharedTaskSummary, 0, len(items))
		for _, item := range items {
			sharedItems = append(sharedItems, domain.BuildSharedTaskSummary(
				item,
				stages,
				usersByID,
				grant.IncludeDescription,
				attachmentsByItemID[item.ID],
				domain.BuildSharedComments(commentsByItemID[item.ID], usersByID),
			))
		}
		view = domain.ProjectShareView{
			ProjectID:          project.ID,
			ProjectName:        project.Name,
			ProjectDescription: project.Description,
			KeyPrefix:          project.KeyPrefix,
			Stages:             sharedStages,
			Items:              sharedItems,
			CompletionPct:      domain.CompletionPercentage(stages, items),
			ItemCount:          len(items),
			UpdatedAt:          project.UpdatedAt,
		}
	}); err != nil {
		return domain.ProjectShareView{}, err
	}
	if view.ProjectID == "" {
		return domain.ProjectShareView{}, ErrUnauthorized
	}
	return view, nil
}

func (s *Service) ProjectShareProjectID(token string) (string, error) {
	var projectID string
	if err := s.withReadStore(func(s *Service) {
		grant, ok := s.store.Share(token)
		if !ok || grant.TargetType != domain.ShareTargetProject || domain.ShareExpired(grant, s.store.Now()) {
			return
		}
		if _, ok := s.store.Project(grant.ProjectID); !ok {
			return
		}
		projectID = grant.ProjectID
	}); err != nil {
		return "", err
	}
	if projectID == "" {
		return "", ErrUnauthorized
	}
	return projectID, nil
}

func (s *Service) CompanyReport(actorID, companyID string) (domain.CompanyReport, error) {
	projects, _, err := s.visibleProjectsForCompany(actorID, companyID, false)
	if err != nil {
		return domain.CompanyReport{}, err
	}

	var report domain.CompanyReport
	if err := s.withReadStore(func(s *Service) {
		report = s.companyReportForProjectsLocked(companyID, projects)
	}); err != nil {
		return domain.CompanyReport{}, err
	}

	return report, nil
}

func (s *Service) companyReportLocked(companyID string) domain.CompanyReport {
	return s.companyReportForProjectsLocked(companyID, s.store.ProjectsByCompany(companyID))
}

func (s *Service) companyReportForProjectsLocked(companyID string, projects []domain.Project) domain.CompanyReport {
	report := domain.CompanyReport{CompanyID: companyID, GeneratedAt: s.store.Now()}
	if len(projects) == 0 {
		return report
	}

	projectIDs := make([]string, len(projects))
	for i, project := range projects {
		projectIDs[i] = project.ID
	}

	allStages := s.store.StagesByProjectIDs(projectIDs)
	allItems := s.store.ItemsByProjectIDs(projectIDs)

	now := s.store.Now()
	for _, project := range projects {
		stages := allStages[project.ID]
		items := domain.ActiveWorkItems(domain.NormalizeWorkItemProgress(stages, allItems[project.ID]))
		overdue := 0
		for _, item := range items {
			if item.EndTime != nil && item.EndTime.Before(now) && item.Progress < 100 {
				overdue++
			}
		}
		report.ProjectReports = append(report.ProjectReports, domain.ProjectReport{
			ProjectID:     project.ID,
			ProjectName:   project.Name,
			ItemCount:     len(items),
			CompletionPct: domain.CompletionPercentage(stages, items),
			OverdueCount:  overdue,
			StageCounts:   domain.StageCounts(stages, items),
		})
	}
	return report
}

func (s *Service) SendDigestDelivery(actorID string, input DigestDeliveryInput) (domain.DigestDelivery, error) {
	membership, err := s.requireCompanyMembership(actorID, input.CompanyID)
	if err != nil {
		return domain.DigestDelivery{}, err
	}
	if membership.Role != domain.CompanyRoleAdmin {
		return domain.DigestDelivery{}, ErrForbidden
	}

	var (
		delivery      domain.DigestDelivery
		message       *mailer.Message
		validationErr error
	)
	if err := s.withReadStore(func(s *Service) {
		actor, ok := s.store.User(actorID)
		if !ok {
			return
		}
		if strings.TrimSpace(actor.Email) == "" {
			delivery = domain.DigestDelivery{}
			validationErr = fmt.Errorf("%w: account email is required for digest delivery", ErrBadRequest)
			return
		}
		preferences := s.notificationPreferencesLocked(actor)
		if !preferences.EmailEnabled || !preferences.ProjectDigestEmails {
			delivery = domain.DigestDelivery{}
			validationErr = fmt.Errorf("%w: project digest emails are disabled", ErrBadRequest)
			return
		}

		report := s.companyReportLocked(input.CompanyID)
		projectCount := len(report.ProjectReports)
		itemCount := 0
		overdueCount := 0
		totalCompletion := 0
		for _, projectReport := range report.ProjectReports {
			itemCount += projectReport.ItemCount
			overdueCount += projectReport.OverdueCount
			totalCompletion += projectReport.CompletionPct
		}
		completionPct := 0
		if projectCount > 0 {
			completionPct = totalCompletion / projectCount
		}

		company, _ := s.store.Company(input.CompanyID)
		subject := fmt.Sprintf("KompleteFlow digest for %s", company.Name)
		delivery = domain.DigestDelivery{
			ID:             s.store.NewID("dgt"),
			CompanyID:      input.CompanyID,
			RecipientEmail: actor.Email,
			Subject:        subject,
			Status:         "sent",
			ProjectCount:   projectCount,
			ItemCount:      itemCount,
			OverdueCount:   overdueCount,
			CompletionPct:  completionPct,
			GeneratedAt:    s.store.Now(),
		}

		message = &mailer.Message{
			From:     s.mailFromAddress,
			To:       []string{actor.Email},
			Subject:  subject,
			TextBody: domain.BuildDigestBody(actor, company, report),
		}
	}); err != nil {
		return domain.DigestDelivery{}, err
	}
	if validationErr != nil {
		return domain.DigestDelivery{}, validationErr
	}
	if delivery.ID == "" || message == nil {
		return domain.DigestDelivery{}, ErrBadRequest
	}

	operationRun := domain.OperationRun{
		ID:             delivery.ID,
		CompanyID:      input.CompanyID,
		Scope:          "company",
		Kind:           "digest",
		Status:         delivery.Status,
		ActorID:        actorID,
		RecipientEmail: &delivery.RecipientEmail,
		Subject:        &delivery.Subject,
		ProjectCount:   &delivery.ProjectCount,
		ItemCount:      &delivery.ItemCount,
		OverdueCount:   &delivery.OverdueCount,
		CompletionPct:  &delivery.CompletionPct,
		CreatedAt:      delivery.GeneratedAt,
	}

	if err := s.mailer.Send(context.Background(), *message); err != nil {
		failedRun := operationRun
		failedRun.Status = "failed"
		errorMessage := "digest delivery failed"
		failedRun.ErrorMessage = &errorMessage
		if writeErr := s.withWriteStore(func(s *Service) {
			s.store.AddOperationRun(failedRun)
		}); writeErr != nil {
			return domain.DigestDelivery{}, writeErr
		}
		return domain.DigestDelivery{}, fmt.Errorf("%w: digest delivery failed", ErrUnavailable)
	}
	if err := s.withWriteStore(func(s *Service) {
		s.store.AddOperationRun(operationRun)
		s.addActivityLocked(input.CompanyID, "", actorID, "digest.sent", map[string]any{
			"digest_id":       delivery.ID,
			"recipient_email": delivery.RecipientEmail,
			"subject":         delivery.Subject,
			"status":          delivery.Status,
			"project_count":   delivery.ProjectCount,
			"item_count":      delivery.ItemCount,
			"overdue_count":   delivery.OverdueCount,
			"completion_pct":  delivery.CompletionPct,
		})
	}); err != nil {
		return domain.DigestDelivery{}, err
	}

	return delivery, nil
}

func (s *Service) CompanyAudit(actorID, companyID string) (domain.CompanyAudit, error) {
	var (
		audit         domain.CompanyAudit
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

		audit = domain.CompanyAudit{CompanyID: companyID, GeneratedAt: s.store.Now()}
		projects := s.store.ProjectsByCompany(companyID)
		projectNameByID := make(map[string]string, len(projects))
		projectIDs := make([]string, 0, len(projects))

		for _, project := range projects {
			projectNameByID[project.ID] = project.Name
			projectIDs = append(projectIDs, project.ID)
		}

		events := s.store.ActivitiesByScope(companyID, projectIDs)

		slices.SortFunc(events, func(left, right domain.ActivityEvent) int {
			switch {
			case left.CreatedAt.After(right.CreatedAt):
				return -1
			case left.CreatedAt.Before(right.CreatedAt):
				return 1
			default:
				return strings.Compare(left.ID, right.ID)
			}
		})

		actorIDs := make([]string, 0, len(events))
		for _, event := range events {
			actorIDs = append(actorIDs, event.ActorID)
		}
		actorsByID := s.store.UsersByIDs(actorIDs)
		for _, event := range events {
			view := domain.AuditEventView{
				ID:        event.ID,
				Scope:     fallbackString(strings.TrimSpace(event.Scope), "company"),
				ActorID:   event.ActorID,
				Kind:      event.Kind,
				Payload:   event.Payload,
				CreatedAt: event.CreatedAt,
			}
			if event.Scope == "project" && strings.TrimSpace(event.ProjectID) != "" {
				projectID := event.ProjectID
				view.ProjectID = &projectID
				if projectName, ok := projectNameByID[event.ProjectID]; ok {
					view.ProjectName = &projectName
				}
			}
			if event.WorkItemID != nil {
				view.WorkItemID = event.WorkItemID
			}
			if actor, ok := actorsByID[event.ActorID]; ok {
				view.ActorUsername = &actor.Username
				view.ActorDisplayName = actor.DisplayName
				view.ActorEmail = optionalStringPointer(actor.Email)
				view.ActorAvatarURL = actor.AvatarURL
			}
			audit.Events = append(audit.Events, view)
		}
	}); err != nil {
		return domain.CompanyAudit{}, err
	}
	if validationErr != nil {
		return domain.CompanyAudit{}, validationErr
	}
	return audit, nil
}

func (s *Service) CompanyOperations(actorID, companyID string) (domain.CompanyOperations, error) {
	var (
		operations    domain.CompanyOperations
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

		operations = domain.CompanyOperations{CompanyID: companyID, GeneratedAt: s.store.Now()}
		runs := s.store.OperationRuns(companyID)
		actorIDs := make([]string, 0, len(runs))
		projectIDs := make([]string, 0, len(runs))
		for _, run := range runs {
			actorIDs = append(actorIDs, run.ActorID)
			if run.ProjectID != nil && run.ProjectName == nil {
				projectIDs = append(projectIDs, *run.ProjectID)
			}
		}
		actorsByID := s.store.UsersByIDs(actorIDs)
		projectsByID := s.store.ProjectsByIDs(projectIDs)
		for _, run := range runs {
			enriched := run
			if actor, ok := actorsByID[run.ActorID]; ok {
				enriched.ActorUsername = &actor.Username
				enriched.ActorDisplayName = actor.DisplayName
				enriched.ActorEmail = optionalStringPointer(actor.Email)
				enriched.ActorAvatarURL = actor.AvatarURL
			}
			if enriched.ProjectID != nil && enriched.ProjectName == nil {
				if project, ok := projectsByID[*enriched.ProjectID]; ok {
					projectName := project.Name
					enriched.ProjectName = &projectName
				}
			}
			operations.Runs = append(operations.Runs, enriched)
		}
	}); err != nil {
		return domain.CompanyOperations{}, err
	}
	if validationErr != nil {
		return domain.CompanyOperations{}, validationErr
	}
	return operations, nil
}
