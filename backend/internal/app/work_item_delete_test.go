package app

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"kompleteflow/backend/internal/blob"
	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/richtext"
)

func TestDeleteItemRemovesWorkItem(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Remove stale card",
		Priority: "medium",
		Labels:   []string{"cleanup"},
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	if err := service.DeleteItem(actorID, projectID, item.ID); err != nil {
		t.Fatalf("delete item: %v", err)
	}
	if _, ok := persistence.Item(projectID, item.ID); ok {
		t.Fatalf("expected item %q to be deleted", item.ID)
	}
	if got := len(persistence.Items(projectID)); got != 0 {
		t.Fatalf("items len = %d", got)
	}

	if err := service.DeleteItem(actorID, projectID, item.ID); err != ErrNotFound {
		t.Fatalf("delete missing item error = %v", err)
	}
}

func TestDeleteItemRemovesAttachmentBlobs(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Remove attachments",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_1",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "brief.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     123,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_1.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_other",
		ProjectID:     projectID,
		WorkItemID:    "itm_other",
		FileName:      "other.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     456,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/other/att_other.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if err := service.DeleteItem(actorID, projectID, item.ID); err != nil {
		t.Fatalf("delete item: %v", err)
	}
	if got, want := storage.deleted, []deletedBlob{{
		bucket:     "kompleteflow-attachments",
		objectPath: "companies/cmp/projects/prj/items/itm/att_1.pdf",
	}}; !reflect.DeepEqual(got, want) {
		t.Fatalf("deleted blobs = %#v, want %#v", got, want)
	}
}

func TestDeleteItemKeepsWorkItemWhenAttachmentBlobDeleteFails(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{deleteErr: errors.New("r2 unavailable")}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Keep when blob delete fails",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_1",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "brief.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     123,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_1.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if err := service.DeleteItem(actorID, projectID, item.ID); err == nil {
		t.Fatalf("delete item error = nil")
	}
	if _, ok := persistence.Item(projectID, item.ID); !ok {
		t.Fatalf("expected item %q to remain when blob delete fails", item.ID)
	}
}

func TestUploadAttachmentDefaultsToDirectAndAcceptsDescriptionSource(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(
		persistence,
		nil,
		WithBlobStorage(&recordingBlobStorage{}),
		WithAttachmentBucket("kompleteflow-attachments"),
		WithAttachmentPublicBaseURL("https://r2.example.com"),
	)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Upload source",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	direct, err := service.UploadAttachment(actorID, projectID, item.ID, UploadAttachmentInput{
		FileName:    "direct.png",
		ContentType: "image/png",
		Data:        []byte("direct"),
	})
	if err != nil {
		t.Fatalf("upload default source: %v", err)
	}
	if direct.Source != domain.AttachmentSourceDirect {
		t.Fatalf("default source = %q", direct.Source)
	}

	description, err := service.UploadAttachment(actorID, projectID, item.ID, UploadAttachmentInput{
		FileName:    "description.png",
		ContentType: "image/png",
		Source:      domain.AttachmentSourceDescription,
		Data:        []byte("description"),
	})
	if err != nil {
		t.Fatalf("upload description source: %v", err)
	}
	if description.Source != domain.AttachmentSourceDescription {
		t.Fatalf("description source = %q", description.Source)
	}

	if _, err := service.UploadAttachment(actorID, projectID, item.ID, UploadAttachmentInput{
		FileName: "bad.png",
		Source:   "inline",
		Data:     []byte("bad"),
	}); err != ErrBadRequest {
		t.Fatalf("invalid source error = %v", err)
	}
}

