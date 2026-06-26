package app

import (
	"errors"
	"reflect"
	"testing"
	"time"

	"kompleteflow/backend/internal/domain"
)

func TestUpdateProjectRenamesAndTrimsName(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	nextName := "  Renamed Delivery  "
	project, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Name: OptionalString{Set: true, Value: &nextName},
	})
	if err != nil {
		t.Fatalf("rename project: %v", err)
	}
	if project.Name != "Renamed Delivery" {
		t.Fatalf("project name = %q", project.Name)
	}
	stored, _ := persistence.Project(projectID)
	if stored.Name != "Renamed Delivery" {
		t.Fatalf("stored project name = %q", stored.Name)
	}
}

func TestUpdateProjectRejectsBlankName(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	nextName := "   "
	if _, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Name: OptionalString{Set: true, Value: &nextName},
	}); err != ErrBadRequest {
		t.Fatalf("blank rename error = %v", err)
	}
}

func TestArchiveProjectHidesFromActiveListsAndReports(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	archive := true
	project, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Archived: OptionalBool{Set: true, Value: &archive},
	})
	if err != nil {
		t.Fatalf("archive project: %v", err)
	}
	if project.ArchivedAt == nil {
		t.Fatalf("archived_at = nil")
	}

	activeProjects, err := service.ListProjects(actorID, "org_alpha", false)
	if err != nil {
		t.Fatalf("list active projects: %v", err)
	}
	if len(activeProjects) != 0 {
		t.Fatalf("active projects len = %d", len(activeProjects))
	}
	archivedProjects, err := service.ListProjects(actorID, "org_alpha", true)
	if err != nil {
		t.Fatalf("list archived projects: %v", err)
	}
	if len(archivedProjects) != 1 || archivedProjects[0].ID != projectID {
		t.Fatalf("archived projects = %#v", archivedProjects)
	}
	report, err := service.CompanyReport(actorID, "org_alpha")
	if err != nil {
		t.Fatalf("company report: %v", err)
	}
	if len(report.ProjectReports) != 0 {
		t.Fatalf("report projects len = %d", len(report.ProjectReports))
	}
}

func TestArchivedProjectStillLoadsByID(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	activeProjects, err := service.ListProjects(actorID, "org_alpha", false)
	if err != nil {
		t.Fatalf("list active projects: %v", err)
	}
	if len(activeProjects) != 1 || activeProjects[0].ID != projectID {
		t.Fatalf("active projects before archive = %#v", activeProjects)
	}

	archive := true
	if _, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Archived: OptionalBool{Set: true, Value: &archive},
	}); err != nil {
		t.Fatalf("archive project: %v", err)
	}

	activeProjects, err = service.ListProjects(actorID, "org_alpha", false)
	if err != nil {
		t.Fatalf("list active projects after archive: %v", err)
	}
	if len(activeProjects) != 0 {
		t.Fatalf("active projects after archive = %#v", activeProjects)
	}

	snapshot, err := service.ProjectSnapshot(actorID, projectID)
	if err != nil {
		t.Fatalf("load archived project snapshot: %v", err)
	}
	if snapshot.Project.ID != projectID || snapshot.Project.ArchivedAt == nil {
		t.Fatalf("archived project snapshot = %#v", snapshot.Project)
	}
}

func TestRestoreProjectClearsArchivedAt(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	archive := true
	if _, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Archived: OptionalBool{Set: true, Value: &archive},
	}); err != nil {
		t.Fatalf("archive project: %v", err)
	}
	restore := false
	project, err := service.UpdateProject(actorID, projectID, UpdateProjectInput{
		Archived: OptionalBool{Set: true, Value: &restore},
	})
	if err != nil {
		t.Fatalf("restore project: %v", err)
	}
	if project.ArchivedAt != nil {
		t.Fatalf("restored archived_at = %#v", project.ArchivedAt)
	}
	activeProjects, err := service.ListProjects(actorID, "org_alpha", false)
	if err != nil {
		t.Fatalf("list active projects: %v", err)
	}
	if len(activeProjects) != 1 || activeProjects[0].ID != projectID {
		t.Fatalf("active projects = %#v", activeProjects)
	}
}

func TestDeleteProjectRejectsProjectMember(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	service := NewService(persistence, nil)
	_, memberID, projectID := seedAssignmentNotificationFixture(persistence, now)

	if err := service.DeleteProject(memberID, projectID); err != ErrForbidden {
		t.Fatalf("member delete error = %v", err)
	}
	if _, ok := persistence.Project(projectID); !ok {
		t.Fatalf("project was deleted by member")
	}
}

func TestDeleteProjectRemovesAttachmentBlobsBeforeProject(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	persistence.AddAttachment(domain.Attachment{
		ID:            "att_1",
		ProjectID:     projectID,
		WorkItemID:    "itm_1",
		FileName:      "brief.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     123,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm_1/att_1.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})
	persistence.AddAttachment(domain.Attachment{
		ID:            "att_2",
		ProjectID:     projectID,
		WorkItemID:    "itm_2",
		FileName:      "diagram.png",
		ContentType:   "image/png",
		SizeBytes:     456,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm_2/att_2.png",
		UploadedBy:    actorID,
		CreatedAt:     now.Add(time.Second),
	})

	if err := service.DeleteProject(actorID, projectID); err != nil {
		t.Fatalf("delete project: %v", err)
	}
	if _, ok := persistence.Project(projectID); ok {
		t.Fatalf("project still exists")
	}
	if attachments := persistence.Attachments(projectID); len(attachments) != 0 {
		t.Fatalf("attachments len = %d", len(attachments))
	}
	if got, want := storage.deleted, []deletedBlob{
		{
			bucket:     "kompleteflow-attachments",
			objectPath: "companies/cmp/projects/prj/items/itm_1/att_1.pdf",
		},
		{
			bucket:     "kompleteflow-attachments",
			objectPath: "companies/cmp/projects/prj/items/itm_2/att_2.png",
		},
	}; !reflect.DeepEqual(got, want) {
		t.Fatalf("deleted blobs = %#v, want %#v", got, want)
	}
}

func TestDeleteProjectKeepsProjectWhenBlobDeleteFails(t *testing.T) {
	now := time.Date(2026, time.April, 15, 0, 0, 0, 0, time.UTC)
	persistence := newTestStore(now)
	storage := &recordingBlobStorage{deleteErr: errors.New("r2 unavailable")}
	service := NewService(persistence, nil, WithBlobStorage(storage))
	actorID, _, projectID := seedAssignmentNotificationFixture(persistence, now)

	persistence.AddAttachment(domain.Attachment{
		ID:            "att_1",
		ProjectID:     projectID,
		WorkItemID:    "itm_1",
		FileName:      "brief.pdf",
		ContentType:   "application/pdf",
		SizeBytes:     123,
		StorageBucket: "kompleteflow-attachments",
		StoragePath:   "companies/cmp/projects/prj/items/itm_1/att_1.pdf",
		UploadedBy:    actorID,
		CreatedAt:     now,
	})

	if err := service.DeleteProject(actorID, projectID); err == nil {
		t.Fatalf("delete project error = nil")
	}
	if _, ok := persistence.Project(projectID); !ok {
		t.Fatalf("project was deleted after blob failure")
	}
	if attachments := persistence.Attachments(projectID); len(attachments) != 1 {
		t.Fatalf("attachments len = %d", len(attachments))
	}
}
