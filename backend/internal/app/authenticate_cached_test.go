package app

import (
	"context"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

type countingIdentityProvider struct {
	*identity.FakeProvider
	getUserCalls                    int
	listUserOrganizationsCalls      int
	listOrganizationMembershipCalls int
}

func (provider *countingIdentityProvider) GetUser(ctx context.Context, userID string) (identity.User, error) {
	provider.getUserCalls++
	return provider.FakeProvider.GetUser(ctx, userID)
}

func (provider *countingIdentityProvider) ListUserOrganizations(ctx context.Context, userID string) ([]identity.OrganizationMembership, error) {
	provider.listUserOrganizationsCalls++
	return provider.FakeProvider.ListUserOrganizations(ctx, userID)
}

func (provider *countingIdentityProvider) ListOrganizationMemberships(ctx context.Context, organizationID string) ([]identity.OrganizationMembership, error) {
	provider.listOrganizationMembershipCalls++
	return provider.FakeProvider.ListOrganizationMemberships(ctx, organizationID)
}

func (provider *countingIdentityProvider) reset() {
	provider.getUserCalls = 0
	provider.listUserOrganizationsCalls = 0
	provider.listOrganizationMembershipCalls = 0
}

func TestAuthenticateCachedUsesStoredProjection(t *testing.T) {
	provider := &countingIdentityProvider{FakeProvider: identity.NewFakeProvider()}
	user := provider.SeedUser("owner@example.com", "owner", "Owner")
	org := provider.SeedOrganization("Owner Co", "owner-co", user.ID)
	token := provider.IssueToken(user.ID, org.ID, "org:admin")

	service := NewService(
		newTestStore(time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)),
		nil,
		WithIdentityProvider(provider),
	)

	if _, err := service.AuthenticateCached(context.Background(), token); err != nil {
		t.Fatalf("initial authenticate: %v", err)
	}

	provider.reset()

	actor, err := service.AuthenticateCached(context.Background(), token)
	if err != nil {
		t.Fatalf("authenticate cached: %v", err)
	}
	if actor.User.ID != user.ID {
		t.Fatalf("actor user id = %q", actor.User.ID)
	}
	if provider.getUserCalls != 0 {
		t.Fatalf("expected cached auth to skip GetUser, got %d calls", provider.getUserCalls)
	}
	if provider.listUserOrganizationsCalls != 0 {
		t.Fatalf(
			"expected cached auth to skip ListUserOrganizations, got %d calls",
			provider.listUserOrganizationsCalls,
		)
	}
	if provider.listOrganizationMembershipCalls != 0 {
		t.Fatalf(
			"expected cached auth to skip ListOrganizationMemberships, got %d calls",
			provider.listOrganizationMembershipCalls,
		)
	}
}

func TestAuthenticateCachedFallsBackWhenProjectionIsMissing(t *testing.T) {
	provider := &countingIdentityProvider{FakeProvider: identity.NewFakeProvider()}
	user := provider.SeedUser("owner@example.com", "owner", "Owner")
	org := provider.SeedOrganization("Owner Co", "owner-co", user.ID)
	token := provider.IssueToken(user.ID, org.ID, "org:admin")

	service := NewService(
		newTestStore(time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)),
		nil,
		WithIdentityProvider(provider),
	)

	actor, err := service.AuthenticateCached(context.Background(), token)
	if err != nil {
		t.Fatalf("authenticate cached: %v", err)
	}
	if actor.User.ID != user.ID {
		t.Fatalf("actor user id = %q", actor.User.ID)
	}
	if provider.getUserCalls == 0 {
		t.Fatal("expected fallback auth to call GetUser")
	}
	if provider.listUserOrganizationsCalls == 0 {
		t.Fatal("expected fallback auth to call ListUserOrganizations")
	}
	if provider.listOrganizationMembershipCalls != 0 {
		t.Fatal("expected fallback auth to avoid ListOrganizationMemberships")
	}
}

func TestAuthenticateCachedRefreshesWhenTokenRoleDiffersFromProjection(t *testing.T) {
	provider := &countingIdentityProvider{FakeProvider: identity.NewFakeProvider()}
	user := provider.SeedUser("owner@example.com", "owner", "Owner")
	org := provider.SeedOrganization("Owner Co", "owner-co", user.ID)
	adminToken := provider.IssueToken(user.ID, org.ID, "org:admin")

	persistence := newTestStore(time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC))
	service := NewService(
		persistence,
		nil,
		WithIdentityProvider(provider),
	)

	if _, err := service.AuthenticateCached(context.Background(), adminToken); err != nil {
		t.Fatalf("initial authenticate: %v", err)
	}

	if err := provider.UpdateOrganizationMembershipRole(context.Background(), org.ID, user.ID, "org:member"); err != nil {
		t.Fatalf("update identity role: %v", err)
	}
	memberToken := provider.IssueToken(user.ID, org.ID, "org:member")
	provider.reset()

	actor, err := service.AuthenticateCached(context.Background(), memberToken)
	if err != nil {
		t.Fatalf("authenticate cached: %v", err)
	}
	if actor.ActiveCompanyRole != domain.CompanyRoleUser {
		t.Fatalf("actor active company role = %q, want user", actor.ActiveCompanyRole)
	}
	membership, ok := persistence.CompanyMembership(org.ID, user.ID)
	if !ok {
		t.Fatal("missing synced company membership")
	}
	if membership.Role != domain.CompanyRoleUser {
		t.Fatalf("stored company role = %q, want user", membership.Role)
	}
	if provider.getUserCalls == 0 {
		t.Fatal("expected role mismatch to refresh identity user")
	}
	if provider.listUserOrganizationsCalls == 0 {
		t.Fatal("expected role mismatch to refresh organization memberships")
	}
}

