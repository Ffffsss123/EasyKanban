package domain

import "testing"

func TestGeneratedUsernameCandidatesNormalizeAndBoundNames(t *testing.T) {
	candidates := GeneratedUsernameCandidates("Rock Shi@example.com", "user_ABC123456", "")

	if len(candidates) != 2 {
		t.Fatalf("expected two username candidates, got %#v", candidates)
	}
	if candidates[0] != "rock-shi" {
		t.Fatalf("primary candidate = %q", candidates[0])
	}
	if candidates[1] != "rock-shi-123456" {
		t.Fatalf("fallback candidate = %q", candidates[1])
	}
}

func TestGeneratedUsernameCandidatesFallbackToEmailAndUserID(t *testing.T) {
	candidates := GeneratedUsernameCandidates("", "u1", "reader@example.com")

	if len(candidates) != 2 {
		t.Fatalf("expected two username candidates, got %#v", candidates)
	}
	if candidates[0] != "reader" {
		t.Fatalf("primary candidate = %q", candidates[0])
	}
	if candidates[1] != "reader-0000u1" {
		t.Fatalf("fallback candidate = %q", candidates[1])
	}
}