func TestDeleteAttachmentAllowsUploaderManagerAndCompanyAdmin(t *testing.T) {
	tests := []struct {
		name       string
		actorID    string
		uploaderID string
		memberRole domain.ProjectRole
	}{
		{
			name:       "uploader",
			actorID:    "usr_member",
			uploaderID: "usr_member",
			memberRole: domain.ProjectRoleMember,
		},
		{
			name:       "project manager",
			actorID:    "usr_member",
			uploaderID: "usr_admin",
			memberRole: domain.ProjectRoleManager,
		},
		{
			name:       "company admin",
			actorID:    "usr_admin",
			uploaderID: "usr_member",
			memberRole: domain.ProjectRoleMember,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
			persistence := newTestStore(now)
			storage := &recordingBlobStorage{}
			service := NewService(persistence, nil, WithBlobStorage(storage))
			_, _, projectID := seedAssignmentNotificationFixture(persistence, now)
			membership, ok := persistence.ProjectMembership(projectID, "usr_member")
			if !ok {
				t.Fatal("missing member fixture")
			}
			membership.Role = test.memberRole
			persistence.SetProjectMembership(membership)

			item, err := service.CreateItem("usr_admin", projectID, CreateItemInput{
				Title:    "Delete direct attachment",
				Priority: "medium",
			})
			if err != nil {
				t.Fatalf("create item: %v", err)
			}
			persistence.AddAttachment(domain.Attachment{
				ID:            "att_direct",
				ProjectID:     projectID,
				WorkItemID:    item.ID,
				FileName:      "direct.pdf",
				ContentType:   "application/pdf",
				SizeBytes:     123,
				Source:        domain.AttachmentSourceDirect,
				StorageBucket: "kompleteflow-attachments",
				StoragePath:   "companies/cmp/projects/prj/items/itm/att_direct.pdf",
				UploadedBy:    test.uploaderID,
				CreatedAt:     now,
			})

			if err := service.DeleteAttachment(test.actorID, projectID, item.ID, "att_direct"); err != nil {
				t.Fatalf("delete attachment: %v", err)
			}
			if got, want := storage.deleted, []deletedBlob{{
				bucket:     "kompleteflow-attachments",
				objectPath: "companies/cmp/projects/prj/items/itm/att_direct.pdf",
			}}; !reflect.DeepEqual(got, want) {
				t.Fatalf("deleted blobs = %#v, want %#v", got, want)
			}
			if attachments := persistence.Attachments(projectID); len(attachments) != 0 {
				t.Fatalf("attachments len = %d", len(attachments))
			}
		})
	}
}

func TestDeleteAttachmentRejectsDescriptionSourceUnauthorizedAndMissingAttachments(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, memberID, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Reject attachment delete",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_description",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "description.png",
		ContentType:   "image/png",
		SizeBytes:     123,
		Source:        domain.AttachmentSourceDescription,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_description.png",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_direct",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "direct.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     456,
		Source:        domain.AttachmentSourceDirect,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_direct.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if err := service.DeleteAttachment(actorID, projectID, item.ID, "att_description"); err != ErrForbidden {
		t.Fatalf("delete description source error = %v", err)
	}
	if err := service.DeleteAttachment(memberID, projectID, item.ID, "att_direct"); err != ErrForbidden {
		t.Fatalf("delete unauthorized direct source error = %v", err)
	}
	if err := service.DeleteAttachment(actorID, projectID, item.ID, "att_missing"); err != ErrNotFound {
		t.Fatalf("delete missing attachment error = %v", err)
	}
	if got := len(storage.deleted); got != 0 {
		t.Fatalf("deleted blobs len = %d", got)
	}
	if attachments := persistence.Attachments(projectID); len(attachments) != 2 {
		t.Fatalf("attachments len = %d", len(attachments))
	}
}

func TestDeleteAttachmentKeepsRowWhenBlobDeleteFails(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{deleteErr: errors.New("r2 unavailable")}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Keep attachment row",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_direct",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "direct.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     123,
		Source:        domain.AttachmentSourceDirect,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_direct.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if err := service.DeleteAttachment(actorID, projectID, item.ID, "att_direct"); err == nil {
		t.Fatalf("delete attachment error = nil")
	}
	if attachments := persistence.Attachments(projectID); len(attachments) != 1 {
		t.Fatalf("attachments len = %d", len(attachments))
	}
}

