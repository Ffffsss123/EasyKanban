package app

import (
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestEnrichProjectMembershipsIncludesCompanyRolesAndMutationGuards(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)

	ownerUser := domain.User{ID: "usr_owner", Username: "guard-owner", Email: "guard-owner@example.com", CreatedAt: now, UpdatedAt: now}
	managerUser := domain.User{ID: "usr_manager", Username: "guard-manager", Email: "guard-manager@example.com", CreatedAt: now, UpdatedAt: now}
	memberUser := domain.User{ID: "usr_member", Username: "guard-member", Email: "guard-member@example.com", CreatedAt: now, UpdatedAt: now}
	peerUser := domain.User{ID: "usr_peer", Username: "guard-peer", Email: "guard-peer@example.com", CreatedAt: now, UpdatedAt: now}
	for _, user := range []domain.User{ownerUser, managerUser, memberUser, peerUser} {
		persistence.CreateUser(user)
	}

	companyID := "org_snapshot_guard"
	for _, membership := range []domain.CompanyMembership{
		{CompanyID: companyID, UserID: ownerUser.ID, Role: domain.CompanyRoleAdmin, CreatedAt: now, UpdatedAt: now},
		{CompanyID: companyID, UserID: managerUser.ID, Role: domain.CompanyRoleUser, CreatedAt: now, UpdatedAt: now},
		{CompanyID: companyID, UserID: memberUser.ID, Role: domain.CompanyRoleUser, CreatedAt: now, UpdatedAt: now},
		{CompanyID: companyID, UserID: peerUser.ID, Role: domain.CompanyRoleUser, CreatedAt: now, UpdatedAt: now},
	} {
		persistence.SetCompanyMembership(membership)
	}

	memberships := []domain.ProjectMembership{
		{
			ProjectID:  "prj_snapshot_guard",
			UserID:     ownerUser.ID,
			Role:       domain.ProjectRoleOwner,
			CreatedAt:  now,
			UpdatedAt:  now,
			InvitedBy:  ownerUser.ID,
			InvitedVia: "company_admin",
		},
		{
			ProjectID:  "prj_snapshot_guard",
			UserID:     managerUser.ID,
			Role:       domain.ProjectRoleManager,
			CreatedAt:  now,
			UpdatedAt:  now,
			InvitedBy:  ownerUser.ID,
			InvitedVia: "project",
		},
		{
			ProjectID:  "prj_snapshot_guard",
			UserID:     memberUser.ID,
			Role:       domain.ProjectRoleMember,
			CreatedAt:  now,
			UpdatedAt:  now,
			InvitedBy:  managerUser.ID,
			InvitedVia: "project_role_update",
		},
		{
			ProjectID:  "prj_snapshot_guard",
			UserID:     peerUser.ID,
			Role:       domain.ProjectRoleMember,
			CreatedAt:  now,
			UpdatedAt:  now,
			InvitedBy:  ownerUser.ID,
			InvitedVia: "project",
		},
	}

	enriched := service.enrichProjectMembershipsLocked(
		managerUser.ID,
		true,
		companyID,
		memberships,
	)

	membersByUserID := make(map[string]domain.ProjectMembership, len(enriched))
	for _, member := range enriched {
		membersByUserID[member.UserID] = member
	}

	ownerMembership := membersByUserID[ownerUser.ID]
	if ownerMembership.Username == nil || *ownerMembership.Username != ownerUser.Username {
		t.Fatalf("expected enriched owner username %q, got %#v", ownerUser.Username, ownerMembership.Username)
	}
	if ownerMembership.CompanyRole == nil || *ownerMembership.CompanyRole != domain.CompanyRoleAdmin {
		t.Fatalf("expected owner company role admin, got %#v", ownerMembership.CompanyRole)
	}
	if ownerMembership.CanUpdateRole || ownerMembership.CanRemove {
		t.Fatal("expected owner role mutation to be locked for project manager")
	}
	if ownerMembership.GuardReason == nil || *ownerMembership.GuardReason != domain.ProjectMemberGuardReasonOwner {
		t.Fatalf("expected owner guard reason owner, got %#v", ownerMembership.GuardReason)
	}

	managerMembership := membersByUserID[managerUser.ID]
	if managerMembership.CompanyRole == nil || *managerMembership.CompanyRole != domain.CompanyRoleUser {
		t.Fatalf("expected manager company role user, got %#v", managerMembership.CompanyRole)
	}
	if managerMembership.CanUpdateRole || managerMembership.CanRemove {
		t.Fatal("expected project manager self mutation to be locked")
	}
	if managerMembership.GuardReason == nil || *managerMembership.GuardReason != domain.ProjectMemberGuardReasonSelf {
		t.Fatalf("expected manager guard reason self, got %#v", managerMembership.GuardReason)
	}

	memberMembership := membersByUserID[memberUser.ID]
	if !memberMembership.CanUpdateRole || !memberMembership.CanRemove {
		t.Fatalf("expected member to remain manageable, got %#v", memberMembership)
	}
	if memberMembership.GuardReason != nil {
		t.Fatalf("expected member guard reason to be empty, got %#v", memberMembership.GuardReason)
	}

	peerMembership := membersByUserID[peerUser.ID]
	if !peerMembership.CanUpdateRole || !peerMembership.CanRemove {
		t.Fatalf("expected peer member to remain manageable, got %#v", peerMembership)
	}
	if peerMembership.GuardReason != nil {
		t.Fatalf("expected peer member guard reason to be empty, got %#v", peerMembership.GuardReason)
	}
}

func TestBuildSharedTaskSummaryOmitsDescriptionsWhenExcluded(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	assigneeName := "Manager Example"
	assigneeAvatarURL := "https://example.com/avatar.png"
	assigneeUserID := "usr_owner"
	summary := domain.BuildSharedTaskSummary(
		domain.WorkItem{
			ID:              "itm_share_report",
			Key:             "KFL-1",
			Title:           "Ship board",
			DescriptionJSON: "{\"type\":\"doc\"}",
			DescriptionText: "Ship board",
			AssigneeUserID:  &assigneeUserID,
			StageID:         "stg_done",
			Priority:        "high",
			UpdatedAt:       now,
		},
		[]domain.Stage{{ID: "stg_done", Name: "Done", Order: 0, Category: domain.StageCategoryDone}},
		map[string]domain.User{
			"usr_owner": {
				ID:          "usr_owner",
				Username:    "manager",
				DisplayName: &assigneeName,
				AvatarURL:   &assigneeAvatarURL,
			},
		},
		false,
		nil,
		nil,
	)

	if summary.DescriptionJSON != nil || summary.DescriptionText != nil {
		t.Fatalf("expected descriptions to be omitted, got %#v", summary)
	}
	if summary.AssigneeName == nil || *summary.AssigneeName != assigneeName {
		t.Fatalf("expected assignee display name %q, got %#v", assigneeName, summary.AssigneeName)
	}
	if summary.AssigneeAvatarURL == nil || *summary.AssigneeAvatarURL != assigneeAvatarURL {
		t.Fatalf("expected assignee avatar url %q, got %#v", assigneeAvatarURL, summary.AssigneeAvatarURL)
	}
}
