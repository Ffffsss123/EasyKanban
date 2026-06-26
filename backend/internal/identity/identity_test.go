package identity

import (
	"testing"

	"github.com/clerk/clerk-sdk-go/v2"
)

func TestNewClerkProviderUsesDefaultJWKSBackend(t *testing.T) {
	provider := NewClerkProvider("sk_test_123")
	if provider == nil {
		t.Fatal("expected provider")
	}
	if provider.jwksClient != nil {
		t.Fatal("expected nil jwks client so Clerk SDK uses the default backend")
	}
	if provider.keys == nil {
		t.Fatal("expected jwk cache map")
	}
}

func TestOrganizationMembershipsFromClerkUsesFallbackUserIDWhenPublicUserDataIsMissing(t *testing.T) {
	memberships := organizationMembershipsFromClerk([]*clerk.OrganizationMembership{
		{
			Organization: &clerk.Organization{
				ID:   "org_123",
				Name: "Acme",
				Slug: "acme",
			},
			Role: "org:admin",
		},
	}, "user_123")

	if len(memberships) != 1 {
		t.Fatalf("membership count = %d, want 1", len(memberships))
	}
	if memberships[0].UserID != "user_123" {
		t.Fatalf("membership user id = %q, want user_123", memberships[0].UserID)
	}
	if memberships[0].OrganizationID != "org_123" {
		t.Fatalf("membership organization id = %q, want org_123", memberships[0].OrganizationID)
	}
	if memberships[0].Role != "org:admin" {
		t.Fatalf("membership role = %q, want org:admin", memberships[0].Role)
	}
}
