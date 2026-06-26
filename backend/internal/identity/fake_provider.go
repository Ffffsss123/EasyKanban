package identity

import (
	"context"
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type FakeProvider struct {
	mu sync.RWMutex

	userSequence         int
	organizationSequence int
	invitationSequence   int
	users                map[string]User
	organizations        map[string]Organization
	membershipsByOrg     map[string]map[string]OrganizationMembership
	invitations          map[string]OrganizationInvitation
	tokens               map[string]Principal
	usernameUpdateErrors map[string]error
}

func NewFakeProvider() *FakeProvider {
	return &FakeProvider{
		users:                map[string]User{},
		organizations:        map[string]Organization{},
		membershipsByOrg:     map[string]map[string]OrganizationMembership{},
		invitations:          map[string]OrganizationInvitation{},
		tokens:               map[string]Principal{},
		usernameUpdateErrors: map[string]error{},
	}
}

func (provider *FakeProvider) SeedUser(email, username, displayName string) User {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	normalizedEmail := normalizeRequiredEmail(email)
	normalizedUsername := normalizeUsername(username, "", normalizedEmail)
	trimmedDisplayName := strings.TrimSpace(displayName)

	for id, existing := range provider.users {
		if !strings.EqualFold(existing.Email, normalizedEmail) && existing.Username != normalizedUsername {
			continue
		}
		if normalizedEmail != "" {
			existing.Email = normalizedEmail
		}
		if normalizedUsername != "" {
			existing.Username = normalizedUsername
		}
		if trimmedDisplayName != "" {
			existing.DisplayName = trimmedDisplayName
		}
		provider.users[id] = existing
		provider.refreshMembershipUserLocked(existing.ID)
		return existing
	}

	provider.userSequence++
	id := "user_test_" + zeroPad(provider.userSequence)
	user := User{
		ID:          id,
		Email:       normalizedEmail,
		Username:    normalizeUsername(username, id, normalizedEmail),
		DisplayName: trimmedDisplayName,
	}
	provider.users[id] = user
	return user
}

func (provider *FakeProvider) SeedOrganization(name, slug, createdBy string) Organization {
	organization, _ := provider.CreateOrganization(context.Background(), name, slug, createdBy)
	return organization
}

func (provider *FakeProvider) SeedOrganizationMembership(organizationID, userID, role string) {
	provider.mu.Lock()
	defer provider.mu.Unlock()
	provider.putMembershipLocked(organizationID, userID, role)
}

func (provider *FakeProvider) IssueToken(userID, activeOrganizationID, activeOrganizationRole string) string {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	token := "tok_test_" + zeroPad(len(provider.tokens)+1)
	provider.tokens[token] = Principal{
		UserID:                 strings.TrimSpace(userID),
		ActiveOrganizationID:   strings.TrimSpace(activeOrganizationID),
		ActiveOrganizationRole: strings.TrimSpace(activeOrganizationRole),
	}
	return token
}

func (provider *FakeProvider) AuthenticateSessionToken(_ context.Context, token string) (Principal, error) {
	provider.mu.RLock()
	principal, ok := provider.tokens[strings.TrimSpace(token)]
	if !ok {
		provider.mu.RUnlock()
		return Principal{}, ErrUnauthorized
	}
	if strings.TrimSpace(principal.ActiveOrganizationID) != "" {
		provider.mu.RUnlock()
		return principal, nil
	}

	userID := strings.TrimSpace(principal.UserID)
	var inferred OrganizationMembership
	for organizationID, memberships := range provider.membershipsByOrg {
		membership, ok := memberships[userID]
		if !ok {
			continue
		}
		if inferred.OrganizationID != "" {
			provider.mu.RUnlock()
			return principal, nil
		}
		inferred = membership
		inferred.OrganizationID = organizationID
	}
	provider.mu.RUnlock()
	if inferred.OrganizationID != "" {
		principal.ActiveOrganizationID = inferred.OrganizationID
		principal.ActiveOrganizationRole = inferred.Role
	}
	return principal, nil
}

func (provider *FakeProvider) GetUser(_ context.Context, userID string) (User, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	user, ok := provider.users[strings.TrimSpace(userID)]
	if !ok {
		return User{}, ErrUnauthorized
	}
	return user, nil
}

func (provider *FakeProvider) UpdateUserDisplayName(_ context.Context, userID string, displayName *string) (User, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	user, ok := provider.users[strings.TrimSpace(userID)]
	if !ok {
		return User{}, ErrUnauthorized
	}
	user.DisplayName = normalizeOptionalString(displayName)
	provider.users[user.ID] = user
	provider.refreshMembershipUserLocked(user.ID)
	return user, nil
}

func (provider *FakeProvider) UpdateUserUsername(_ context.Context, userID, username string) (User, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	normalizedUserID := strings.TrimSpace(userID)
	user, ok := provider.users[normalizedUserID]
	if !ok {
		return User{}, ErrUnauthorized
	}
	if err, exists := provider.usernameUpdateErrors[normalizedUserID]; exists && err != nil {
		return User{}, err
	}

	nextUsername := strings.TrimSpace(username)
	for existingUserID, existing := range provider.users {
		if existingUserID == normalizedUserID {
			continue
		}
		if strings.EqualFold(existing.Username, nextUsername) {
			return User{}, fmt.Errorf("username %q already exists", nextUsername)
		}
	}

	user.Username = nextUsername
	provider.users[normalizedUserID] = user
	provider.refreshMembershipUserLocked(normalizedUserID)
	return user, nil
}

func (provider *FakeProvider) UpdateUserAvatar(_ context.Context, userID string, fileName string, _ []byte) (User, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	user, ok := provider.users[strings.TrimSpace(userID)]
	if !ok {
		return User{}, ErrUnauthorized
	}
	user.ImageURL = "https://example.test/avatars/" + user.ID + "/" + filepath.Base(strings.TrimSpace(fileName))
	provider.users[user.ID] = user
	provider.refreshMembershipUserLocked(user.ID)
	return user, nil
}

func (provider *FakeProvider) DeleteUserAvatar(_ context.Context, userID string) (User, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	user, ok := provider.users[strings.TrimSpace(userID)]
	if !ok {
		return User{}, ErrUnauthorized
	}
	user.ImageURL = ""
	provider.users[user.ID] = user
	provider.refreshMembershipUserLocked(user.ID)
	return user, nil
}

func (provider *FakeProvider) CreateOrganization(_ context.Context, name, slug, createdBy string) (Organization, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	provider.organizationSequence++
	id := "org_test_" + zeroPad(provider.organizationSequence)
	org := Organization{
		ID:   id,
		Name: strings.TrimSpace(name),
		Slug: strings.TrimSpace(slug),
	}
	provider.organizations[id] = org
	provider.putMembershipLocked(id, strings.TrimSpace(createdBy), "org:admin")
	return org, nil
}

func (provider *FakeProvider) GetOrganization(_ context.Context, organizationID string) (Organization, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	org, ok := provider.organizations[strings.TrimSpace(organizationID)]
	if !ok {
		return Organization{}, ErrUnauthorized
	}
	return org, nil
}

func (provider *FakeProvider) ListUserOrganizations(_ context.Context, userID string) ([]OrganizationMembership, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	var memberships []OrganizationMembership
	for _, users := range provider.membershipsByOrg {
		if membership, ok := users[strings.TrimSpace(userID)]; ok {
			memberships = append(memberships, membership)
		}
	}
	return memberships, nil
}

func (provider *FakeProvider) ListOrganizationMemberships(_ context.Context, organizationID string) ([]OrganizationMembership, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	return provider.membershipsLocked(strings.TrimSpace(organizationID)), nil
}

func (provider *FakeProvider) ListOrganizationMembershipsPage(_ context.Context, organizationID string, input OrganizationMembershipListInput) (OrganizationMembershipList, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	all := provider.membershipsLocked(strings.TrimSpace(organizationID))
	filtered := make([]OrganizationMembership, 0, len(all))
	normalizedQuery := strings.ToLower(strings.TrimSpace(input.Query))
	allowedRoles := stringSet(normalizedStrings(input.Roles))
	allowedUserIDs := stringSet(normalizedStrings(input.UserIDs))
	allowedEmails := stringSet(normalizedEmails(input.EmailAddresses))
	for _, membership := range all {
		if len(allowedRoles) > 0 {
			if _, ok := allowedRoles[strings.TrimSpace(membership.Role)]; !ok {
				continue
			}
		}
		if len(allowedUserIDs) > 0 {
			if _, ok := allowedUserIDs[strings.TrimSpace(membership.UserID)]; !ok {
				continue
			}
		}
		if len(allowedEmails) > 0 {
			if _, ok := allowedEmails[normalizeRequiredEmail(membership.Email)]; !ok {
				continue
			}
		}
		if normalizedQuery != "" {
			searchable := strings.ToLower(strings.Join([]string{
				membership.Email,
				membership.Username,
				membership.DisplayName,
				membership.UserID,
			}, " "))
			if !strings.Contains(searchable, normalizedQuery) {
				continue
			}
		}
		filtered = append(filtered, membership)
	}
	totalCount := int64(len(filtered))
	offset := int(input.Offset)
	if offset < 0 {
		offset = 0
	}
	if offset >= len(filtered) {
		return OrganizationMembershipList{Memberships: []OrganizationMembership{}, TotalCount: totalCount}, nil
	}
	limit := int(input.Limit)
	if limit <= 0 {
		limit = 50
	}
	end := offset + limit
	if end > len(filtered) {
		end = len(filtered)
	}
	return OrganizationMembershipList{
		Memberships: append([]OrganizationMembership(nil), filtered[offset:end]...),
		TotalCount:  totalCount,
	}, nil
}

func (provider *FakeProvider) GetOrganizationMembership(_ context.Context, organizationID, userID string) (OrganizationMembership, bool, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	membership, ok := provider.membershipsByOrg[strings.TrimSpace(organizationID)][strings.TrimSpace(userID)]
	if !ok {
		return OrganizationMembership{}, false, nil
	}
	return membership, true, nil
}

func (provider *FakeProvider) ListOrganizationMembershipsByEmail(_ context.Context, organizationID, email string) ([]OrganizationMembership, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	normalizedEmail := normalizeRequiredEmail(email)
	var memberships []OrganizationMembership
	for _, membership := range provider.membershipsByOrg[strings.TrimSpace(organizationID)] {
		if strings.EqualFold(membership.Email, normalizedEmail) {
			memberships = append(memberships, membership)
		}
	}
	return memberships, nil
}

func (provider *FakeProvider) ListOrganizationMembershipsByEmails(_ context.Context, organizationID string, emails []string) ([]OrganizationMembership, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	allowedEmails := stringSet(normalizedEmails(emails))
	if len(allowedEmails) == 0 {
		return nil, nil
	}
	var memberships []OrganizationMembership
	for _, membership := range provider.membershipsByOrg[strings.TrimSpace(organizationID)] {
		if _, ok := allowedEmails[normalizeRequiredEmail(membership.Email)]; ok {
			memberships = append(memberships, membership)
		}
	}
	sortOrganizationMembershipsForPage(memberships)
	return memberships, nil
}

func (provider *FakeProvider) CountOrganizationMembershipsByRole(_ context.Context, organizationID, role string) (int64, error) {
	provider.mu.RLock()
	defer provider.mu.RUnlock()

	count := int64(0)
	for _, membership := range provider.membershipsByOrg[strings.TrimSpace(organizationID)] {
		if strings.TrimSpace(membership.Role) == strings.TrimSpace(role) {
			count++
		}
	}
	return count, nil
}

func (provider *FakeProvider) UpdateOrganizationMembershipRole(_ context.Context, organizationID, userID, role string) error {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	provider.putMembershipLocked(strings.TrimSpace(organizationID), strings.TrimSpace(userID), strings.TrimSpace(role))
	return nil
}

func (provider *FakeProvider) CreateOrganizationInvitation(_ context.Context, organizationID, email, role, _ string, redirectURL string) (OrganizationInvitation, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	provider.invitationSequence++
	id := "orginv_test_" + zeroPad(provider.invitationSequence)
	redirect := strings.TrimSpace(redirectURL)
	expiresAt := time.Now().UTC().Add(30 * 24 * time.Hour)
	invitation := OrganizationInvitation{
		ID:             id,
		OrganizationID: strings.TrimSpace(organizationID),
		EmailAddress:   normalizeRequiredEmail(email),
		Role:           strings.TrimSpace(role),
		Status:         "pending",
		URL:            redirect,
		ExpiresAt:      &expiresAt,
	}
	provider.invitations[id] = invitation
	return invitation, nil
}

func (provider *FakeProvider) CreateOrganizationInvitationsBulk(_ context.Context, organizationID string, invitations []BulkOrganizationInvitationInput) ([]OrganizationInvitation, error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	result := make([]OrganizationInvitation, 0, len(invitations))
	for _, candidate := range invitations {
		provider.invitationSequence++
		id := "orginv_test_" + zeroPad(provider.invitationSequence)
		redirect := strings.TrimSpace(candidate.RedirectURL)
		expiresAt := time.Now().UTC().Add(30 * 24 * time.Hour)
		invitation := OrganizationInvitation{
			ID:             id,
			OrganizationID: strings.TrimSpace(organizationID),
			EmailAddress:   normalizeRequiredEmail(candidate.EmailAddress),
			Role:           strings.TrimSpace(candidate.Role),
			Status:         "pending",
			URL:            redirect,
			ExpiresAt:      &expiresAt,
		}
		provider.invitations[id] = invitation
		result = append(result, invitation)
	}
	return result, nil
}

func (provider *FakeProvider) putMembershipLocked(organizationID, userID, role string) {
	if provider.membershipsByOrg[organizationID] == nil {
		provider.membershipsByOrg[organizationID] = map[string]OrganizationMembership{}
	}
	currentUser := provider.users[userID]
	currentOrganization := provider.organizations[organizationID]
	provider.membershipsByOrg[organizationID][userID] = OrganizationMembership{
		OrganizationID:   organizationID,
		OrganizationName: currentOrganization.Name,
		OrganizationSlug: currentOrganization.Slug,
		UserID:           userID,
		Role:             role,
		Email:            currentUser.Email,
		Username:         currentUser.Username,
		DisplayName:      currentUser.DisplayName,
		ImageURL:         currentUser.ImageURL,
	}
}

func (provider *FakeProvider) membershipsLocked(organizationID string) []OrganizationMembership {
	byUser := provider.membershipsByOrg[organizationID]
	result := make([]OrganizationMembership, 0, len(byUser))
	for _, membership := range byUser {
		result = append(result, membership)
	}
	sortOrganizationMembershipsForPage(result)
	return result
}

func (provider *FakeProvider) refreshMembershipUserLocked(userID string) {
	for organizationID := range provider.membershipsByOrg {
		if _, ok := provider.membershipsByOrg[organizationID][userID]; ok {
			provider.putMembershipLocked(organizationID, userID, provider.membershipsByOrg[organizationID][userID].Role)
		}
	}
}

func (provider *FakeProvider) SetUserUsername(userID, username string) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	normalizedUserID := strings.TrimSpace(userID)
	user, ok := provider.users[normalizedUserID]
	if !ok {
		return
	}
	user.Username = strings.TrimSpace(username)
	provider.users[normalizedUserID] = user
	provider.refreshMembershipUserLocked(normalizedUserID)
}

func (provider *FakeProvider) SetUsernameUpdateError(userID string, err error) {
	provider.mu.Lock()
	defer provider.mu.Unlock()

	provider.usernameUpdateErrors[strings.TrimSpace(userID)] = err
}
