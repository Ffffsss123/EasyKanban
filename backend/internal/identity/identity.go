package identity

import (
	"context"
	"errors"
	"time"
)

var ErrUnauthorized = errors.New("identity unauthorized")

type Principal struct {
	UserID                 string
	ActiveOrganizationID   string
	ActiveOrganizationRole string
}

type User struct {
	ID          string
	Email       string
	Username    string
	DisplayName string
	ImageURL    string
}

type Organization struct {
	ID   string
	Name string
	Slug string
}

type OrganizationMembership struct {
	OrganizationID   string
	OrganizationName string
	OrganizationSlug string
	UserID           string
	Role             string
	Email            string
	Username         string
	DisplayName      string
	ImageURL         string
}

type OrganizationInvitation struct {
	ID             string
	OrganizationID string
	EmailAddress   string
	Role           string
	Status         string
	URL            string
	ExpiresAt      *time.Time
}

type OrganizationMembershipListInput struct {
	Limit          int64
	Offset         int64
	Query          string
	Roles          []string
	UserIDs        []string
	EmailAddresses []string
}

type OrganizationMembershipList struct {
	Memberships []OrganizationMembership
	TotalCount  int64
}

type BulkOrganizationInvitationInput struct {
	EmailAddress  string
	Role          string
	InviterUserID string
	RedirectURL   string
}

type Provider interface {
	AuthenticateSessionToken(ctx context.Context, token string) (Principal, error)
	GetUser(ctx context.Context, userID string) (User, error)
	UpdateUserDisplayName(ctx context.Context, userID string, displayName *string) (User, error)
	UpdateUserUsername(ctx context.Context, userID, username string) (User, error)
	UpdateUserAvatar(ctx context.Context, userID string, fileName string, payload []byte) (User, error)
	DeleteUserAvatar(ctx context.Context, userID string) (User, error)
	CreateOrganization(ctx context.Context, name, slug, createdBy string) (Organization, error)
	GetOrganization(ctx context.Context, organizationID string) (Organization, error)
	ListUserOrganizations(ctx context.Context, userID string) ([]OrganizationMembership, error)
	ListOrganizationMemberships(ctx context.Context, organizationID string) ([]OrganizationMembership, error)
	ListOrganizationMembershipsPage(ctx context.Context, organizationID string, input OrganizationMembershipListInput) (OrganizationMembershipList, error)
	GetOrganizationMembership(ctx context.Context, organizationID, userID string) (OrganizationMembership, bool, error)
	ListOrganizationMembershipsByEmail(ctx context.Context, organizationID, email string) ([]OrganizationMembership, error)
	ListOrganizationMembershipsByEmails(ctx context.Context, organizationID string, emails []string) ([]OrganizationMembership, error)
	CountOrganizationMembershipsByRole(ctx context.Context, organizationID, role string) (int64, error)
	UpdateOrganizationMembershipRole(ctx context.Context, organizationID, userID, role string) error
	CreateOrganizationInvitation(ctx context.Context, organizationID, email, role, inviterUserID, redirectURL string) (OrganizationInvitation, error)
	CreateOrganizationInvitationsBulk(ctx context.Context, organizationID string, invitations []BulkOrganizationInvitationInput) ([]OrganizationInvitation, error)
}
