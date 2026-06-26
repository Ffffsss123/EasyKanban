package app

import (
	"context"
	"errors"
	"strings"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

func (s *Service) CreateCompanyForActor(ctx context.Context, actor Actor, input CreateCompanyInput) (domain.Company, error) {
	if s.identityProvider == nil {
		return domain.Company{}, ErrUnauthorized
	}
	if !s.allowSelfServeCompanies {
		return domain.Company{}, ErrForbidden
	}

	name := strings.TrimSpace(input.Name)
	slug := strings.TrimSpace(strings.ToLower(input.Slug))
	if name == "" || slug == "" {
		return domain.Company{}, ErrBadRequest
	}
	var existing domain.Company
	if err := s.withReadStore(func(s *Service) {
		existing, _ = s.store.CompanyBySlug(slug)
	}); err != nil {
		return domain.Company{}, err
	}
	if existing.ID != "" {
		return existing, ErrConflict
	}

	org, err := s.identityProvider.CreateOrganization(ctx, name, slug, actor.User.ID)
	if err != nil {
		return domain.Company{}, err
	}

	var company domain.Company
	if err := s.withWriteStore(func(s *Service) {
		now := s.store.Now()
		company = ensureCompanyProjection(s.store, org.ID, org.Name, org.Slug, now)
		s.store.SetCompanyMembership(domain.CompanyMembership{
			CompanyID: company.ID,
			UserID:    actor.User.ID,
			Role:      domain.CompanyRoleAdmin,
			CreatedAt: now,
			UpdatedAt: now,
		})
	}); err != nil {
		return domain.Company{}, err
	}

	return company, nil
}

const (
	defaultCompanyMembersPageLimit = 50
	maxCompanyMembersPageLimit     = 100
	maxCompanyBulkInviteEmails     = 1000
	clerkBulkInviteChunkSize       = 100
)

func (s *Service) CompanyMembersForActor(ctx context.Context, actor Actor, companyID string, input CompanyMembersPageInput) (CompanyMembersPage, error) {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return CompanyMembersPage{}, err
	}
	limit := input.Limit
	if limit <= 0 {
		limit = defaultCompanyMembersPageLimit
	}
	if limit > maxCompanyMembersPageLimit {
		limit = maxCompanyMembersPageLimit
	}
	offset := input.Offset
	if offset < 0 {
		offset = 0
	}
	list, err := s.identityProvider.ListOrganizationMembershipsPage(ctx, companyID, identity.OrganizationMembershipListInput{
		Limit:  limit,
		Offset: offset,
		Query:  input.Query,
	})
	if err != nil {
		return CompanyMembersPage{}, err
	}
	members := make([]domain.CompanyMembership, 0, len(list.Memberships))
	for _, membership := range list.Memberships {
		members = append(members, companyMembershipViewFromIdentity(membership))
	}
	response := CompanyMembersPage{
		Members:    members,
		TotalCount: list.TotalCount,
		Limit:      limit,
		Offset:     offset,
	}
	if offset+int64(len(members)) < list.TotalCount {
		nextOffset := offset + int64(len(members))
		response.NextOffset = &nextOffset
	}
	return response, nil
}

func (s *Service) ProjectCompanyMembersForActor(ctx context.Context, actor Actor, projectID string, input CompanyMembersPageInput) (CompanyMembersPage, error) {
	access, err := s.requireActorProjectAccessContext(actor, projectID)
	if err != nil {
		return CompanyMembersPage{}, err
	}
	if !access.CanAdministerProject() {
		return CompanyMembersPage{}, ErrForbidden
	}
	limit := input.Limit
	if limit <= 0 {
		limit = defaultCompanyMembersPageLimit
	}
	if limit > maxCompanyMembersPageLimit {
		limit = maxCompanyMembersPageLimit
	}
	offset := input.Offset
	if offset < 0 {
		offset = 0
	}
	list, err := s.identityProvider.ListOrganizationMembershipsPage(ctx, access.Project.CompanyID, identity.OrganizationMembershipListInput{
		Limit:  limit,
		Offset: offset,
		Query:  input.Query,
	})
	if err != nil {
		return CompanyMembersPage{}, err
	}
	members := make([]domain.CompanyMembership, 0, len(list.Memberships))
	for _, membership := range list.Memberships {
		members = append(members, companyMembershipViewFromIdentity(membership))
	}
	response := CompanyMembersPage{
		Members:    members,
		TotalCount: list.TotalCount,
		Limit:      limit,
		Offset:     offset,
	}
	if offset+int64(len(members)) < list.TotalCount {
		nextOffset := offset + int64(len(members))
		response.NextOffset = &nextOffset
	}
	return response, nil
}

