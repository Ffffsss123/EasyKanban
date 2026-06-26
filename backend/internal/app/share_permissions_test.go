package app

import (
	"slices"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestProjectMemberCanCreateAndRevokeOwnProjectShare(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	memberID := seedProjectSharePermissionFixture(t, persistence, now)

	grant, err := service.CreateProjectShare(memberID, "prj_alpha", ShareInput{
		IncludeDescription: true,
		Expiry:             "7d",
	})
	if err != nil {
		t.Fatalf("create project share: %v", err)
	}
	if grant.CreatedBy != memberID {
		t.Fatalf("created_by = %q", grant.CreatedBy)
	}

	if err := service.RevokeProjectShare(memberID, "org_alpha", grant.ID); err != nil {
		t.Fatalf("revoke project share: %v", err)
	}
	if _, ok := persistence.ShareByID(grant.ID); ok {
		t.Fatalf("expected share %q to be deleted", grant.ID)
	}
}

func TestProjectMemberCannotRevokeAnotherMembersProjectShare(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	seedProjectSharePermissionFixture(t, persistence, now)

	grant, err := service.CreateProjectShare("usr_member", "prj_alpha", ShareInput{
		IncludeDescription: false,
		Expiry:             "24h",
	})
	if err != nil {
		t.Fatalf("create project share: %v", err)
	}

	err = service.RevokeProjectShare("usr_peer", "org_alpha", grant.ID)
	if err != ErrForbidden {
		t.Fatalf("revoke project share error = %v", err)
	}
	if _, ok := persistence.ShareByID(grant.ID); !ok {
		t.Fatalf("expected share %q to remain", grant.ID)
	}
}

func TestProjectShareIncludesLabelsAndBlockedState(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	memberID := seedProjectSharePermissionFixture(t, persistence, now)
	persistence.SetStages("prj_alpha", []domain.Stage{
		{
			ID:        "stg_todo",
			ProjectID: "prj_alpha",
			Name:      "Todo",
			Order:     0,
			Category:  domain.StageCategoryTodo,
			CreatedAt: now,
			UpdatedAt: now,
		},
	})
	estimatePoints := 5
	persistence.PutItem(domain.WorkItem{
		ID:              "itm_alpha",
		ProjectID:       "prj_alpha",
		Key:             "ALP-1",
		Title:           "Prepare launch board",
		DescriptionJSON: `{"type":"doc"}`,
		DescriptionText: "Launch plan",
		CreatorUserID:   memberID,
		StageID:         "stg_todo",
		Priority:        "high",
		Labels:          []string{"Launch", "Mobile"},
		EstimatePoints:  &estimatePoints,
		Blocked:         true,
		BlockedReason:   "Waiting for signoff",
		CreatedAt:       now,
		UpdatedAt:       now,
	})
	persistence.AddComment(domain.Comment{
		ID:         "cmt_alpha",
		ProjectID:  "prj_alpha",
		WorkItemID: "itm_alpha",
		AuthorID:   "usr_peer",
		Body:       "Please confirm the external launch window.",
		CreatedAt:  now.Add(time.Minute),
	})

	grant, err := service.CreateProjectShare(memberID, "prj_alpha", ShareInput{
		IncludeDescription: false,
		Expiry:             "24h",
	})
	if err != nil {
		t.Fatalf("create project share: %v", err)
	}

	view, err := service.ProjectShare(grant.Token)
	if err != nil {
		t.Fatalf("project share: %v", err)
	}
	if len(view.Items) != 1 {
		t.Fatalf("items len = %d", len(view.Items))
	}
	if !slices.Equal(view.Items[0].Labels, []string{"Launch", "Mobile"}) {
		t.Fatalf("labels = %#v", view.Items[0].Labels)
	}
	if view.Items[0].EstimatePoints == nil || *view.Items[0].EstimatePoints != 5 {
		t.Fatalf("estimate points = %#v", view.Items[0].EstimatePoints)
	}
	if !view.Items[0].Blocked || view.Items[0].BlockedReason != "Waiting for signoff" {
		t.Fatalf("blocked = %v reason = %q", view.Items[0].Blocked, view.Items[0].BlockedReason)
	}
	if len(view.Items[0].Comments) != 1 {
		t.Fatalf("comments = %#v", view.Items[0].Comments)
	}
	comment := view.Items[0].Comments[0]
	if comment.Body != "Please confirm the external launch window." {
		t.Fatalf("comment body = %q", comment.Body)
	}
	if comment.AuthorName == nil || *comment.AuthorName != "peer" {
		t.Fatalf("comment author = %#v", comment.AuthorName)
	}
}

func TestProjectShareIncludesOnlyDirectAttachmentsWhenDescriptionsAreHidden(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	memberID := seedProjectSharePermissionFixture(t, persistence, now)
	persistence.SetStages("prj_alpha", []domain.Stage{
		{
			ID:        "stg_todo",
			ProjectID: "prj_alpha",
			Name:      "Todo",
			Order:     0,
			Category:  domain.StageCategoryTodo,
			CreatedAt: now,
			UpdatedAt: now,
		},
	})
	persistence.PutItem(domain.WorkItem{
		ID:              "itm_alpha",
		ProjectID:       "prj_alpha",
		Key:             "ALP-1",
		Title:           "Prepare launch board",
		DescriptionJSON: `{"type":"doc","content":[{"type":"image","attrs":{"src":"https://r2.example.com/description.png"}}]}`,
		DescriptionText: "Launch plan https://r2.example.com/description.png",
		CreatorUserID:   memberID,
		StageID:         "stg_todo",
		Priority:        "high",
		Labels:          []string{},
		CreatedAt:       now,
		UpdatedAt:       now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:          "att_direct",
		ProjectID:   "prj_alpha",
		WorkItemID:  "itm_alpha",
		FileName:    "direct.png",
		ContentType: "image/png",
		SizeBytes:   10,
		Source:      domain.AttachmentSourceDirect,
		PublicURL:   "https://r2.example.com/direct.png",
		UploadedBy:  memberID,
		CreatedAt:   now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:          "att_description",
		ProjectID:   "prj_alpha",
		WorkItemID:  "itm_alpha",
		FileName:    "description.png",
		ContentType: "image/png",
		SizeBytes:   10,
		Source:      domain.AttachmentSourceDescription,
		PublicURL:   "https://r2.example.com/description.png",
		UploadedBy:  memberID,
		CreatedAt:   now,
	})

	grant, err := service.CreateProjectShare(memberID, "prj_alpha", ShareInput{
		IncludeDescription: false,
		Expiry:             "24h",
	})
	if err != nil {
		t.Fatalf("create project share: %v", err)
	}

	view, err := service.ProjectShare(grant.Token)
	if err != nil {
		t.Fatalf("project share: %v", err)
	}
	if len(view.Items) != 1 {
		t.Fatalf("items len = %d", len(view.Items))
	}
	item := view.Items[0]
	if item.DescriptionJSON != nil || item.DescriptionText != nil {
		t.Fatalf("description json/text = %#v/%#v", item.DescriptionJSON, item.DescriptionText)
	}
	if len(item.Attachments) != 1 {
		t.Fatalf("attachments = %#v", item.Attachments)
	}
	if item.Attachments[0].ID != "att_direct" || item.Attachments[0].Source != domain.AttachmentSourceDirect {
		t.Fatalf("shared attachment = %#v", item.Attachments[0])
	}
}

func TestProjectShareOmitsArchivedItems(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	memberID := seedProjectSharePermissionFixture(t, persistence, now)
	persistence.SetStages("prj_alpha", []domain.Stage{
		{
			ID:        "stg_done",
			ProjectID: "prj_alpha",
			Name:      "Done",
			Order:     0,
			Category:  domain.StageCategoryDone,
			CreatedAt: now,
			UpdatedAt: now,
		},
	})
	archivedAt := now
	persistence.PutItem(domain.WorkItem{
		ID:              "itm_archived",
		ProjectID:       "prj_alpha",
		Key:             "ALP-9",
		Title:           "Old rollout",
		DescriptionJSON: `{"type":"doc"}`,
		CreatorUserID:   memberID,
		StageID:         "stg_done",
		Priority:        "medium",
		Labels:          []string{},
		Progress:        100,
		ArchivedAt:      &archivedAt,
		CreatedAt:       now,
		UpdatedAt:       now,
	})

	grant, err := service.CreateProjectShare(memberID, "prj_alpha", ShareInput{
		IncludeDescription: false,
		Expiry:             "24h",
	})
	if err != nil {
		t.Fatalf("create project share: %v", err)
	}

	view, err := service.ProjectShare(grant.Token)
	if err != nil {
		t.Fatalf("project share: %v", err)
	}
	if view.ItemCount != 0 || len(view.Items) != 0 || view.CompletionPct != 0 {
		t.Fatalf("archived share view = count %d items %d completion %d", view.ItemCount, len(view.Items), view.CompletionPct)
	}
}

func seedProjectSharePermissionFixture(t *testing.T, persistence *testStore, now time.Time) string {
	t.Helper()

	for _, user := range []domain.User{
		{ID: "usr_admin", Username: "admin", Email: "admin@example.com", CreatedAt: now, UpdatedAt: now},
		{ID: "usr_member", Username: "member", Email: "member@example.com", CreatedAt: now, UpdatedAt: now},
		{ID: "usr_peer", Username: "peer", Email: "peer@example.com", CreatedAt: now, UpdatedAt: now},
	} {
		persistence.CreateUser(user)
	}

	persistence.CreateCompany(domain.Company{
		ID:        "org_alpha",
		Name:      "Alpha",
		Slug:      "alpha",
		CreatedAt: now,
		UpdatedAt: now,
	})

	for _, membership := range []domain.CompanyMembership{
		{CompanyID: "org_alpha", UserID: "usr_admin", Role: domain.CompanyRoleAdmin, CreatedAt: now, UpdatedAt: now},
		{CompanyID: "org_alpha", UserID: "usr_member", Role: domain.CompanyRoleUser, CreatedAt: now, UpdatedAt: now},
		{CompanyID: "org_alpha", UserID: "usr_peer", Role: domain.CompanyRoleUser, CreatedAt: now, UpdatedAt: now},
	} {
		persistence.SetCompanyMembership(membership)
	}

	persistence.CreateProject(domain.Project{
		ID:          "prj_alpha",
		CompanyID:   "org_alpha",
		Name:        "Alpha Delivery",
		KeyPrefix:   "ALP",
		Description: "Alpha project",
		CreatedAt:   now,
		UpdatedAt:   now,
	})

	for _, membership := range []domain.ProjectMembership{
		{ProjectID: "prj_alpha", UserID: "usr_member", Role: domain.ProjectRoleMember, CreatedAt: now, UpdatedAt: now},
		{ProjectID: "prj_alpha", UserID: "usr_peer", Role: domain.ProjectRoleMember, CreatedAt: now, UpdatedAt: now},
	} {
		persistence.SetProjectMembership(membership)
	}

	return "usr_member"
}