func TestUpdateItemCleansUnreferencedDescriptionAttachments(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	removedURL := "https://r2.example.com/removed.png"
	keptURL := "https://r2.example.com/kept.png"
	initialDescription := removedURL + "\n" + keptURL
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:           "Clean description uploads",
		DescriptionJSON: testDescriptionJSON(t, initialDescription),
		DescriptionText: initialDescription,
		Priority:        "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_removed",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "removed.png",
		ContentType:   "image/png",
		SizeBytes:     123,
		Source:        domain.AttachmentSourceDescription,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_removed.png",
		PublicURL:     removedURL,
		UploadedBy:    actorID,
		CreatedAt:     now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_kept",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "kept.png",
		ContentType:   "image/png",
		SizeBytes:     456,
		Source:        domain.AttachmentSourceDescription,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_kept.png",
		PublicURL:     keptURL,
		UploadedBy:    actorID,
		CreatedAt:     now.Add(time.Second),
	})
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_direct",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "direct.png",
		ContentType:   "image/png",
		SizeBytes:     789,
		Source:        domain.AttachmentSourceDirect,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_direct.png",
		PublicURL:     "https://r2.example.com/direct.png",
		UploadedBy:    actorID,
		CreatedAt:     now.Add(2 * time.Second),
	})

	nextDescription := "Only keep " + keptURL
	nextDescriptionJSON := testDescriptionJSON(t, nextDescription)
	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		DescriptionJSON: OptionalString{Set: true, Value: &nextDescriptionJSON},
		DescriptionText: OptionalString{Set: true, Value: &nextDescription},
	}); err != nil {
		t.Fatalf("update item: %v", err)
	}

	if got, want := storage.deleted, []deletedBlob{{
		bucket:     "kompleteflow-attachments",
		objectPath: "companies/cmp/projects/prj/items/itm/att_removed.png",
	}}; !reflect.DeepEqual(got, want) {
		t.Fatalf("deleted blobs = %#v, want %#v", got, want)
	}
	attachments := persistence.Attachments(projectID)
	if containsAttachment(attachments, "att_removed") {
		t.Fatalf("removed attachment still exists: %#v", attachments)
	}
	if !containsAttachment(attachments, "att_kept") || !containsAttachment(attachments, "att_direct") {
		t.Fatalf("expected kept and direct attachments to remain: %#v", attachments)
	}
}

func TestUpdateItemCleansUnreferencedDescriptionAttachmentsOnNoOpSave(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	description := "Stable description"
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:           "Clean no-op save",
		DescriptionText: description,
		Priority:        "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_orphan",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "orphan.png",
		ContentType:   "image/png",
		SizeBytes:     123,
		Source:        domain.AttachmentSourceDescription,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_orphan.png",
		PublicURL:     "https://r2.example.com/orphan.png",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		DescriptionText: OptionalString{Set: true, Value: &description},
	}); err != nil {
		t.Fatalf("update item: %v", err)
	}

	if got, want := storage.deleted, []deletedBlob{{
		bucket:     "kompleteflow-attachments",
		objectPath: "companies/cmp/projects/prj/items/itm/att_orphan.png",
	}}; !reflect.DeepEqual(got, want) {
		t.Fatalf("deleted blobs = %#v, want %#v", got, want)
	}
	if attachments := persistence.Attachments(projectID); len(attachments) != 0 {
		t.Fatalf("attachments = %#v, want empty", attachments)
	}
}