func (s *Service) CreateCompanyInvitationForActor(ctx context.Context, actor Actor, companyID string, input CompanyInvitationInput) error {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return err
	}
	if input.Role == "" {
		input.Role = domain.CompanyRoleUser
	}
	if !input.Role.Valid() {
		return ErrBadRequest
	}
	email := strings.TrimSpace(strings.ToLower(input.Email))
	if email == "" {
		return ErrBadRequest
	}

	projects, err := s.companyProjectsByID(companyID, input.ProjectIDs)
	if err != nil {
		return err
	}

	existingMemberships, err := s.identityProvider.ListOrganizationMembershipsByEmail(ctx, companyID, email)
	if err != nil {
		return err
	}
	if len(existingMemberships) > 0 {
		target := existingMemberships[0]
		if _, err := s.syncOrganizationMembershipProjection(ctx, target); err != nil {
			return err
		}
		if companyRoleFromIdentity(target.Role) != input.Role {
			if err := s.UpdateCompanyMemberRoleForActor(ctx, actor, companyID, target.UserID, CompanyMemberRoleInput{Role: input.Role}); err != nil {
				return err
			}
		}
		for _, project := range projects {
			if err := s.AddProjectMember(actor.User.ID, project.ID, ProjectMemberInput{
				UserID: target.UserID,
				Role:   domain.ProjectRoleMember,
			}); err != nil && !errors.Is(err, ErrConflict) {
				return err
			}
		}
		return nil
	}

	invitation, err := s.identityProvider.CreateOrganizationInvitation(
		ctx,
		companyID,
		email,
		identityRoleFromCompany(input.Role),
		actor.User.ID,
		"",
	)
	if err != nil {
		return err
	}

	if err := s.withWriteStore(func(s *Service) {
		now := s.store.Now()
		for _, project := range projects {
			pending := domain.PendingProjectInvitation{
				ID:                       s.store.NewID("pin"),
				CompanyID:                companyID,
				ProjectID:                project.ID,
				Email:                    email,
				Role:                     domain.ProjectRoleMember,
				InvitedBy:                actor.User.ID,
				OrganizationInvitationID: new(invitation.ID),
				Status:                   "pending",
				CreatedAt:                now,
				UpdatedAt:                now,
			}
			s.store.UpsertPendingProjectInvitation(pending)
			s.addActivityLocked(project.ID, "", actor.User.ID, "project.invitation.created", map[string]any{
				"email": email,
				"role":  pending.Role,
			})
		}
		s.addActivityLocked(companyID, "", actor.User.ID, "company.invitation.created", map[string]any{
			"email": email,
			"role":  input.Role,
		})
	}); err != nil {
		return err
	}

	for _, project := range projects {
		s.publishProjectEvent(project.ID, "project.invitation.created", map[string]any{
			"email": email,
			"role":  domain.ProjectRoleMember,
		})
		s.sendManagedProjectNotification(project.ID, "", nil, actor.User.ID, "access", "project.invitation.created", email, newNotificationDeliveryExclusions())
	}

	return nil
}

