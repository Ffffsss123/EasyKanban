package app

import (
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestWorkItemDisplayOnlyAssigneeLifecycle(t *testing.T) {
	now := time.Date(2026, time.May, 18, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	recorder := &recordingMailer{}
	service := NewService(
		persistence,
		nil,
		WithMailer(recorder),
		WithMailFromAddress("notify@kompleteflow.work"),
	)
	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)

	displayName := "External Partner"
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:               "Coordinate site walkthrough",
		AssigneeDisplayName: &displayName,
		Priority:            "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if item.AssigneeUserID != nil {
		t.Fatalf("assignee_user_id = %#v", item.AssigneeUserID)
	}
	if item.AssigneeDisplayName == nil || *item.AssigneeDisplayName != displayName {
		t.Fatalf("assignee_display_name = %#v", item.AssigneeDisplayName)
	}
	if len(recorder.messages) != 0 {
		t.Fatalf("display-only assignment emails = %d", len(recorder.messages))
	}

	updated, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeUserID: OptionalString{Set: true, Value: &assigneeID},
	})
	if err != nil {
		t.Fatalf("update to real assignee: %v", err)
	}
	if updated.AssigneeUserID == nil || *updated.AssigneeUserID != assigneeID {
		t.Fatalf("real assignee_user_id = %#v", updated.AssigneeUserID)
	}
	if updated.AssigneeDisplayName != nil {
		t.Fatalf("real assignment display name = %#v", updated.AssigneeDisplayName)
	}
	if len(recorder.messages) != 1 {
		t.Fatalf("real assignment emails = %d", len(recorder.messages))
	}

	nextDisplayName := "Non-existing user"
	updated, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeDisplayName: OptionalString{Set: true, Value: &nextDisplayName},
	})
	if err != nil {
		t.Fatalf("update to display-only assignee: %v", err)
	}
	if updated.AssigneeUserID != nil {
		t.Fatalf("display-only update assignee_user_id = %#v", updated.AssigneeUserID)
	}
	if updated.AssigneeDisplayName == nil || *updated.AssigneeDisplayName != nextDisplayName {
		t.Fatalf("display-only update assignee_display_name = %#v", updated.AssigneeDisplayName)
	}
	if len(recorder.messages) != 1 {
		t.Fatalf("display-only update sent email, messages = %d", len(recorder.messages))
	}

	duplicate, err := service.DuplicateItem(actorID, projectID, item.ID)
	if err != nil {
		t.Fatalf("duplicate display-only item: %v", err)
	}
	if duplicate.AssigneeUserID != nil {
		t.Fatalf("duplicate assignee_user_id = %#v", duplicate.AssigneeUserID)
	}
	if duplicate.AssigneeDisplayName == nil || *duplicate.AssigneeDisplayName != nextDisplayName {
		t.Fatalf("duplicate assignee_display_name = %#v", duplicate.AssigneeDisplayName)
	}
	if len(recorder.messages) != 1 {
		t.Fatalf("duplicate display-only assignment sent email, messages = %d", len(recorder.messages))
	}

	cleared, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeUserID: OptionalString{Set: true, Value: nil},
	})
	if err != nil {
		t.Fatalf("clear assignment: %v", err)
	}
	if cleared.AssigneeUserID != nil || cleared.AssigneeDisplayName != nil {
		t.Fatalf("cleared assignee = user:%#v display:%#v", cleared.AssigneeUserID, cleared.AssigneeDisplayName)
	}
}

func TestWorkItemRejectsMixedRealAndDisplayOnlyAssignee(t *testing.T) {
	now := time.Date(2026, time.May, 18, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)
	displayName := "External Partner"

	if _, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:               "Invalid assignment",
		AssigneeUserID:      &assigneeID,
		AssigneeDisplayName: &displayName,
		Priority:            "medium",
	}); err != ErrBadRequest {
		t.Fatalf("mixed create error = %v", err)
	}

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Valid assignment",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		AssigneeUserID:      OptionalString{Set: true, Value: &assigneeID},
		AssigneeDisplayName: OptionalString{Set: true, Value: &displayName},
	}); err != ErrBadRequest {
		t.Fatalf("mixed update error = %v", err)
	}

	activity := persistence.Activity(projectID)
	if len(activity) != 1 || activity[0].Kind != "item.created" {
		t.Fatalf("unexpected activity after rejected update = %#v", activity)
	}
}

func TestBuildSharedTaskSummaryUsesDisplayOnlyAssignee(t *testing.T) {
	displayName := "Field Contractor"
	summary := domain.BuildSharedTaskSummary(
		domain.WorkItem{
			ID:                  "itm_1",
			Key:                 "ALP-1",
			Title:               "External visit",
			StageID:             "stg_backlog",
			AssigneeDisplayName: &displayName,
			Priority:            "medium",
			Labels:              []string{},
		},
		[]domain.Stage{{ID: "stg_backlog", Name: "Backlog"}},
		nil,
		false,
		nil,
		nil,
	)
	if summary.AssigneeName == nil || *summary.AssigneeName != displayName {
		t.Fatalf("share assignee name = %#v", summary.AssigneeName)
	}
}
