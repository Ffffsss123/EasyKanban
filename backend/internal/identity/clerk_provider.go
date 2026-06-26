package identity

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwks"
	clerkjwt "github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/clerk/clerk-sdk-go/v2/organization"
	"github.com/clerk/clerk-sdk-go/v2/organizationinvitation"
	"github.com/clerk/clerk-sdk-go/v2/organizationmembership"
	"github.com/clerk/clerk-sdk-go/v2/user"
)

type ClerkProvider struct {
	jwksClient *jwks.Client

	mu   sync.RWMutex
	keys map[string]cachedJWK
}

type cachedJWK struct {
	key       *clerk.JSONWebKey
	expiresAt time.Time
}

func NewClerkProvider(secretKey string) *ClerkProvider {
	clerk.SetKey(strings.TrimSpace(secretKey))
	return &ClerkProvider{
		keys: map[string]cachedJWK{},
	}
}

func (provider *ClerkProvider) AuthenticateSessionToken(ctx context.Context, token string) (Principal, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return Principal{}, ErrUnauthorized
	}

	decoded, err := clerkjwt.Decode(ctx, &clerkjwt.DecodeParams{Token: token})
	if err != nil {
		return Principal{}, ErrUnauthorized
	}
	key, err := provider.jsonWebKey(ctx, decoded.KeyID)
	if err != nil {
		return Principal{}, ErrUnauthorized
	}
	claims, err := clerkjwt.Verify(ctx, &clerkjwt.VerifyParams{
		Token:      token,
		JWK:        key,
		JWKSClient: provider.jwksClient,
	})
	if err != nil {
		return Principal{}, ErrUnauthorized
	}
	if strings.TrimSpace(claims.Subject) == "" {
		return Principal{}, ErrUnauthorized
	}

	return Principal{
		UserID:                 claims.Subject,
		ActiveOrganizationID:   strings.TrimSpace(claims.ActiveOrganizationID),
		ActiveOrganizationRole: strings.TrimSpace(claims.ActiveOrganizationRole),
	}, nil
}

func (provider *ClerkProvider) GetUser(ctx context.Context, userID string) (User, error) {
	resource, err := user.Get(ctx, strings.TrimSpace(userID))
	if err != nil {
		return User{}, err
	}
	return userFromClerk(resource), nil
}

func (provider *ClerkProvider) UpdateUserDisplayName(ctx context.Context, userID string, displayName *string) (User, error) {
	existing, err := user.Get(ctx, strings.TrimSpace(userID))
	if err != nil {
		return User{}, err
	}
	metadataValue := parseMetadata(existing.UnsafeMetadata)
	if value := normalizeOptionalString(displayName); value == "" {
		delete(metadataValue, "display_name")
	} else {
		metadataValue["display_name"] = value
	}
	rawMetadata, err := json.Marshal(metadataValue)
	if err != nil {
		return User{}, err
	}
	resource, err := user.Update(ctx, strings.TrimSpace(userID), &user.UpdateParams{
		UnsafeMetadata: clerk.JSONRawMessage(rawMetadata),
	})
	if err != nil {
		return User{}, err
	}
	return userFromClerk(resource), nil
}

func (provider *ClerkProvider) UpdateUserUsername(ctx context.Context, userID, username string) (User, error) {
	resource, err := user.Update(ctx, strings.TrimSpace(userID), &user.UpdateParams{
		Username: new(strings.TrimSpace(username)),
	})
	if err != nil {
		return User{}, err
	}
	return userFromClerk(resource), nil
}

func (provider *ClerkProvider) UpdateUserAvatar(ctx context.Context, userID string, fileName string, payload []byte) (User, error) {
	_ = fileName
	reader := multipartFileFromBytes(payload)
	resource, err := user.UpdateProfileImage(ctx, strings.TrimSpace(userID), &user.UpdateProfileImageParams{
		File: reader,
	})
	if err != nil {
		return User{}, err
	}
	return userFromClerk(resource), nil
}

func (provider *ClerkProvider) DeleteUserAvatar(ctx context.Context, userID string) (User, error) {
	resource, err := user.DeleteProfileImage(ctx, strings.TrimSpace(userID))
	if err != nil {
		return User{}, err
	}
	return userFromClerk(resource), nil
}

func (provider *ClerkProvider) CreateOrganization(ctx context.Context, name, slug, createdBy string) (Organization, error) {
	resource, err := organization.Create(ctx, &organization.CreateParams{
		Name:      new(strings.TrimSpace(name)),
		Slug:      new(strings.TrimSpace(slug)),
		CreatedBy: new(strings.TrimSpace(createdBy)),
	})
	if err != nil {
		return Organization{}, err
	}
	return organizationFromClerk(resource), nil
}