func (s *Service) CreateCompanyInvitationsBulkForActor(ctx context.Context, actor Actor, companyID string, input CompanyBulkInvitationInput) (CompanyBulkInvitationSummary, error) {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return CompanyBulkInvitationSummary{}, err
	}
	if input.Role == "" {
		input.Role = domain.CompanyRoleUser
	}
	if !input.Role.Valid() {
		return CompanyBulkInvitationSummary{}, ErrBadRequest
	}
	projects, err := s.companyProjectsByID(companyID, input.ProjectIDs)
	if err != nil {
		return CompanyBulkInvitationSummary{}, err
	}
	summary := CompanyBulkInvitationSummary{
		SubmittedCount: len(input.Emails),
	}
	normalizedEmails, invalidEmails, uniqueCount := normalizeBulkInviteEmails(input.Emails)
	summary.UniqueCount = uniqueCount
	summary.InvalidEmails = invalidEmails
	summary.InvalidCount = len(invalidEmails)
	if len(normalizedEmails) == 0 {
		return summary, nil
	}
	if len(normalizedEmails) > maxCompanyBulkInviteEmails {
		return CompanyBulkInvitationSummary{}, ErrBadRequest
	}

	existingMemberships, err := s.identityProvider.ListOrganizationMembershipsByEmails(ctx, companyID, normalizedEmails)
	if err != nil {
		return CompanyBulkInvitationSummary{}, err
	}
	existingByEmail := make(map[string]identity.OrganizationMembership, len(existingMemberships))
	for _, membership := range existingMemberships {
		existingByEmail[normalizeInviteEmail(membership.Email)] = membership
	}

	newInviteEmails := make([]string, 0, len(normalizedEmails))
	for _, email := range normalizedEmails {
		membership, exists := existingByEmail[email]
		if !exists {
			newInviteEmails = append(newInviteEmails, email)
			continue
		}
		if _, err := s.syncOrganizationMembershipProjection(ctx, membership); err != nil {
			summary.Failed = append(summary.Failed, CompanyBulkInvitationFailure{Email: email, Error: err.Error()})
			continue
		}
		changedRole := companyRoleFromIdentity(membership.Role) != input.Role
		if changedRole {
			if err := s.UpdateCompanyMemberRoleForActor(ctx, actor, companyID, membership.UserID, CompanyMemberRoleInput{Role: input.Role}); err != nil {
				summary.Failed = append(summary.Failed, CompanyBulkInvitationFailure{Email: email, Error: err.Error()})
				continue
			}
			summary.PromotedCount++
		} else {
			summary.UnchangedCount++
		}
		for _, project := range projects {
			if err := s.AddProjectMember(actor.User.ID, project.ID, ProjectMemberInput{
				UserID: membership.UserID,
				Role:   domain.ProjectRoleMember,
			}); err != nil && !errors.Is(err, ErrConflict) {
				summary.Failed = append(summary.Failed, CompanyBulkInvitationFailure{Email: email, Error: err.Error()})
				break
			}
		}
	}

	createdInvitations := make([]identity.OrganizationInvitation, 0, len(newInviteEmails))
	for start := 0; start < len(newInviteEmails); start += clerkBulkInviteChunkSize {
		end := start + clerkBulkInviteChunkSize
		if end > len(newInviteEmails) {
			end = len(newInviteEmails)
		}
		chunkInputs := make([]identity.BulkOrganizationInvitationInput, 0, end-start)
		for _, email := range newInviteEmails[start:end] {
			chunkInputs = append(chunkInputs, identity.BulkOrganizationInvitationInput{
				EmailAddress:  email,
				Role:          identityRoleFromCompany(input.Role),
				InviterUserID: actor.User.ID,
			})
		}
		chunkInvitations, err := s.identityProvider.CreateOrganizationInvitationsBulk(ctx, companyID, chunkInputs)
		if err != nil {
			for _, email := range newInviteEmails[start:end] {
				summary.Failed = append(summary.Failed, CompanyBulkInvitationFailure{Email: email, Error: err.Error()})
			}
			continue
		}
		createdInvitations = append(createdInvitations, chunkInvitations...)
	}
	summary.InvitedCount = len(createdInvitations)
	summary.FailedCount = len(summary.Failed)

	if len(createdInvitations) == 0 {
		return summary, nil
	}
	invitationIDsByEmail := make(map[string]string, len(createdInvitations))
	for _, invitation := range createdInvitations {
		invitationIDsByEmail[normalizeInviteEmail(invitation.EmailAddress)] = invitation.ID
	}
	if err := s.withWriteStore(func(s *Service) {
		now := s.store.Now()
		for _, email := range newInviteEmails {
			invitationID, ok := invitationIDsByEmail[email]
			if !ok {
				continue
			}
			for _, project := range projects {
				s.store.UpsertPendingProjectInvitation(domain.PendingProjectInvitation{
					ID:                       s.store.NewID("pin"),
					CompanyID:                companyID,
					ProjectID:                project.ID,
					Email:                    email,
					Role:                     domain.ProjectRoleMember,
					InvitedBy:                actor.User.ID,
					OrganizationInvitationID: new(invitationID),
					Status:                   "pending",
					CreatedAt:                now,
					UpdatedAt:                now,
				})
			}
		}
		if len(projects) > 0 {
			for _, project := range projects {
				s.addActivityLocked(project.ID, "", actor.User.ID, "project.invitation.bulk_created", map[string]any{
					"count": len(createdInvitations),
					"role":  domain.ProjectRoleMember,
				})
			}
		}
		s.addActivityLocked(companyID, "", actor.User.ID, "company.invitation.bulk_created", map[string]any{
			"count": len(createdInvitations),
			"role":  input.Role,
		})
	}); err != nil {
		return CompanyBulkInvitationSummary{}, err
	}
	for _, project := range projects {
		s.publishProjectEvent(project.ID, "project.invitation.bulk_created", map[string]any{
			"count": len(createdInvitations),
			"role":  domain.ProjectRoleMember,
		})
		s.sendManagedProjectNotification(project.ID, "", nil, actor.User.ID, "access", "project.invitation.bulk_created", "", newNotificationDeliveryExclusions())
	}
	return summary, nil
}

