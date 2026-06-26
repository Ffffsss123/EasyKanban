package app

import (
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestBootstrapSessionForActorIncludesActiveCompanyOverview(t *testing.T) {
	now := time.Date(2026, time.April, 24, 8, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actor := seedBootstrapFixture(persistence, now, domain.CompanyRoleAdmin)

	bootstrap, err := service.BootstrapSessionForActor(actor)
	if err != nil {
		t.Fatalf("bootstrap session: %v", err)
	}
	if bootstrap.User.ID != actor.User.ID {
		t.Fatalf("user id = %q, want %q", bootstrap.User.ID, actor.User.ID)
	}
	if bootstrap.ActiveCompanyID == nil || *bootstrap.ActiveCompanyID != "org_alpha" {
		t.Fatalf("active company id = %#v", bootstrap.ActiveCompanyID)
	}
	if len(bootstrap.Companies) != 1 {
		t.Fatalf("companies count = %d, want 1", len(bootstrap.Companies))
	}
	if bootstrap.NotificationPrefs.UserID != actor.User.ID {
		t.Fatalf("notification prefs user id = %q", bootstrap.NotificationPrefs.UserID)
	}
	if bootstrap.ActiveCompanyOverview == nil {
		t.Fatal("expected active company overview")
	}
	if len(bootstrap.ActiveCompanyOverview.Projects) != 1 {
		t.Fatalf("projects count = %d, want 1", len(bootstrap.ActiveCompanyOverview.Projects))
	}
	if len(bootstrap.ActiveCompanyOverview.Reports) != 1 {
		t.Fatalf("reports count = %d, want 1", len(bootstrap.ActiveCompanyOverview.Reports))
	}
	report := bootstrap.ActiveCompanyOverview.Reports[0]
	if report.ProjectID != "prj_alpha" || report.ItemCount != 2 || report.CompletionPct != 50 {
		t.Fatalf("unexpected report = %#v", report)
	}
}

func TestBootstrapSessionForActorAllowsNoActiveCompany(t *testing.T) {
	now := time.Date(2026, time.April, 24, 8, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actor := seedBootstrapFixture(persistence, now, domain.CompanyRoleAdmin)
	actor.ActiveCompanyID = ""
	actor.ActiveCompanyRole = ""

	bootstrap, err := service.BootstrapSessionForActor(actor)
	if err != nil {
		t.Fatalf("bootstrap session: %v", err)
	}
	if bootstrap.ActiveCompanyID != nil {
		t.Fatalf("active company id = %#v, want nil", bootstrap.ActiveCompanyID)
	}
	if bootstrap.ActiveCompanyOverview != nil {
		t.Fatalf("active company overview = %#v, want nil", bootstrap.ActiveCompanyOverview)
	}
	if len(bootstrap.Companies) != 1 {
		t.Fatalf("companies count = %d, want 1", len(bootstrap.Companies))
	}
}

func seedBootstrapFixture(persistence *testStore, now time.Time, role domain.CompanyRole) Actor {
	user := domain.User{
		ID:        "usr_alpha",
		Username:  "alpha",
		Email:     "alpha@example.com",
		CreatedAt: now,
		UpdatedAt: now,
	}
	persistence.CreateUser(user)
	persistence.CreateCompany(domain.Company{
		ID:        "org_alpha",
		Name:      "Alpha",
		Slug:      "alpha",
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetCompanyMembership(domain.CompanyMembership{
		CompanyID: "org_alpha",
		UserID:    user.ID,
		Role:      role,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetNotificationPreferences(domain.NotificationPreferences{
		UserID:              user.ID,
		EmailEnabled:        true,
		InviteEmails:        true,
		AssignmentEmails:    true,
		CommentEmails:       true,
		AttachmentEmails:    true,
		ProjectDigestEmails: true,
		UpdatedAt:           now,
	})
	persistence.CreateProject(domain.Project{
		ID:          "prj_alpha",
		CompanyID:   "org_alpha",
		Name:        "Alpha Delivery",
		KeyPrefix:   "ALP",
		Description: "Alpha project",
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	persistence.SetProjectMembership(domain.ProjectMembership{
		ProjectID: "prj_alpha",
		UserID:    user.ID,
		Role:      domain.ProjectRoleOwner,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.SetStages("prj_alpha", []domain.Stage{
		{ID: "stg_todo", ProjectID: "prj_alpha", Name: "Todo", Order: 0, Category: domain.StageCategoryTodo, CreatedAt: now, UpdatedAt: now},
		{ID: "stg_done", ProjectID: "prj_alpha", Name: "Done", Order: 1, Category: domain.StageCategoryDone, CreatedAt: now, UpdatedAt: now},
	})
	persistence.PutItem(domain.WorkItem{
		ID:        "itm_todo",
		ProjectID: "prj_alpha",
		Key:       "ALP-1",
		Title:     "Todo item",
		StageID:   "stg_todo",
		Priority:  "medium",
		Progress:  0,
		CreatedAt: now,
		UpdatedAt: now,
	})
	persistence.PutItem(domain.WorkItem{
		ID:        "itm_done",
		ProjectID: "prj_alpha",
		Key:       "ALP-2",
		Title:     "Done item",
		StageID:   "stg_done",
		Priority:  "medium",
		Progress:  100,
		CreatedAt: now,
		UpdatedAt: now,
	})
	return Actor{
		User:              user,
		ActiveCompanyID:   "org_alpha",
		ActiveCompanyRole: role,
	}
}