func TestAuthenticateCachedReusesExistingUserWithSameEmail(t *testing.T) {
	provider := &countingIdentityProvider{FakeProvider: identity.NewFakeProvider()}
	recreatedUser := provider.SeedUser("owner@example.com", "owner-new", "Owner New")
	org := provider.SeedOrganization("Owner Co", "owner-co", recreatedUser.ID)
	token := provider.IssueToken(recreatedUser.ID, org.ID, "org:admin")

	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	persistence.CreateUser(domain.User{
		ID:        "user_old",
		Username:  "owner-old",
		Email:     "owner@example.com",
		CreatedAt: now.Add(-time.Hour),
		UpdatedAt: now.Add(-time.Hour),
	})
	persistence.CreateCompany(domain.Company{
		ID:        org.ID,
		Name:      org.Name,
		Slug:      org.Slug,
		CreatedAt: now.Add(-time.Hour),
		UpdatedAt: now.Add(-time.Hour),
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: org.ID,
		UserID:    "user_old",
		Role:      domain.CompanyRoleAdmin,
		CreatedAt: now.Add(-time.Hour),
		UpdatedAt: now.Add(-time.Hour),
	})
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID:  "prj_old",
		UserID:     "user_old",
		Role:       domain.ProjectRoleManager,
		InvitedBy:  "user_old",
		InvitedVia: "identity",
		CreatedAt:  now.Add(-time.Hour),
		UpdatedAt:  now.Add(-time.Hour),
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:       "user_old",
		EmailEnabled: true,
		UpdatedAt:    now.Add(-time.Hour),
	})
	persistence.UpsertPushToken(domain.PushToken{
		Token:      "expo-token",
		UserID:     "user_old",
		Platform:   "ios",
		Enabled:    true,
		CreatedAt:  now.Add(-time.Hour),
		UpdatedAt:  now.Add(-time.Hour),
		LastSeenAt: now.Add(-time.Hour),
	})

	service := NewService(
		persistence,
		nil,
		WithIdentityProvider(provider),
	)

	actor, err := service.AuthenticateCached(context.Background(), token)
	if err != nil {
		t.Fatalf("authenticate cached: %v", err)
	}
	if actor.User.ID != recreatedUser.ID {
		t.Fatalf("actor user id = %q, want recreated identity id", actor.User.ID)
	}
	if actor.User.Username != "owner-new" {
		t.Fatalf("actor username = %q, want updated identity username", actor.User.Username)
	}
	if _, ok := persistence.User("user_old"); ok {
		t.Fatalf("kept stale local user id")
	}
	if _, ok := persistence.User(recreatedUser.ID); !ok {
		t.Fatalf("missing user under recreated identity id %q", recreatedUser.ID)
	}
	if _, ok := persistence.CompanyMembership(org.ID, recreatedUser.ID); !ok {
		t.Fatalf("missing company membership for recreated identity id")
	}
	if _, ok := persistence.CompanyMembership(org.ID, "user_old"); ok {
		t.Fatalf("kept company membership for stale local user id")
	}
	projectMembership, ok := persistence.ProjectMembership("prj_old", recreatedUser.ID)
	if !ok {
		t.Fatalf("missing project membership for recreated identity id")
	}
	if projectMembership.InvitedBy != recreatedUser.ID {
		t.Fatalf("project membership invited by = %q, want recreated identity id", projectMembership.InvitedBy)
	}
	if preferences, ok := persistence.NotificationPreferences(recreatedUser.ID); !ok || !preferences.EmailEnabled {
		t.Fatalf("missing notification preferences for recreated identity id")
	}
	if _, ok := persistence.NotificationPreferences("user_old"); ok {
		t.Fatalf("kept notification preferences for stale local user id")
	}
	if tokens := persistence.PushTokensForUser(recreatedUser.ID); len(tokens) != 1 || tokens[0].Token != "expo-token" {
		t.Fatalf("push tokens for recreated identity id = %#v, want expo-token", tokens)
	}
}