func (provider *ClerkProvider) GetOrganization(ctx context.Context, organizationID string) (Organization, error) {
	resource, err := organization.Get(ctx, strings.TrimSpace(organizationID))
	if err != nil {
		return Organization{}, err
	}
	return organizationFromClerk(resource), nil
}

func (provider *ClerkProvider) ListUserOrganizations(ctx context.Context, userID string) ([]OrganizationMembership, error) {
	limit := int64(500)
	list, err := user.ListOrganizationMemberships(ctx, strings.TrimSpace(userID), &user.ListOrganizationMembershipsParams{
		ListParams: clerk.ListParams{Limit: &limit},
	})
	if err != nil {
		return nil, err
	}
	return organizationMembershipsFromClerk(list.OrganizationMemberships, strings.TrimSpace(userID)), nil
}

func (provider *ClerkProvider) ListOrganizationMemberships(ctx context.Context, organizationID string) ([]OrganizationMembership, error) {
	limit := int64(500)
	list, err := organizationmembership.List(ctx, &organizationmembership.ListParams{
		ListParams:     clerk.ListParams{Limit: &limit},
		OrganizationID: strings.TrimSpace(organizationID),
	})
	if err != nil {
		return nil, err
	}
	return organizationMembershipsFromClerk(list.OrganizationMemberships, ""), nil
}

func (provider *ClerkProvider) ListOrganizationMembershipsPage(ctx context.Context, organizationID string, input OrganizationMembershipListInput) (OrganizationMembershipList, error) {
	limit := input.Limit
	if limit <= 0 {
		limit = 50
	}
	offset := max(input.Offset, 0)
	params := &organizationmembership.ListParams{
		ListParams: clerk.ListParams{
			Limit:  &limit,
			Offset: &offset,
		},
		OrganizationID: strings.TrimSpace(organizationID),
	}
	if query := strings.TrimSpace(input.Query); query != "" {
		params.Query = new(query)
	}
	if len(input.Roles) > 0 {
		params.Roles = normalizedStrings(input.Roles)
	}
	if len(input.UserIDs) > 0 {
		params.UserIDs = normalizedStrings(input.UserIDs)
	}
	if len(input.EmailAddresses) > 0 {
		params.EmailAddresses = normalizedEmails(input.EmailAddresses)
	}
	list, err := organizationmembership.List(ctx, params)
	if err != nil {
		return OrganizationMembershipList{}, err
	}
	return OrganizationMembershipList{
		Memberships: organizationMembershipsFromClerk(list.OrganizationMemberships, ""),
		TotalCount:  list.TotalCount,
	}, nil
}

func (provider *ClerkProvider) GetOrganizationMembership(ctx context.Context, organizationID, userID string) (OrganizationMembership, bool, error) {
	list, err := provider.ListOrganizationMembershipsPage(ctx, organizationID, OrganizationMembershipListInput{
		Limit:   1,
		UserIDs: []string{userID},
	})
	if err != nil {
		return OrganizationMembership{}, false, err
	}
	if len(list.Memberships) == 0 {
		return OrganizationMembership{}, false, nil
	}
	return list.Memberships[0], true, nil
}

func (provider *ClerkProvider) ListOrganizationMembershipsByEmail(ctx context.Context, organizationID, email string) ([]OrganizationMembership, error) {
	limit := int64(100)
	normalizedEmail := strings.ToLower(strings.TrimSpace(email))
	list, err := organizationmembership.List(ctx, &organizationmembership.ListParams{
		ListParams:     clerk.ListParams{Limit: &limit},
		OrganizationID: strings.TrimSpace(organizationID),
		EmailAddresses: []string{normalizedEmail},
	})
	if err != nil {
		return nil, err
	}
	return organizationMembershipsFromClerk(list.OrganizationMemberships, ""), nil
}

func (provider *ClerkProvider) ListOrganizationMembershipsByEmails(ctx context.Context, organizationID string, emails []string) ([]OrganizationMembership, error) {
	normalized := normalizedEmails(emails)
	if len(normalized) == 0 {
		return nil, nil
	}
	limit := int64(len(normalized))
	list, err := organizationmembership.List(ctx, &organizationmembership.ListParams{
		ListParams:     clerk.ListParams{Limit: &limit},
		OrganizationID: strings.TrimSpace(organizationID),
		EmailAddresses: normalized,
	})
	if err != nil {
		return nil, err
	}
	return organizationMembershipsFromClerk(list.OrganizationMemberships, ""), nil
}