func TestUpdateItemKeepsUnreferencedDescriptionAttachmentWhenBlobCleanupFails(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{deleteErr: errors.New("r2 unavailable")}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	orphanURL := "https://r2.example.com/orphan.png"
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:           "Keep cleanup failure",
		DescriptionJSON: testDescriptionJSON(t, orphanURL),
		DescriptionText: orphanURL,
		Priority:        "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_orphan",
		ProjectID:     projectID,
		WorkItemID:    item.ID,
		FileName:      "orphan.png",
		ContentType:   "image/png",
		SizeBytes:     123,
		Source:        domain.AttachmentSourceDescription,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm/att_orphan.png",
		PublicURL:     orphanURL,
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	nextDescription := "Removed orphan"
	nextDescriptionJSON := testDescriptionJSON(t, nextDescription)
	updated, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		DescriptionJSON: OptionalString{Set: true, Value: &nextDescriptionJSON},
		DescriptionText: OptionalString{Set: true, Value: &nextDescription},
	})
	if err != nil {
		t.Fatalf("update item: %v", err)
	}
	if updated.DescriptionText != nextDescription {
		t.Fatalf("description text = %q, want %q", updated.DescriptionText, nextDescription)
	}
	if got := len(storage.deleted); got != 0 {
		t.Fatalf("deleted blobs len = %d", got)
	}
	if attachments := persistence.Attachments(projectID); !containsAttachment(attachments, "att_orphan") {
		t.Fatalf("orphan attachment was removed after blob failure: %#v", attachments)
	}
}

func TestUpdateItemBlockedState(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:         "Waiting on vendor",
		Priority:      "medium",
		Blocked:       true,
		BlockedReason: "  Contract response  ",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if !item.Blocked || item.BlockedReason != "Contract response" {
		t.Fatalf("blocked create = %v reason %q", item.Blocked, item.BlockedReason)
	}

	nextReason := "  API confirmation  "
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		BlockedReason: OptionalString{Set: true, Value: &nextReason},
	})
	if err != nil {
		t.Fatalf("update blocked reason: %v", err)
	}
	if !item.Blocked || item.BlockedReason != "API confirmation" {
		t.Fatalf("blocked update = %v reason %q", item.Blocked, item.BlockedReason)
	}

	unblocked := false
	staleReason := "Should clear"
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Blocked:       OptionalBool{Set: true, Value: &unblocked},
		BlockedReason: OptionalString{Set: true, Value: &staleReason},
	})
	if err != nil {
		t.Fatalf("unblock item: %v", err)
	}
	if item.Blocked || item.BlockedReason != "" {
		t.Fatalf("blocked clear = %v reason %q", item.Blocked, item.BlockedReason)
	}
}

type deletedBlob struct {
	bucket     string
	objectPath string
}

func containsAttachment(attachments []domain.Attachment, id string) bool {
	for _, attachment := range attachments {
		if attachment.ID == id {
			return true
		}
	}
	return false
}

func testDescriptionJSON(t *testing.T, description string) string {
	t.Helper()
	descriptionJSON, _, ok := richtext.NormalizeDescription("", description)
	if !ok {
		t.Fatalf("normalize description %q", description)
	}
	return descriptionJSON
}

type recordingBlobStorage struct {
	deleted   []deletedBlob
	deleteErr error
}

func (s *recordingBlobStorage) Upload(context.Context, blob.UploadInput) error {
	return nil
}

func (s *recordingBlobStorage) Delete(_ context.Context, bucket, objectPath string) error {
	if s.deleteErr != nil {
		return s.deleteErr
	}
	s.deleted = append(s.deleted, deletedBlob{bucket: bucket, objectPath: objectPath})
	return nil
}

func TestUpdateItemEstimatePoints(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	initialEstimate := 3
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:          "Size onboarding cleanup",
		Priority:       "medium",
		EstimatePoints: &initialEstimate,
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if item.EstimatePoints == nil || *item.EstimatePoints != 3 {
		t.Fatalf("estimate points = %#v", item.EstimatePoints)
	}

	nextEstimate := 8
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		EstimatePoints: OptionalInt{Set: true, Value: &nextEstimate},
	})
	if err != nil {
		t.Fatalf("update estimate points: %v", err)
	}
	if item.EstimatePoints == nil || *item.EstimatePoints != 8 {
		t.Fatalf("updated estimate points = %#v", item.EstimatePoints)
	}

	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		EstimatePoints: OptionalInt{Set: true, Value: nil},
	})
	if err != nil {
		t.Fatalf("clear estimate points: %v", err)
	}
	if item.EstimatePoints != nil {
		t.Fatalf("cleared estimate points = %#v", item.EstimatePoints)
	}

	invalidEstimate := 0
	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		EstimatePoints: OptionalInt{Set: true, Value: &invalidEstimate},
	}); err != ErrBadRequest {
		t.Fatalf("invalid estimate update error = %v", err)
	}
}

