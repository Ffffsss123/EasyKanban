package app

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/ws"
)

const profileRefreshProjectEventPageSize = 200

func (s *Service) syncIdentityUserProjection(user identity.User) (domain.User, error) {
	return s.syncIdentityUserProjectionWithProjectEvent(user, "project.member.updated", nil)
}

func (s *Service) syncIdentityUserProjectionWithProjectEvent(user identity.User, eventType string, payload map[string]any) (domain.User, error) {
	var synced domain.User
	if err := s.withWriteRepositories(func(tx *writeScope) {
		synced = s.upsertIdentityUser(tx, user, tx.Now())
	}); err != nil {
		return domain.User{}, err
	}
	if synced.ID == "" {
		return domain.User{}, fmt.Errorf("%w: account email is required", ErrBadRequest)
	}
	if err := s.publishProfileRefreshEvents(synced.ID, eventType, payload); err != nil {
		return domain.User{}, err
	}
	return synced, nil
}

func (s *Service) publishProfileRefreshEvents(userID, eventType string, payload map[string]any) error {
	if s.projectEvents == nil || strings.TrimSpace(userID) == "" {
		return nil
	}
	if strings.TrimSpace(eventType) == "" {
		eventType = "project.member.updated"
	}

	eventPayload := map[string]any{
		"user_id": userID,
	}
	for key, value := range payload {
		eventPayload[key] = value
	}

	afterProjectID := ""
	for {
		var projectIDs []string
		if err := s.withReadRepositories(func(repositories RepositorySet) {
			projectIDs = repositories.ProjectIDsForUserPage(userID, afterProjectID, profileRefreshProjectEventPageSize)
		}); err != nil {
			return err
		}
		if len(projectIDs) == 0 {
			break
		}

		for _, projectID := range projectIDs {
			afterProjectID = projectID
			s.publishEvent(ws.Event{
				Type:      eventType,
				ProjectID: projectID,
				Payload:   eventPayload,
			})
		}
	}
	return nil
}

func sortOrganizationMemberships(memberships []identity.OrganizationMembership) {
	sort.Slice(memberships, func(left, right int) bool {
		if memberships[left].OrganizationID != memberships[right].OrganizationID {
			return memberships[left].OrganizationID < memberships[right].OrganizationID
		}
		if memberships[left].UserID != memberships[right].UserID {
			return memberships[left].UserID < memberships[right].UserID
		}
		if memberships[left].Email != memberships[right].Email {
			return memberships[left].Email < memberships[right].Email
		}
		return memberships[left].Role < memberships[right].Role
	})
}