func (provider *ClerkProvider) CountOrganizationMembershipsByRole(ctx context.Context, organizationID, role string) (int64, error) {
	limit := int64(1)
	list, err := organizationmembership.List(ctx, &organizationmembership.ListParams{
		ListParams: clerk.ListParams{
			Limit: &limit,
		},
		OrganizationID: strings.TrimSpace(organizationID),
		Roles:          []string{strings.TrimSpace(role)},
	})
	if err != nil {
		return 0, err
	}
	return list.TotalCount, nil
}

func (provider *ClerkProvider) UpdateOrganizationMembershipRole(ctx context.Context, organizationID, userID, role string) error {
	_, err := organizationmembership.Update(ctx, &organizationmembership.UpdateParams{
		OrganizationID: strings.TrimSpace(organizationID),
		UserID:         strings.TrimSpace(userID),
		Role:           new(strings.TrimSpace(role)),
	})
	return err
}

func (provider *ClerkProvider) CreateOrganizationInvitation(ctx context.Context, organizationID, email, role, inviterUserID, redirectURL string) (OrganizationInvitation, error) {
	redirect := strings.TrimSpace(redirectURL)
	params := &organizationinvitation.CreateParams{
		OrganizationID: strings.TrimSpace(organizationID),
		EmailAddress:   new(strings.ToLower(strings.TrimSpace(email))),
		Role:           new(strings.TrimSpace(role)),
		InviterUserID:  new(strings.TrimSpace(inviterUserID)),
	}
	if redirect != "" {
		params.RedirectURL = new(redirect)
	}
	resource, err := organizationinvitation.Create(ctx, params)
	if err != nil {
		return OrganizationInvitation{}, err
	}
	return organizationInvitationFromClerk(resource), nil
}

type organizationInvitationBulkResponse struct {
	clerk.APIResource
	Invitations []*clerk.OrganizationInvitation
}

func (response *organizationInvitationBulkResponse) UnmarshalJSON(data []byte) error {
	return json.Unmarshal(data, &response.Invitations)
}

type organizationInvitationBulkParams struct {
	clerk.APIParams
	invitations []map[string]string
}

func (params *organizationInvitationBulkParams) MarshalJSON() ([]byte, error) {
	return json.Marshal(params.invitations)
}

func (provider *ClerkProvider) CreateOrganizationInvitationsBulk(ctx context.Context, organizationID string, invitations []BulkOrganizationInvitationInput) ([]OrganizationInvitation, error) {
	if len(invitations) == 0 {
		return nil, nil
	}
	path, err := clerk.JoinPath("/organizations", strings.TrimSpace(organizationID), "/invitations/bulk")
	if err != nil {
		return nil, err
	}
	payload := make([]map[string]string, 0, len(invitations))
	for _, invitation := range invitations {
		entry := map[string]string{
			"email_address":   normalizeRequiredEmail(invitation.EmailAddress),
			"role":            strings.TrimSpace(invitation.Role),
			"inviter_user_id": strings.TrimSpace(invitation.InviterUserID),
		}
		if redirect := strings.TrimSpace(invitation.RedirectURL); redirect != "" {
			entry["redirect_url"] = redirect
		}
		payload = append(payload, entry)
	}
	req := clerk.NewAPIRequest("POST", path)
	req.SetParams(&organizationInvitationBulkParams{invitations: payload})
	response := &organizationInvitationBulkResponse{}
	if err := clerk.GetBackend().Call(ctx, req, response); err != nil {
		return nil, err
	}
	result := make([]OrganizationInvitation, 0, len(response.Invitations))
	for _, resource := range response.Invitations {
		result = append(result, organizationInvitationFromClerk(resource))
	}
	return result, nil
}

func (provider *ClerkProvider) jsonWebKey(ctx context.Context, keyID string) (*clerk.JSONWebKey, error) {
	provider.mu.RLock()
	cached, ok := provider.keys[keyID]
	provider.mu.RUnlock()
	if ok && cached.key != nil && cached.expiresAt.After(time.Now().UTC()) {
		return cached.key, nil
	}

	key, err := clerkjwt.GetJSONWebKey(ctx, &clerkjwt.GetJSONWebKeyParams{
		KeyID:      strings.TrimSpace(keyID),
		JWKSClient: provider.jwksClient,
	})
	if err != nil {
		return nil, err
	}

	provider.mu.Lock()
	provider.keys[keyID] = cachedJWK{
		key:       key,
		expiresAt: time.Now().UTC().Add(time.Hour),
	}
	provider.mu.Unlock()
	return key, nil
}