func TestUpdateItemActivityTracksChangedFields(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Prepare release notes",
		Priority: "medium",
		Labels:   []string{"launch"},
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	priority := "high"
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Priority: OptionalString{Set: true, Value: &priority},
	})
	if err != nil {
		t.Fatalf("update priority: %v", err)
	}
	changes := activityChanges(t, latestActivity(t, persistence, projectID, "item.updated"))
	if want := []itemUpdateActivityChange{{Field: "priority", From: "medium", To: "high"}}; !reflect.DeepEqual(changes, want) {
		t.Fatalf("priority changes = %#v, want %#v", changes, want)
	}

	title := "Prepare launch notes"
	startTime := now.Add(24 * time.Hour)
	endTime := now.Add(48 * time.Hour)
	estimatePoints := 8
	labels := []string{"launch", "copy"}
	blocked := true
	blockedReason := "Waiting on legal review"
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Title:          OptionalString{Set: true, Value: &title},
		AssigneeUserID: OptionalString{Set: true, Value: &assigneeID},
		StartTime:      OptionalTime{Set: true, Value: &startTime},
		EndTime:        OptionalTime{Set: true, Value: &endTime},
		Labels:         OptionalStringSlice{Set: true, Value: labels},
		EstimatePoints: OptionalInt{Set: true, Value: &estimatePoints},
		Blocked:        OptionalBool{Set: true, Value: &blocked},
		BlockedReason:  OptionalString{Set: true, Value: &blockedReason},
	})
	if err != nil {
		t.Fatalf("update multiple fields: %v", err)
	}
	changes = activityChanges(t, latestActivity(t, persistence, projectID, "item.updated"))
	if len(changes) != 7 {
		t.Fatalf("multi changes len = %d, changes = %#v", len(changes), changes)
	}
	if change := findActivityChange(t, changes, "title"); change.From != "Prepare release notes" || change.To != title {
		t.Fatalf("title change = %#v", change)
	}
	if change := findActivityChange(t, changes, "assignee_user_id"); change.From != nil || change.To != assigneeID {
		t.Fatalf("assignee change = %#v", change)
	}
	if change := findActivityChange(t, changes, "estimate_points"); change.From != nil || change.To != estimatePoints {
		t.Fatalf("estimate change = %#v", change)
	}
	if change := findActivityChange(t, changes, "blocked"); change.From != false || change.To != true {
		t.Fatalf("blocked change = %#v", change)
	}
}

func TestUpdateItemActivitySkipsNoOpUpdates(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Keep existing priority",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	persistence.now = now.Add(time.Hour)
	beforeCount := len(persistence.Activity(projectID))
	priority := " medium "
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Priority: OptionalString{Set: true, Value: &priority},
	})
	if err != nil {
		t.Fatalf("update no-op priority: %v", err)
	}
	if afterCount := len(persistence.Activity(projectID)); afterCount != beforeCount {
		t.Fatalf("activity count = %d, want %d", afterCount, beforeCount)
	}
	if !item.UpdatedAt.Equal(now) {
		t.Fatalf("updated_at = %s, want %s", item.UpdatedAt, now)
	}
}

func TestUpdateItemActivityTruncatesLongTextValues(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:           "Blocked copy review",
		DescriptionText: "Old context",
		Priority:        "medium",
		Blocked:         true,
		BlockedReason:   "Initial blocker",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	description := "Updated context"
	longReason := strings.Repeat("Waiting on a very detailed partner approval. ", 4)
	if _, err := service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		DescriptionText: OptionalString{Set: true, Value: &description},
		BlockedReason:   OptionalString{Set: true, Value: &longReason},
	}); err != nil {
		t.Fatalf("update long text fields: %v", err)
	}

	changes := activityChanges(t, latestActivity(t, persistence, projectID, "item.updated"))
	descriptionChange := findActivityChange(t, changes, "description")
	if descriptionChange.From != nil || descriptionChange.To != nil {
		t.Fatalf("description change stores body values = %#v", descriptionChange)
	}
	reasonChange := findActivityChange(t, changes, "blocked_reason")
	nextReason, ok := reasonChange.To.(string)
	if !ok {
		t.Fatalf("blocked reason to = %#v", reasonChange.To)
	}
	if len([]rune(nextReason)) > activityChangeTextMaxRunes+3 || !strings.HasSuffix(nextReason, "...") {
		t.Fatalf("blocked reason was not truncated safely: %q", nextReason)
	}
}