func (s *Service) upsertIdentityUser(repositories RepositorySet, user identity.User, now time.Time) domain.User {
	identityID := strings.TrimSpace(user.ID)
	email := strings.TrimSpace(strings.ToLower(user.Email))
	if email == "" {
		return domain.User{}
	}
	username := strings.TrimSpace(user.Username)
	if username == "" {
		username = projectedIdentityUsername(repositories, user)
	}

	var displayName *string
	var avatarURL *string

	{
		trimmed := strings.TrimSpace(user.DisplayName)
		if trimmed != "" {
			displayName = &trimmed
		}
	}
	{
		trimmed := strings.TrimSpace(user.ImageURL)
		if trimmed != "" {
			avatarURL = &trimmed
		}
	}

	if existing, ok := repositories.User(identityID); ok {
		return updateIdentityUserProjection(repositories, existing, username, email, displayName, avatarURL, now)
	}

	if existing, ok := repositories.UserByEmail(email); ok {
		if identityID != "" && existing.ID != identityID && repositories.ReassignUserID(existing.ID, identityID) {
			existing.ID = identityID
		}
		return updateIdentityUserProjection(repositories, existing, username, email, displayName, avatarURL, now)
	}

	created := domain.User{
		ID:          identityID,
		Username:    username,
		Email:       email,
		DisplayName: displayName,
		AvatarURL:   avatarURL,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	repositories.CreateUser(created)
	return created
}

func updateIdentityUserProjection(
	repositories RepositorySet,
	existing domain.User,
	username string,
	email string,
	displayName *string,
	avatarURL *string,
	now time.Time,
) domain.User {
	existing.Username = username
	existing.Email = email
	existing.DisplayName = displayName
	existing.AvatarURL = avatarURL
	existing.UpdatedAt = now
	repositories.UpdateUser(existing)
	return existing
}

func ensureCompanyProjection(repositories RepositorySet, companyID, name, slug string, now time.Time) domain.Company {
	if existing, ok := repositories.Company(companyID); ok {
		return existing
	}
	company := domain.Company{
		ID:        companyID,
		Name:      strings.TrimSpace(name),
		Slug:      strings.TrimSpace(strings.ToLower(slug)),
		CreatedAt: now,
		UpdatedAt: now,
	}
	repositories.CreateCompany(company)
	return company
}

func (s *Service) syncOrganizationMembershipProjectionInStore(repositories RepositorySet, membership identity.OrganizationMembership, now time.Time) domain.CompanyMembership {
	ensureCompanyProjection(repositories, membership.OrganizationID, membership.OrganizationName, membership.OrganizationSlug, now)
	projectedUser := s.upsertIdentityUser(repositories, identity.User{
		ID:          membership.UserID,
		Email:       membership.Email,
		Username:    membership.Username,
		DisplayName: membership.DisplayName,
		ImageURL:    membership.ImageURL,
	}, now)
	if projectedUser.ID != "" {
		membership.UserID = projectedUser.ID
	}
	companyMembership := companyMembershipProjection(repositories, membership, now)
	repositories.SetCompanyMembership(companyMembership)
	return companyMembership
}

func (s *Service) syncOrganizationMembershipProjection(_ context.Context, membership identity.OrganizationMembership) (domain.CompanyMembership, error) {
	var synced domain.CompanyMembership
	if err := s.withWriteRepositories(func(tx *writeScope) {
		synced = s.syncOrganizationMembershipProjectionInStore(tx, membership, tx.Now())
	}); err != nil {
		return domain.CompanyMembership{}, err
	}
	return synced, nil
}

func (s *Service) syncCompanyMembershipProjectionByUserID(ctx context.Context, companyID, userID string) (domain.CompanyMembership, error) {
	var (
		existing domain.CompanyMembership
		found    bool
	)
	if err := s.withReadRepositories(func(repositories RepositorySet) {
		existing, found = repositories.CompanyMembership(strings.TrimSpace(companyID), strings.TrimSpace(userID))
	}); err != nil {
		return domain.CompanyMembership{}, err
	}
	if found {
		return existing, nil
	}
	if s.identityProvider == nil {
		return domain.CompanyMembership{}, ErrUnauthorized
	}
	membership, found, err := s.identityProvider.GetOrganizationMembership(ctx, companyID, userID)
	if err != nil {
		return domain.CompanyMembership{}, err
	}
	if !found {
		return domain.CompanyMembership{}, nil
	}
	return s.syncOrganizationMembershipProjection(ctx, membership)
}

func companyMembershipProjection(repositories RepositorySet, membership identity.OrganizationMembership, now time.Time) domain.CompanyMembership {
	createdAt := now
	if existing, ok := repositories.CompanyMembership(membership.OrganizationID, membership.UserID); ok {
		createdAt = existing.CreatedAt
	}
	return domain.CompanyMembership{
		CompanyID: membership.OrganizationID,
		UserID:    membership.UserID,
		Role:      companyRoleFromIdentity(membership.Role),
		CreatedAt: createdAt,
		UpdatedAt: now,
	}
}

func companyMembershipViewFromIdentity(membership identity.OrganizationMembership) domain.CompanyMembership {
	username := strings.TrimSpace(membership.Username)
	displayName := strings.TrimSpace(membership.DisplayName)
	email := strings.TrimSpace(membership.Email)
	imageURL := strings.TrimSpace(membership.ImageURL)

	view := domain.CompanyMembership{
		CompanyID: membership.OrganizationID,
		UserID:    membership.UserID,
		Role:      companyRoleFromIdentity(membership.Role),
	}
	if username != "" {
		view.Username = &username
	}
	if displayName != "" {
		view.DisplayName = &displayName
	}
	if email != "" {
		view.Email = &email
	}
	if imageURL != "" {
		view.AvatarURL = &imageURL
	}
	return view
}
