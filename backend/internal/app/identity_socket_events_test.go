package app

import (
	"context"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
	"kompleteflow/backend/internal/ws"
)

func TestUploadAvatarForActorPublishesAvatarSocketEvent(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	projectEvents := ws.NewLocalProjectEventBus()
	provider := identity.NewFakeProvider()
	service := NewService(persistence, projectEvents, WithIdentityProvider(provider))

	user := provider.SeedUser("rocky@example.com", "rockyshi", "Rocky")
	project := domain.Project{
		ID:        "prj_001",
		CompanyID: "org_001",
		Name:      "KompleteFlow Launch",
		KeyPrefix: "MFL",
		CreatedAt: now,
		UpdatedAt: now,
	}
	unrelatedProject := domain.Project{
		ID:        "prj_002",
		CompanyID: "org_001",
		Name:      "Unrelated",
		KeyPrefix: "MIS",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateProject(project)
	persistence.CreateProject(unrelatedProject)
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID:   project.ID,
		UserID:      user.ID,
		Role:        domain.ProjectRoleMember,
		CreatedAt:   now,
		UpdatedAt:   now,
		DisplayName: new(user.DisplayName),
		Username:    new(user.Username),
		Email:       new(user.Email),
	})

	subscriber := projectEvents.Subscribe(project.ID)
	defer projectEvents.Unsubscribe(project.ID, subscriber)
	unrelatedSubscriber := projectEvents.Subscribe(unrelatedProject.ID)
	defer projectEvents.Unsubscribe(unrelatedProject.ID, unrelatedSubscriber)

	updated, err := service.UploadAvatarForActor(context.Background(), Actor{
		User: domain.User{
			ID:          user.ID,
			Username:    user.Username,
			DisplayName: new(user.DisplayName),
			Email:       user.Email,
			CreatedAt:   now,
			UpdatedAt:   now,
		},
	}, UploadAvatarInput{
		FileName: "avatar.png",
		Data:     []byte("avatar"),
	})
	if err != nil {
		t.Fatalf("UploadAvatarForActor() error = %v", err)
	}
	if updated.AvatarURL == nil || *updated.AvatarURL == "" {
		t.Fatalf("expected avatar url to be persisted, got %#v", updated.AvatarURL)
	}

	select {
	case event := <-subscriber.Events:
		if event.Type != "project.member.avatar.updated" {
			t.Fatalf("event type = %q, want %q", event.Type, "project.member.avatar.updated")
		}
		payload, ok := event.Payload.(map[string]any)
		if !ok {
			t.Fatalf("payload type = %T, want map[string]any", event.Payload)
		}
		if got := payload["user_id"]; got != user.ID {
			t.Fatalf("payload user_id = %#v, want %q", got, user.ID)
		}
	default:
		t.Fatal("expected websocket event for avatar update")
	}

	select {
	case event := <-unrelatedSubscriber.Events:
		t.Fatalf("unexpected websocket event for unrelated project: %#v", event)
	default:
	}
}

func TestRemoveAvatarForActorPublishesAvatarSocketEvent(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	projectEvents := ws.NewLocalProjectEventBus()
	provider := identity.NewFakeProvider()
	service := NewService(persistence, projectEvents, WithIdentityProvider(provider))

	user := provider.SeedUser("rocky@example.com", "rockyshi", "Rocky")
	seeded, err := provider.UpdateUserAvatar(context.Background(), user.ID, "old.png", []byte("old"))
	if err != nil {
		t.Fatalf("seed avatar: %v", err)
	}
	if _, err := service.syncIdentityUserProjection(seeded); err != nil {
		t.Fatalf("syncIdentityUserProjection() error = %v", err)
	}

	project := domain.Project{
		ID:        "prj_001",
		CompanyID: "org_001",
		Name:      "KompleteFlow Launch",
		KeyPrefix: "MFL",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateProject(project)
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID: project.ID,
		UserID:    user.ID,
		Role:      domain.ProjectRoleMember,
		CreatedAt: now,
		UpdatedAt: now,
	})

	subscriber := projectEvents.Subscribe(project.ID)
	defer projectEvents.Unsubscribe(project.ID, subscriber)

	updated, err := service.RemoveAvatarForActor(context.Background(), Actor{
		User: domain.User{
			ID:          user.ID,
			Username:    user.Username,
			DisplayName: new(user.DisplayName),
			Email:       user.Email,
			AvatarURL:   new(seeded.ImageURL),
			CreatedAt:   now,
			UpdatedAt:   now,
		},
	})
	if err != nil {
		t.Fatalf("RemoveAvatarForActor() error = %v", err)
	}
	if updated.AvatarURL != nil {
		t.Fatalf("expected avatar url to be cleared, got %#v", updated.AvatarURL)
	}

	select {
	case event := <-subscriber.Events:
		if event.Type != "project.member.avatar.updated" {
			t.Fatalf("event type = %q, want %q", event.Type, "project.member.avatar.updated")
		}
		payload, ok := event.Payload.(map[string]any)
		if !ok {
			t.Fatalf("payload type = %T, want map[string]any", event.Payload)
		}
		if got := payload["user_id"]; got != user.ID {
			t.Fatalf("payload user_id = %#v, want %q", got, user.ID)
		}
	default:
		t.Fatal("expected websocket event for avatar removal")
	}
}