func TestUpdateItemArchiveState(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:    "Archive completed rollout",
		Priority: "medium",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	if item.ArchivedAt != nil {
		t.Fatalf("new item archived_at = %#v", item.ArchivedAt)
	}

	archived := true
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Archived: OptionalBool{Set: true, Value: &archived},
	})
	if err != nil {
		t.Fatalf("archive item: %v", err)
	}
	if item.ArchivedAt == nil || !item.ArchivedAt.Equal(now) {
		t.Fatalf("archived_at = %#v", item.ArchivedAt)
	}

	restored := false
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Archived: OptionalBool{Set: true, Value: &restored},
	})
	if err != nil {
		t.Fatalf("restore item: %v", err)
	}
	if item.ArchivedAt != nil {
		t.Fatalf("restored archived_at = %#v", item.ArchivedAt)
	}
}

func latestActivity(t *testing.T, persistence *testStore, projectID, kind string) domain.ActivityEvent {
	t.Helper()
	events := persistence.Activity(projectID)
	for i := len(events) - 1; i >= 0; i-- {
		if events[i].Kind == kind {
			return events[i]
		}
	}
	t.Fatalf("missing activity kind %q in %#v", kind, events)
	return domain.ActivityEvent{}
}

func activityChanges(t *testing.T, event domain.ActivityEvent) []itemUpdateActivityChange {
	t.Helper()
	changes, ok := event.Payload["changes"].([]itemUpdateActivityChange)
	if !ok {
		t.Fatalf("activity changes = %#v", event.Payload["changes"])
	}
	return changes
}

func findActivityChange(t *testing.T, changes []itemUpdateActivityChange, field string) itemUpdateActivityChange {
	t.Helper()
	for _, change := range changes {
		if change.Field == field {
			return change
		}
	}
	t.Fatalf("missing activity change %q in %#v", field, changes)
	return itemUpdateActivityChange{}
}

