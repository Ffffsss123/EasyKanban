package app

import (
	"context"
	"errors"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

func TestAuthenticateProjectsGeneratedUsernameWhenIdentityUserIsMissingOne(t *testing.T) {
	provider := identity.NewFakeProvider()
	user := provider.SeedUser("alpha@example.com", "alpha", "Alpha User")
	provider.SetUserUsername(user.ID, "")
	provider.SetUsernameUpdateError(user.ID, errors.New("username updates disabled"))
	company := provider.SeedOrganization("Alpha Co", "alpha-co", user.ID)
	token := provider.IssueToken(user.ID, company.ID, "org:admin")

	service := NewService(
		newTestStore(time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)),
		nil,
		WithIdentityProvider(provider),
	)

	actor, err := service.AuthenticateCached(context.Background(), token)
	if err != nil {
		t.Fatalf("authenticate: %v", err)
	}
	if actor.User.Username != "alpha" {
		t.Fatalf("actor username = %q", actor.User.Username)
	}

	identityUser, err := provider.GetUser(context.Background(), user.ID)
	if err != nil {
		t.Fatalf("get identity user: %v", err)
	}
	if identityUser.Username != "" {
		t.Fatalf("identity username = %q, want Clerk username to remain unchanged", identityUser.Username)
	}
}

func TestBackfillMissingUsernamesUsesDeterministicSuffixAndContinuesAfterFailures(t *testing.T) {
	provider := identity.NewFakeProvider()
	holder := provider.SeedUser("holder@example.com", "alex", "Holder")
	missing := provider.SeedUser("other@example.com", "other", "Other")
	failing := provider.SeedUser("fail@example.com", "fail", "Fail")

	provider.SetUserUsername(missing.ID, "")
	provider.SetUserUsername(failing.ID, "")
	provider.SetUsernameUpdateError(failing.ID, errors.New("clerk unavailable"))

	now := time.Date(2026, time.April, 14, 8, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	persistence.CreateUser(domain.User{
		ID:        holder.ID,
		Username:  holder.Username,
		Email:     holder.Email,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.CreateUser(domain.User{
		ID:        missing.ID,
		Username:  "alex",
		Email:     missing.Email,
		CreatedAt: now.Add(time.Second),
		UpdatedAt: now.Add(time.Second),
	})
	persistence.CreateUser(domain.User{
		ID:        failing.ID,
		Username:  "fail",
		Email:     failing.Email,
		CreatedAt: now.Add(2 * time.Second),
		UpdatedAt: now.Add(2 * time.Second),
	})

	service := NewService(persistence, nil, WithIdentityProvider(provider))

	report, err := service.BackfillMissingUsernames(context.Background())
	if err != nil {
		t.Fatalf("backfill usernames: %v", err)
	}
	if report.Scanned != 3 || report.Updated != 1 || report.Skipped != 1 || report.Failed != 1 {
		t.Fatalf("unexpected report: %#v", report)
	}
	if len(report.Failures) != 1 || report.Failures[0].UserID != failing.ID {
		t.Fatalf("unexpected failures: %#v", report.Failures)
	}

	updatedUser, ok := persistence.User(missing.ID)
	if !ok {
		t.Fatal("expected updated local user")
	}
	if updatedUser.Username != "alex-000002" {
		t.Fatalf("updated username = %q", updatedUser.Username)
	}

	identityUser, err := provider.GetUser(context.Background(), missing.ID)
	if err != nil {
		t.Fatalf("get missing identity user: %v", err)
	}
	if identityUser.Username != "alex-000002" {
		t.Fatalf("identity username = %q", identityUser.Username)
	}
}

func TestBackfillMissingUsernamesIsIdempotent(t *testing.T) {
	provider := identity.NewFakeProvider()
	user := provider.SeedUser("owner@example.com", "owner", "Owner")
	provider.SetUserUsername(user.ID, "")

	now := time.Date(2026, time.April, 14, 8, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	persistence.CreateUser(domain.User{
		ID:        user.ID,
		Username:  "owner",
		Email:     user.Email,
		CreatedAt: now,
		UpdatedAt: now,
	})

	service := NewService(persistence, nil, WithIdentityProvider(provider))

	first, err := service.BackfillMissingUsernames(context.Background())
	if err != nil {
		t.Fatalf("first backfill: %v", err)
	}
	if first.Updated != 1 || first.Skipped != 0 || first.Failed != 0 {
		t.Fatalf("unexpected first report: %#v", first)
	}

	second, err := service.BackfillMissingUsernames(context.Background())
	if err != nil {
		t.Fatalf("second backfill: %v", err)
	}
	if second.Updated != 0 || second.Skipped != 1 || second.Failed != 0 {
		t.Fatalf("unexpected second report: %#v", second)
	}
}
