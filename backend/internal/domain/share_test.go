package domain

import (
	"testing"
	"time"
)

func TestShareExpiryRules(t *testing.T) {
	now := time.Date(2026, time.May, 14, 10, 0, 0, 0, time.UTC)

	expiresAt, ok := NormalizeShareExpiry(now, "")
	if !ok || expiresAt == nil || !expiresAt.Equal(now.Add(7*24*time.Hour)) {
		t.Fatalf("default expiry = %#v, %v", expiresAt, ok)
	}

	expiresAt, ok = NormalizeShareExpiry(now, "never")
	if !ok || expiresAt != nil {
		t.Fatalf("never expiry = %#v, %v", expiresAt, ok)
	}

	if _, ok := NormalizeShareExpiry(now, "bad"); ok {
		t.Fatalf("expected invalid expiry to be rejected")
	}

	if !ShareExpired(ShareGrant{ExpiresAt: ptrTime(now)}, now) {
		t.Fatalf("expected share expiring at now to be expired")
	}
}

func TestBuildSharedTaskSummaryAppliesVisibilityRules(t *testing.T) {
	displayName := "Manager Example"
	avatarURL := "https://example.com/avatar.png"
	descriptionJSON := `{"type":"doc"}`
	descriptionText := "private detail"

	summary := BuildSharedTaskSummary(
		WorkItem{
			ID:              "itm_1",
			Key:             "KFL-1",
			Title:           "Ship",
			DescriptionJSON: descriptionJSON,
			DescriptionText: descriptionText,
			AssigneeUserID:  ptrString("usr_manager"),
			StageID:         "done",
			Priority:        "high",
			Labels:          []string{"api"},
			UpdatedAt:       time.Date(2026, time.May, 14, 0, 0, 0, 0, time.UTC),
		},
		[]Stage{{ID: "done", Name: "Done", Category: StageCategoryDone}},
		map[string]User{
			"usr_manager": {
				ID:          "usr_manager",
				Username:    "manager",
				DisplayName: &displayName,
				AvatarURL:   &avatarURL,
			},
		},
		true,
		[]AttachmentView{{ID: "att_direct", Source: AttachmentSourceDirect}},
		[]SharedComment{{ID: "cmt_1", Body: "Looks good"}},
	)

	if summary.DescriptionJSON == nil || *summary.DescriptionJSON != descriptionJSON {
		t.Fatalf("description json = %#v", summary.DescriptionJSON)
	}
	if summary.DescriptionText == nil || *summary.DescriptionText != descriptionText {
		t.Fatalf("description text = %#v", summary.DescriptionText)
	}
	if summary.AssigneeName == nil || *summary.AssigneeName != displayName {
		t.Fatalf("assignee name = %#v", summary.AssigneeName)
	}
	if summary.Progress != 100 {
		t.Fatalf("progress = %d", summary.Progress)
	}
	if len(summary.Attachments) != 1 || summary.Attachments[0].ID != "att_direct" {
		t.Fatalf("attachments = %#v", summary.Attachments)
	}
	if len(summary.Comments) != 1 || summary.Comments[0].Body != "Looks good" {
		t.Fatalf("comments = %#v", summary.Comments)
	}
}

func ptrString(value string) *string {
	return &value
}

func ptrTime(value time.Time) *time.Time {
	return &value
}