func TestDuplicateItemCopiesKanbanFields(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, assigneeID, projectID := seedAssignmentNotificationFixture(persistence, now)

	startTime := now.Add(24 * time.Hour)
	endTime := now.Add(48 * time.Hour)
	estimatePoints := 5
	item, err := service.CreateItem(actorID, projectID, CreateItemInput{
		Title:           "Prepare launch board",
		DescriptionJSON: `{"type":"doc","content":[{"type":"paragraph"}]}`,
		DescriptionText: "Launch board context",
		AssigneeUserID:  &assigneeID,
		StartTime:       &startTime,
		EndTime:         &endTime,
		Priority:        "high",
		Labels:          []string{"release", "blocked"},
		EstimatePoints:  &estimatePoints,
		Blocked:         true,
		BlockedReason:   "Waiting on checklist",
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}
	archived := true
	item, err = service.UpdateItem(actorID, projectID, item.ID, UpdateItemInput{
		Archived: OptionalBool{Set: true, Value: &archived},
	})
	if err != nil {
		t.Fatalf("archive source item: %v", err)
	}

	duplicate, err := service.DuplicateItem(actorID, projectID, item.ID)
	if err != nil {
		t.Fatalf("duplicate item: %v", err)
	}

	if duplicate.ID == item.ID {
		t.Fatalf("duplicate reused source id %q", item.ID)
	}
	if duplicate.Key == item.Key {
		t.Fatalf("duplicate reused source key %q", item.Key)
	}
	if duplicate.Title != "Copy of Prepare launch board" {
		t.Fatalf("duplicate title = %q", duplicate.Title)
	}
	if duplicate.CreatorUserID != actorID {
		t.Fatalf("creator = %q", duplicate.CreatorUserID)
	}
	if duplicate.ArchivedAt != nil {
		t.Fatalf("duplicate archived_at = %#v", duplicate.ArchivedAt)
	}
	if duplicate.DescriptionJSON != item.DescriptionJSON ||
		duplicate.DescriptionText != item.DescriptionText ||
		duplicate.StageID != item.StageID ||
		duplicate.Progress != item.Progress ||
		duplicate.Priority != item.Priority ||
		duplicate.Blocked != item.Blocked ||
		duplicate.BlockedReason != item.BlockedReason {
		t.Fatalf("duplicate did not preserve core fields: %#v from %#v", duplicate, item)
	}
	if duplicate.AssigneeUserID == nil || *duplicate.AssigneeUserID != assigneeID {
		t.Fatalf("assignee = %#v", duplicate.AssigneeUserID)
	}
	if duplicate.StartTime == nil || !duplicate.StartTime.Equal(startTime) {
		t.Fatalf("start_time = %#v", duplicate.StartTime)
	}
	if duplicate.EndTime == nil || !duplicate.EndTime.Equal(endTime) {
		t.Fatalf("end_time = %#v", duplicate.EndTime)
	}
	if duplicate.EstimatePoints == nil || *duplicate.EstimatePoints != estimatePoints {
		t.Fatalf("estimate_points = %#v", duplicate.EstimatePoints)
	}
	if !reflect.DeepEqual(duplicate.Labels, item.Labels) {
		t.Fatalf("labels = %#v", duplicate.Labels)
	}
	if storedSource, ok := persistence.Item(projectID, item.ID); !ok || storedSource.ArchivedAt == nil {
		t.Fatalf("source item was not preserved as archived: %#v ok=%v", storedSource, ok)
	}
	if _, err := service.DuplicateItem(actorID, projectID, "itm_missing"); err != ErrNotFound {
		t.Fatalf("duplicate missing item error = %v", err)
	}
}

func TestMoveItemReordersWithinStage(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	first, err := service.CreateItem(actorID, projectID, CreateItemInput{Title: "First", Priority: "medium"})
	if err != nil {
		t.Fatalf("create first item: %v", err)
	}
	second, err := service.CreateItem(actorID, projectID, CreateItemInput{Title: "Second", Priority: "medium"})
	if err != nil {
		t.Fatalf("create second item: %v", err)
	}
	third, err := service.CreateItem(actorID, projectID, CreateItemInput{Title: "Third", Priority: "medium"})
	if err != nil {
		t.Fatalf("create third item: %v", err)
	}

	moved, err := service.MoveItem(actorID, projectID, third.ID, MoveItemInput{
		StageID:      "stg_backlog",
		BeforeItemID: &second.ID,
	})
	if err != nil {
		t.Fatalf("move item before another: %v", err)
	}
	storedSecond, ok := persistence.Item(projectID, second.ID)
	if !ok {
		t.Fatalf("second item missing after move")
	}
	if moved.SortOrder <= first.SortOrder || moved.SortOrder >= storedSecond.SortOrder {
		t.Fatalf("moved sort_order = %d, first = %d second = %d", moved.SortOrder, first.SortOrder, storedSecond.SortOrder)
	}

	items := persistence.Items(projectID)
	if got := []string{items[0].ID, items[1].ID, items[2].ID}; !reflect.DeepEqual(got, []string{first.ID, third.ID, second.ID}) {
		t.Fatalf("item order = %#v", got)
	}

	missingBeforeID := "itm_missing"
	if _, err := service.MoveItem(actorID, projectID, first.ID, MoveItemInput{
		StageID:      "stg_backlog",
		BeforeItemID: &missingBeforeID,
	}); err != ErrBadRequest {
		t.Fatalf("move before missing item error = %v", err)
	}
}