func (s *Service) UpdateCompanyMemberRoleForActor(ctx context.Context, actor Actor, companyID, userID string, input CompanyMemberRoleInput) error {
	if err := s.requireActorCompanyRole(actor, companyID, domain.CompanyRoleAdmin); err != nil {
		return err
	}
	if !input.Role.Valid() {
		return ErrBadRequest
	}

	var (
		existing domain.CompanyMembership
		found    bool
	)
	if err := s.withReadStore(func(s *Service) {
		existing, found = s.store.CompanyMembership(companyID, userID)
	}); err != nil {
		return err
	}
	if !found {
		syncedMembership, syncErr := s.syncCompanyMembershipProjectionByUserID(ctx, companyID, userID)
		if syncErr != nil {
			return syncErr
		}
		if syncedMembership.UserID != "" {
			existing = syncedMembership
			found = true
		}
	}
	if !found {
		return ErrNotFound
	}
	if existing.Role == domain.CompanyRoleAdmin && input.Role != domain.CompanyRoleAdmin {
		adminCount, err := s.identityProvider.CountOrganizationMembershipsByRole(ctx, companyID, "org:admin")
		if err != nil {
			return err
		}
		if adminCount <= 1 {
			return ErrConflict
		}
	}

	if err := s.identityProvider.UpdateOrganizationMembershipRole(ctx, companyID, userID, identityRoleFromCompany(input.Role)); err != nil {
		return err
	}

	return s.withWriteStore(func(s *Service) {
		existing.Role = input.Role
		existing.UpdatedAt = s.store.Now()
		s.store.SetCompanyMembership(existing)
		s.addActivityLocked(companyID, "", actor.User.ID, "company.member.role.updated", map[string]any{
			"user_id": userID,
			"role":    input.Role,
		})
	})
}
