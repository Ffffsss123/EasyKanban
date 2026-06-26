package app

import (
	"errors"
	"fmt"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"kompleteflow/backend/internal/domain"
	"kompleteflow/backend/internal/identity"
)

func TestIsPostgresDeadlock(t *testing.T) {
	testCases := []struct {
		name string
		err  error
		want bool
	}{
		{
			name: "deadlock detected",
			err:  &pgconn.PgError{Code: "40P01"},
			want: true,
		},
		{
			name: "wrapped deadlock detected",
			err:  fmt.Errorf("outer: %w", &pgconn.PgError{Code: "40P01"}),
			want: true,
		},
		{
			name: "other postgres error",
			err:  &pgconn.PgError{Code: "23505"},
			want: false,
		},
		{
			name: "generic error",
			err:  errors.New("boom"),
			want: false,
		},
		{
			name: "nil",
			err:  nil,
			want: false,
		},
	}

	for _, testCase := range testCases {
		t.Run(testCase.name, func(t *testing.T) {
			got := isPostgresDeadlock(testCase.err)
			if got != testCase.want {
				t.Fatalf("isPostgresDeadlock() = %v, want %v", got, testCase.want)
			}
		})
	}
}

func TestSortOrganizationMemberships(t *testing.T) {
	memberships := []identity.OrganizationMembership{
		{OrganizationID: "org_b", UserID: "usr_b", Email: "b@example.com", Role: "org:member"},
		{OrganizationID: "org_a", UserID: "usr_c", Email: "c@example.com", Role: "org:member"},
		{OrganizationID: "org_a", UserID: "usr_a", Email: "a@example.com", Role: "org:admin"},
	}

	sortOrganizationMemberships(memberships)

	got := []string{
		memberships[0].OrganizationID + ":" + memberships[0].UserID,
		memberships[1].OrganizationID + ":" + memberships[1].UserID,
		memberships[2].OrganizationID + ":" + memberships[2].UserID,
	}
	want := []string{"org_a:usr_a", "org_a:usr_c", "org_b:usr_b"}
	if !slices.Equal(got, want) {
		t.Fatalf("sorted memberships = %v, want %v", got, want)
	}
}

func TestCompanyRoleFromIdentity(t *testing.T) {
	if got := companyRoleFromIdentity("org:admin"); got != domain.CompanyRoleAdmin {
		t.Fatalf("companyRoleFromIdentity(org:admin) = %q, want %q", got, domain.CompanyRoleAdmin)
	}
	if got := companyRoleFromIdentity("org:member"); got != domain.CompanyRoleUser {
		t.Fatalf("companyRoleFromIdentity(org:member) = %q, want %q", got, domain.CompanyRoleUser)
	}
	if got := companyRoleFromIdentity("org:unknown"); got != "" {
		t.Fatalf("companyRoleFromIdentity(org:unknown) = %q, want empty", got)
	}
}

func TestIdentityRoleFromCompany(t *testing.T) {
	if got := identityRoleFromCompany(domain.CompanyRoleAdmin); got != "org:admin" {
		t.Fatalf("identityRoleFromCompany(admin) = %q, want org:admin", got)
	}
	if got := identityRoleFromCompany(domain.CompanyRoleUser); got != "org:member" {
		t.Fatalf("identityRoleFromCompany(user) = %q, want org:member", got)
	}
}
