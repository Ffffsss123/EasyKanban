package domain

import (
	"reflect"
	"testing"
	"time"
)

func TestWorkItemNormalizationRules(t *testing.T) {
	priority, ok := NormalizePriority("")
	if !ok || priority != "medium" {
		t.Fatalf("default priority = %q, %v", priority, ok)
	}
	if _, ok := NormalizePriority("invalid"); ok {
		t.Fatalf("expected invalid priority to be rejected")
	}

	labels := SanitizeLabels([]string{" backend ", "", "backend", "api"})
	if !reflect.DeepEqual(labels, []string{"backend", "api"}) {
		t.Fatalf("labels = %#v", labels)
	}

	points := 3
	normalizedPoints, ok := NormalizeEstimatePoints(&points)
	if !ok || normalizedPoints == nil || *normalizedPoints != 3 {
		t.Fatalf("estimate points = %#v, %v", normalizedPoints, ok)
	}

	invalidPoints := 0
	if _, ok := NormalizeEstimatePoints(&invalidPoints); ok {
		t.Fatalf("expected non-positive estimate points to be rejected")
	}
}

func TestProgressAndActiveWorkItems(t *testing.T) {
	stages := []Stage{
		{ID: "backlog", Category: StageCategoryBacklog},
		{ID: "doing", Category: StageCategoryInProgress},
		{ID: "done", Category: StageCategoryDone},
	}

	if got := ProgressForStage(stages, "backlog"); got != 0 {
		t.Fatalf("backlog progress = %d", got)
	}
	if got := ProgressForStage(stages, "doing"); got != 50 {
		t.Fatalf("in-progress progress = %d", got)
	}
	if got := ProgressForStage(stages, "done"); got != 100 {
		t.Fatalf("done progress = %d", got)
	}

	now := time.Now()
	active := ActiveWorkItems([]WorkItem{
		{ID: "active"},
		{ID: "archived", ArchivedAt: &now},
	})
	if len(active) != 1 || active[0].ID != "active" {
		t.Fatalf("active items = %#v", active)
	}
}

func TestStoragePathAndFileNameRules(t *testing.T) {
	if got := SanitizeFileName(" ../Quarterly Report!.pdf "); got != "Quarterly-Report-.pdf" {
		t.Fatalf("sanitized file name = %q", got)
	}
	if got := AttachmentStoragePath("cmp", "prj", "itm", "att", "../report.pdf"); got != "companies/cmp/projects/prj/items/itm/att-report.pdf" {
		t.Fatalf("attachment path = %q", got)
	}
	if got := AvatarStoragePath("usr", "ava", "avatar png"); got != "users/usr/avatars/ava-avatar-png" {
		t.Fatalf("avatar path = %q", got)
	}
}

func TestReorderWorkItemsForMove(t *testing.T) {
	now := time.Date(2026, time.May, 14, 0, 0, 0, 0, time.UTC)
	beforeID := "second"
	items, moved, ok := ReorderWorkItemsForMove(
		[]WorkItem{
			{ID: "moving", StageID: "todo", SortOrder: 1024, CreatedAt: now},
			{ID: "first", StageID: "done", SortOrder: 1024, CreatedAt: now},
			{ID: "second", StageID: "done", SortOrder: 2048, CreatedAt: now},
		},
		WorkItem{ID: "moving", StageID: "todo", SortOrder: 1024, CreatedAt: now},
		"done",
		&beforeID,
		100,
		now.Add(time.Hour),
	)

	if !ok {
		t.Fatalf("expected reorder to succeed")
	}
	if len(items) != 3 || items[1].ID != "moving" || moved.SortOrder != 2048 || moved.Progress != 100 {
		t.Fatalf("items = %#v, moved = %#v", items, moved)
	}
}
