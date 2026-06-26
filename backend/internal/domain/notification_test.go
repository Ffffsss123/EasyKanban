package domain

import (
	"strings"
	"testing"
)

func TestEmailPersonLabelUsesDisplayNameAndUsername(t *testing.T) {
	displayName := "Komplete Manager"
	label := EmailPersonLabel(User{
		Username:    "kompletemanager",
		DisplayName: &displayName,
	}, "A teammate")

	if label != "Komplete Manager(kompletemanager)" {
		t.Fatalf("unexpected email person label: %q", label)
	}
}

func TestEmailGreetingPrefersDisplayNameThenUsername(t *testing.T) {
	displayName := "Reader Name"

	if got := EmailGreeting(User{
		Username:    "reader",
		Email:       "reader@example.com",
		DisplayName: &displayName,
	}); got != "Hi Reader Name," {
		t.Fatalf("unexpected greeting with display name: %q", got)
	}

	if got := EmailGreeting(User{
		Username: "reader",
		Email:    "reader+mail@example.com",
	}); got != "Hi reader," {
		t.Fatalf("unexpected greeting with username: %q", got)
	}
}

func TestEmailGreetingAvoidsEmailPrefixFallback(t *testing.T) {
	got := EmailGreeting(User{
		Username: "bshi360",
		Email:    "bshi360@gmail.com",
	})

	if got != "Hi," {
		t.Fatalf("unexpected greeting for email-prefix username: %q", got)
	}
}

func TestBuildNotificationBodyUsesFriendlyFormatting(t *testing.T) {
	displayName := "Rock"
	body := BuildNotificationBody(
		"comment",
		Project{Name: "KompleteFlow"},
		WorkItem{Title: "Init the repo", Key: "MF-1"},
		User{Username: "rockxnz", DisplayName: &displayName},
		User{Username: "reader", Email: "reader+mail@example.com"},
		"Good",
	)

	wantParts := []string{
		"Hi reader,",
		"Rock(rockxnz) added a new comment in KompleteFlow.",
		"Project: KompleteFlow",
		"Item: Init the repo (MF-1)",
		"Comment:\nGood",
	}
	for _, wantPart := range wantParts {
		if !strings.Contains(body, wantPart) {
			t.Fatalf("expected body to contain %q, got %q", wantPart, body)
		}
	}
}

func TestBuildProjectInviteBodyUsesFriendlyFormatting(t *testing.T) {
	displayName := "New Owner"
	body := BuildProjectInviteBody(
		User{Username: "newowner", DisplayName: &displayName},
		Project{Name: "Owner Invite Project", KeyPrefix: "OWN"},
		ProjectRoleOwner,
	)

	wantParts := []string{
		"Hi New Owner,",
		"You were added to a project in KompleteFlow.",
		"Project: Owner Invite Project",
		"Role: Owner",
		"Project key: OWN",
	}
	for _, wantPart := range wantParts {
		if !strings.Contains(body, wantPart) {
			t.Fatalf("expected invite body to contain %q, got %q", wantPart, body)
		}
	}
}

func TestBuildDigestBodyUsesFriendlyFormatting(t *testing.T) {
	displayName := "Digest Manager"
	body := BuildDigestBody(
		User{Username: "digestmanager", DisplayName: &displayName},
		Company{Name: "Digest Co"},
		CompanyReport{
			ProjectReports: []ProjectReport{
				{
					ProjectName:   "Digest Project",
					ItemCount:     4,
					CompletionPct: 50,
					OverdueCount:  1,
				},
			},
		},
	)

	wantParts := []string{
		"Hi Digest Manager,",
		"Here is your KompleteFlow digest for Digest Co.",
		"Projects tracked: 1",
		"Items tracked: 4",
		"Portfolio completion: 50%",
		"Project summary:",
		"- Digest Project: 4 items, 50% complete, 1 overdue",
	}
	for _, wantPart := range wantParts {
		if !strings.Contains(body, wantPart) {
			t.Fatalf("expected digest body to contain %q, got %q", wantPart, body)
		}
	}
}
